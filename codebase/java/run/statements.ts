// Runs statements. Unknown conditions take the branch that shows something,
// loops over unknown lists run once, and a statement that fails is skipped.

import { type Expr, leaves, type Stmt } from "../parse/syntax.ts";
import type { Machine } from "./machine.ts";
import { PHONE_NAME } from "./operators.ts";
import { nameWidget, Obj, Scope, type Signal, Unknown, type Value } from "./values.ts";

const MAX_ROUNDS = 60;

export function runStatements(machine: Machine, body: Stmt[], scope: Scope): Signal {
  for (const statement of body) {
    const signal = machine.page.attempt(() => runStatement(machine, statement, scope));
    if (signal) return signal;
  }
  return null;
}

const inside = (scope: Scope): Scope => new Scope(scope.self, scope.cls, scope);

/** True, false, or null when it depends on run-time data. */
export function truthOf(machine: Machine, expr: Expr, scope: Scope): boolean | null {
  const value = machine.eval(expr, scope);
  return typeof value === "boolean" ? value : null;
}

function runStatement(machine: Machine, statement: Stmt, scope: Scope): Signal {
  machine.page.step();
  switch (statement.k) {
    case "expr":
      if (statement.expr.k === "switch") return runSwitch(machine, statement.expr, scope);
      machine.eval(statement.expr, scope);
      return null;
    case "var": {
      const value = statement.init ? machine.eval(statement.init, scope) : null;
      scope.names.set(statement.name, value);
      nameWidget(value, statement.name);
      return null;
    }
    case "block":
      return machine.run(statement.body, inside(scope));
    case "if": {
      const goesIn = truthOf(machine, statement.test, scope) ?? !leaves(statement.yes);
      return machine.run(goesIn ? statement.yes : (statement.no ?? []), inside(scope));
    }
    case "for": {
      const loop = inside(scope);
      machine.run(statement.init, loop);
      return runLoop(machine, { ...statement, scope: loop });
    }
    case "while":
      return runLoop(machine, { ...statement, step: [], scope });
    case "each":
      return runEach(machine, statement, scope);
    case "return":
      return { k: "return", value: statement.value ? machine.eval(statement.value, scope) : undefined };
    case "try": {
      const signal = machine.run(statement.body, inside(scope));
      return machine.run(statement.last, scope) ?? (signal?.k === "throw" ? null : signal);
    }
    default:
      return { k: statement.k };
  }
}

interface Loop {
  test: Expr | null;
  step: Expr[];
  body: Stmt[];
  scope: Scope;
}

function runLoop(machine: Machine, loop: Loop): Signal {
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const goesOn = loop.test ? truthOf(machine, loop.test, loop.scope) : null;
    if (goesOn === false || (goesOn === null && round > 0)) return null;
    const signal = machine.run(loop.body, inside(loop.scope));
    if (signal?.k === "break") return null;
    if (signal && signal.k !== "continue") return signal;
    for (const step of loop.step) machine.eval(step, loop.scope);
  }
  return null;
}

function runEach(machine: Machine, { name, list, body }: Extract<Stmt, { k: "each" }>, scope: Scope): Signal {
  const items = machine.eval(list, scope);
  for (const item of Array.isArray(items) ? items.slice(0, MAX_ROUNDS) : [new Unknown(name)]) {
    const round = inside(scope);
    round.names.set(name, item);
    const signal = machine.run(body, round);
    if (signal?.k === "break") return null;
    if (signal && signal.k !== "continue") return signal;
  }
  return null;
}

type Switch = Extract<Expr, { k: "switch" }>;

export function runSwitch(machine: Machine, statement: Switch, scope: Scope): Signal {
  const start = startingCase(machine, statement, machine.eval(statement.value, scope), scope);
  if (start < 0) return null;
  const inner = inside(scope);
  for (const { body, arrow } of statement.cases.slice(start)) {
    const signal = machine.run(body, inner);
    if (signal?.k === "break") return null;
    if (signal || arrow) return signal;
  }
  return null;
}

/** The case a value leads to; an unknown one takes that of a phone, else the first that does something. */
function startingCase(machine: Machine, { cases }: Switch, value: Value, scope: Scope): number {
  const matches = (label: Expr): boolean => {
    if (value instanceof Obj && label.k === "name") return value.constant === label.name;
    return !(value instanceof Unknown) && machine.eval(label, scope) === value;
  };
  let start = cases.findIndex(({ labels }) => labels?.some(matches));
  if (start < 0 && value instanceof Unknown)
    start = cases.findIndex(({ labels }) => labels?.some((label) => label.k === "name" && PHONE_NAME.test(label.name)));
  if (start < 0 && value instanceof Unknown) start = cases.findIndex(({ body }) => body.length > 0 && !leaves(body));
  return start < 0 ? cases.findIndex(({ labels }) => labels === null) : start;
}
