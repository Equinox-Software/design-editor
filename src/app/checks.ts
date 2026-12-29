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
  let buttonKey = "";

  const findings = (): CheckFinding[] => {
    // While a drag is in progress, keep the last audit until the release.
    if (editor.isPending() && revision !== -1) return cache;
    if (revision !== editor.docRevision) {
      revision = editor.docRevision;
      cache = designChecks(editor.doc, countLines, editor.layout());
    }
    return cache;
  };

  return {
    findings,
    renderButton() {
      const all = findings();
      let errors = 0;
      for (const finding of all) if (finding.severity === "error") errors += 1;
      const warnings = all.length - errors;
      const status = errors > 0 ? "errors" : warnings > 0 ? "warnings" : "ok";
      const summary = all.length === 0 ? "no problems" : `${plural(errors, "error", "errors")}, ${plural(warnings, "warning", "warnings")}`;
      const key = `${status}|${all.length}|${summary}`;
      if (key === buttonKey) return;
      buttonKey = key;
      button.dataset.status = status;
      button.dataset.count = String(all.length);
      badge.textContent = all.length > 99 ? "99+" : String(all.length);
      button.setAttribute("aria-label", `Checks: ${summary}`);
      button.title = `Checks: ${summary}`;
    },
  };
}
