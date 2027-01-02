// The mistakes in a code field: when they are looked for, and the line that names the worst.

import type { Problem } from "../../exchange/code/problems.ts";
import { m } from "../../paraglide/messages.js";
import { levelIcon } from "../../ui/alert.ts";
import { button } from "../../ui/dom.ts";

export interface CodeProblems {
  /** Names the worst problem; a click goes to the next one. */
  status: HTMLElement;
  known(): Problem[];
  /** Looks right away; the problems, errors first. */
  check(): Problem[];
  /** Looks after a pause in the typing. */
  plan(): void;
}

const CHECK_DELAY = 350;
const STATUS = "code-status [&.error]:text-error [&.warning]:text-warning flex-1 min-w-0 truncate bg-transparent text-sm text-right";

const isError = ({ severity }: Problem): boolean => severity === "error";

/** `goOn` is called for a click on the line; `changed` when other problems are known. */
export function createCodeProblems(
  text: () => string,
  find: ((text: string) => Problem[]) | undefined,
  goOn: (problems: Problem[]) => void,
  changed: () => void,
): CodeProblems {
  let problems: Problem[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let duration = 0;
  const status = button(STATUS, "", () => goOn(problems));
  status.hidden = true;

  const showStatus = (): void => {
    const worst = problems.find(isError) ?? problems.at(0);
    const more = problems.length > 1 ? ` (+${problems.length - 1})` : "";
    status.className = `${STATUS} ${worst?.severity ?? ""}`;
    status.textContent = worst ? `${m.code_problem({ line: worst.line, message: worst.message })}${more}` : "";
    if (worst) status.prepend(levelIcon(worst.severity));
    status.hidden = !worst;
    status.title = problems.map(({ line, message }) => m.code_problem({ line, message })).join("\n");
  };

  const check = (): Problem[] => {
    clearTimeout(timer);
    const start = performance.now();
    problems = text().trim() === "" ? [] : (find?.(text()) ?? []);
    duration = performance.now() - start;
    showStatus();
    changed();
    return [...problems.filter(isError), ...problems.filter((problem) => !isError(problem))];
  };

  return {
    status,
    known: () => problems,
    check,
    plan() {
      if (!find) return;
      clearTimeout(timer);
      // A design that takes long to check is checked after a longer pause.
      timer = setTimeout(check, CHECK_DELAY + duration * 3);
    },
  };
}
