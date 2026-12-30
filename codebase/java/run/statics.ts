// The static values of classes: constants, enums and the texts of resource bundles.

import type { Machine } from "./machine.ts";
import { construct } from "./objects.ts";
import { Bundle, type ClassInfo, Obj, Scope, Unknown, type Value } from "./values.ts";

/** The static fields and enum constants a class declares itself. */
export function staticsOf(machine: Machine, cls: ClassInfo): Map<string, Value> {
  if (cls.statics) return cls.statics;
  const values = (cls.statics = new Map<string, Value>());
  const scope = new Scope(null, cls);
  const constants = cls.decl.constants.map((constant) => ({ ...constant, object: new Obj(cls, constant.name) }));
  for (const { name, object } of constants) values.set(name, object);
  for (const { args, object } of constants) {
    machine.page.attempt(() => {
      const given = args.map((arg) => machine.eval(arg, scope));
      construct(machine, object, cls, given);
    });
  }
  for (const { name, isStatic, init } of cls.decl.fields) {
    if (!isStatic) continue;
    const value = init ? machine.page.attempt(() => machine.eval(init, scope)) : undefined;
    values.set(name, value ?? new Unknown(name));
  }
  return values;
}

/** A static value under its name, which the superclasses and interfaces may declare. */
export function staticValue(machine: Machine, cls: ClassInfo, name: string): Value {
  for (const owner of machine.classes.lineage(cls).chain) {
    const values = staticsOf(machine, owner);
    if (values.has(name)) return values.get(name);
    for (const type of owner.decl.interfaces) {
      const face = machine.classes.resolve(type, owner);
      if (face && staticsOf(machine, face).has(name)) return staticsOf(machine, face).get(name);
    }
  }
  return undefined;
}

/** The texts of a class that names a resource bundle. */
export function bundleOf(machine: Machine, cls: ClassInfo): Bundle | null {
  let bundle = machine.bundles.get(cls);
  if (bundle === undefined) {
    const name = staticValue(machine, cls, "BUNDLE_NAME");
    machine.bundles.set(cls, (bundle = typeof name === "string" ? new Bundle(machine.sources.messages(name) ?? {}) : null));
  }
  return bundle;
}
