// What the design checks found, and what they looked at.

import type { CheckFinding } from "../../core/checks/findings.ts";
import type { Editor } from "../../core/editing/state.ts";
import { m } from "../../paraglide/messages.js";
import { el } from "../../ui/dom.ts";
import { stale, staleContent } from "../../ui/stale.ts";
import { checkedAreas } from "./check-areas.ts";
import { checkGroup } from "./check-group.ts";
import { type CheckIcon, checkIcon } from "./check-icon.ts";
import type { FindingActions } from "./issues.ts";

type Status = "ok" | "warnings" | "errors";

const STATUS: Record<Status, { icon: CheckIcon; look: string; title: () => string }> = {
  ok: { icon: "ok", look: "bg-[color:color-mix(in_srgb,var(--success)_12%,var(--surface))] text-success", title: m.checks_all_clear },
  warnings: { icon: "warning", look: "bg-[color:color-mix(in_srgb,var(--warning)_12%,var(--surface))] text-warning", title: m.checks_worth_look },
  errors: { icon: "error", look: "bg-[color:color-mix(in_srgb,var(--danger)_12%,var(--surface))] text-error", title: m.checks_needs_attention },
};
const MARK = "flex-none grid place-items-center size-11 rounded-xl max-sm:size-9.5 max-sm:rounded-lg";
const TITLE = "checks-overview-title m-0 font-display text-xl font-bold leading-[1.15] tracking-[-0.02em] max-sm:text-xl";

const statusOf = (errors: number, warnings: number): Status => (errors > 0 ? "errors" : warnings > 0 ? "warnings" : "ok");

function foundText(errors: number, warnings: number): string {
  return [
    ...(errors > 0 ? [`${errors} ${errors === 1 ? m.checks_error_one() : m.checks_error_many()}`] : []),
    ...(warnings > 0 ? [`${warnings} ${warnings === 1 ? m.checks_warning_one() : m.checks_warning_many()}`] : []),
  ].join(", ");
}

function overview(findings: readonly CheckFinding[]): HTMLElement {
  const errors = findings.filter((finding) => finding.severity === "error").length;
  const warnings = findings.length - errors;
  const status = statusOf(errors, warnings);
  const { icon, look, title } = STATUS[status];
  const mark = el("span", `${MARK} ${look}`);
  mark.append(checkIcon(icon, "size-6 max-sm:size-5"));
  const heading = el("h2", TITLE, title());
  heading.tabIndex = -1;
  const body = el("div", "flex-1 min-w-0 flex flex-col gap-1");
  body.append(heading);
  const found = foundText(errors, warnings);
  if (found) body.append(el("p", "checks-overview-copy m-0 max-w-[64ch] text-muted text-sm leading-[1.5]", found));
  const card = el("section", "checks-overview flex items-center gap-3.5 py-1 px-0.5");
  card.dataset.status = status;
  card.append(mark, body);
  return card;
}

/** After a fix the keyboard goes on with what is now in the same place. */
function keepPlace(container: HTMLElement, run: () => void): void {
  const buttons = (): HTMLElement[] => [...container.querySelectorAll<HTMLElement>(".check-fix, .check-fix-all")];
  const index = buttons().indexOf(document.activeElement as HTMLElement);
  const { scrollTop } = container;
  run();
  container.scrollTop = scrollTop;
  if (index === -1 || container.contains(document.activeElement)) return;
  const left = buttons();
  const next = left[Math.min(index, left.length - 1)] ?? container.querySelector<HTMLElement>(".checks-overview-title");
  next?.focus({ preventScroll: true });
}

/** Renders the design checks: an overview, then the findings grouped by kind with what to do about them. */
export function renderChecks(editor: Editor, container: HTMLElement, check: () => CheckFinding[], actions: FindingActions = {}): void {
  if (!stale(container, String(editor.docRevision), editor)) return;
  const findings = check();
  if (!staleContent(container, JSON.stringify(findings), editor)) return;
  const { fix } = actions;
  const kept: FindingActions = fix ? { ...actions, fix: (fixes, label) => keepPlace(container, () => fix(fixes, label)) } : actions;
  const page = el("div", "flex flex-col gap-3.5");
  page.append(overview(findings));
  if (findings.length === 0) page.append(checkedAreas());
  else {
    const groups = el("div", "flex flex-col gap-3");
    groups.append(...[...Map.groupBy(findings, ({ kind }) => kind)].map(([kind, group]) => checkGroup(editor.doc, kind, group, kept)));
    page.append(groups);
  }
  container.replaceChildren(page);
}
