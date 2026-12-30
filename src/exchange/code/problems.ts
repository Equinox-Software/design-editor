// Mistakes in a text, with the place to show them at.

import type { Selection } from "./text-edit.ts";

export interface Problem extends Selection {
  /** Counted from 1, as people do. */
  line: number;
  message: string;
  severity: "error" | "warning";
}

export const MAX_PROBLEMS = 50;

/** Adds the line numbers, in the order of the text. */
export function withLines(text: string, found: Array<Omit<Problem, "line">>): Problem[] {
  let line = 1;
  let at = 0;
  return found
    .sort((a, b) => a.start - b.start)
    .slice(0, MAX_PROBLEMS)
    .map((problem) => {
      for (let next = text.indexOf("\n", at); next >= 0 && next < problem.start; next = text.indexOf("\n", at)) {
        line += 1;
        at = next + 1;
      }
      return { ...problem, line };
    });
}
