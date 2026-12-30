// The design checks: computed once per change, and summed up on the button in the corner.

import { designChecks } from "../../core/checks/checks.ts";
import { LARGE_DESIGN_LAYERS } from "../../core/design/large-file.ts";
import type { DesignDoc } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { browserLineCounter } from "../../canvas/preview/line-counter.ts";
import { $ } from "../base/page.ts";
import { m } from "../base/i18n.ts";
import type { CheckFinding } from "../../core/checks/findings.ts";

/** How long a large design rests before it is checked again. */
const REST_MS = 300;

export interface Checks {
  findings(): CheckFinding[];
  /** What is known without holding up a change: the last findings until a large design rests, none of another design. */
  known(): CheckFinding[];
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

/** `checkedLater` is called when findings come after the change they belong to was painted. */
export function createChecks(editor: Editor, checkedLater: () => void = () => {}): Checks {
  const button = $<HTMLButtonElement>("#checks-open");
  const badge = button.querySelector<HTMLElement>(".checks-badge")!;
  const countLines = browserLineCounter();
  let revision = -1;
  let cache: CheckFinding[] = [];
  let shown: CheckFinding[] | null = null;
  let checkedDoc: DesignDoc | null = null;
  let awaited = -1;
  let restTimer = 0;

  const findings = (): CheckFinding[] => {
    const waitsForRelease = editor.isPending() && revision !== -1;
    if (revision !== editor.docRevision && !waitsForRelease) {
      revision = editor.docRevision;
      checkedDoc = editor.doc;
      cache = designChecks(editor.doc, countLines, editor.layout());
    }
    return cache;
  };

  const isWaiting = (): boolean => revision !== -1 && revision !== editor.docRevision && (editor.isPending() || editor.layout().size >= LARGE_DESIGN_LAYERS);

  const checkAfterRest = (): void => {
    if (awaited === editor.docRevision) return;
    awaited = editor.docRevision;
    window.clearTimeout(restTimer);
    restTimer = window.setTimeout(() => {
      awaited = -1;
      // The end of a drag starts the wait again.
      if (editor.isPending()) return;
      findings();
      renderButton();
      checkedLater();
    }, REST_MS);
  };

  const renderButton = (): void => {
    if (isWaiting()) {
      checkAfterRest();
      return;
    }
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
  };

  return {
    findings,
    known: () => (isWaiting() ? (checkedDoc === editor.doc ? cache : []) : findings()),
    renderButton,
  };
}
