// The design checks: computed once per change, and summed up on the button in the corner.

import { designChecks, type CheckFinding } from "../core/checks.ts";
import type { Editor } from "../core/state.ts";
import { browserLineCounter } from "../canvas/preview.ts";
import { $ } from "./page.ts";

export interface Checks {
  findings(): CheckFinding[];
  /** Keeps the button's color, symbol and count in step with the design. */
  renderButton(): void;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function createChecks(editor: Editor): Checks {
  const button = $<HTMLButtonElement>("#checks-open");
  const badge = button.querySelector<HTMLElement>(".checks-badge")!;
  const countLines = browserLineCounter();
  let revision = -1;
  let cache: CheckFinding[] = [];
  let shown: CheckFinding[] | null = null;

  const findings = (): CheckFinding[] => {
    const waitsForRelease = editor.isPending() && revision !== -1;
    if (revision !== editor.docRevision && !waitsForRelease) {
      revision = editor.docRevision;
      cache = designChecks(editor.doc, countLines, editor.layout());
    }
    return cache;
  };

  return {
    findings,
    renderButton() {
      const all = findings();
      if (all === shown) return;
      shown = all;
      const errors = all.filter((finding) => finding.severity === "error").length;
      const warnings = all.length - errors;
      button.dataset.status = errors > 0 ? "errors" : warnings > 0 ? "warnings" : "ok";
      button.dataset.count = String(all.length);
      badge.textContent = all.length > 99 ? "99+" : String(all.length);
      const summary = all.length === 0 ? "no problems" : `${plural(errors, "error", "errors")}, ${plural(warnings, "warning", "warnings")}`;
      button.setAttribute("aria-label", `Checks: ${summary}`);
      button.title = `Checks: ${summary}`;
    },
  };
}
