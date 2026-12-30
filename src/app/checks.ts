// The design checks: computed once per change, and summed up on the button in the corner.

import { designChecks, type CheckFinding } from "../core/checks.ts";
import type { Editor } from "../core/state.ts";
import { browserLineCounter } from "../canvas/preview.ts";
import { $ } from "./page.ts";
import { m } from "./i18n.ts";

export interface Checks {
  findings(): CheckFinding[];
  /** Keeps the button's color, symbol and count in step with the design. */
  renderButton(): void;
}

function summaryOf(errors: number, warnings: number): string {
  if (errors + warnings === 0) return m.app_checks_none();
  return m.app_checks_summary({
    errors: errors === 1 ? m.app_checks_errors_one() : m.app_checks_errors_many({ count: errors }),
    warnings: warnings === 1 ? m.app_checks_warnings_one() : m.app_checks_warnings_many({ count: warnings }),
  });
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
      const summary = summaryOf(errors, warnings);
      button.setAttribute("aria-label", summary);
      button.title = summary;
    },
  };
}
