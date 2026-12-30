// What the design checks found, and what they looked at.

import { m } from "../../paraglide/messages.js";
import type { Editor } from "../../core/editing/state.ts";
import { button, el } from "../../ui/dom.ts";
import { stale, staleContent } from "../../ui/stale.ts";
import { type FindingActions, issueCard, issuesOf, offersFor } from "./findings.ts";
import type { CheckFinding, CheckKind } from "../../core/checks/findings.ts";

type CheckIconName =
  "contrast" | "text" | "layout" | "targets" | "viewports" | "tokens" | "flow" | "libraries" | "accessibility" | "translations" | "ok" | "warning" | "error";

const CHECK_ICON_PATHS: Record<CheckIconName, string[]> = {
  contrast: ["M8 2.3a5.7 5.7 0 1 0 0 11.4A5.7 5.7 0 0 0 8 2.3z", "M8 2.6v10.8", "M5 8h2.1", "M5.7 6.1h1.4", "M5.7 9.9h1.4"],
  accessibility: ["M8 4.4a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6z", "M3 6.2l5 .9 5-.9", "M8 7.1v3", "M5.8 14.2 8 10.1l2.2 4.1"],
  translations: ["M2 4h7", "M5.5 2.4V4", "M7.6 4C7 6.6 5 8.8 2.4 10", "M3.7 6.2c.9 1.6 2.2 2.8 3.8 3.6", "M8 14l3-7.2L14 14", "M9.1 11.4h3.8"],
  text: ["M3.6 4h8.8", "M8 4v8.4", "M6.2 12.4h3.6"],
  layout: ["M2.5 3.2h7.5v7.5H2.5z", "M6 5.8h7.5v7.5H6z"],
  targets: ["M8 4.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2z", "M8 1.8v1.7", "M8 12.5v1.7", "M1.8 8h1.7", "M12.5 8h1.7"],
  viewports: ["M2.4 3.4h11.2v7H2.4z", "M6 12.6h4", "M8 10.4v2.2"],
  tokens: ["M8 2.2l4.6 5.8L8 13.8 3.4 8z", "M6 8l1.2 1.2L10 6.2"],
  flow: ["M3 5h9.2", "M9.6 2l3 3-3 3", "M13 11H3.8", "M6.4 8l-3 3 3 3"],
  libraries: ["M5 2.8h7.2v9.5H5z", "M3.2 4.6v9h6.8"],
  ok: ["M8 1.9a6.1 6.1 0 1 0 0 12.2A6.1 6.1 0 0 0 8 1.9z", "M5.3 8.3l1.9 1.9 3.6-3.9"],
  warning: ["M8 2.2 14.6 13.7H1.4z", "M8 6.4v3.3", "M8 11.6h.1"],
  error: ["M5.4 1.8h5.2l3.6 3.6v5.2l-3.6 3.6H5.4l-3.6-3.6V5.4z", "M8 4.9v3.9", "M8 11.1h.1"],
};

const CHECK_GROUPS: Record<CheckKind, { icon: CheckIconName; description: () => string }> = {
  Contrast: { icon: "contrast", description: () => m.checks_group_contrast() },
  Accessibility: { icon: "accessibility", description: () => m.checks_group_accessibility() },
  Translations: { icon: "translations", description: () => m.checks_group_translations() },
  Text: { icon: "text", description: () => m.checks_group_text() },
  Layout: { icon: "layout", description: () => m.checks_group_layout() },
  Targets: { icon: "targets", description: () => m.checks_group_targets() },
  Viewports: { icon: "viewports", description: () => m.checks_group_viewports() },
  Tokens: { icon: "tokens", description: () => m.checks_group_tokens() },
  Flow: { icon: "flow", description: () => m.checks_group_flow() },
  Libraries: { icon: "libraries", description: () => m.checks_group_libraries() },
};

function checkKindLabel(kind: CheckKind): string {
  if (kind === "Contrast") return m.checks_kind_contrast();
  if (kind === "Accessibility") return m.checks_kind_accessibility();
  if (kind === "Translations") return m.checks_kind_translations();
  if (kind === "Text") return m.checks_kind_text();
  if (kind === "Layout") return m.checks_kind_layout();
  if (kind === "Targets") return m.checks_kind_targets();
  if (kind === "Viewports") return m.checks_kind_viewports();
  if (kind === "Tokens") return m.checks_kind_tokens();
  if (kind === "Flow") return m.checks_kind_flow();
  return m.checks_kind_libraries();
}

function checkIcon(
  name: CheckIconName,
  className = "checks-icon fill-none stroke-current stroke-[1.4] [stroke-linecap:round] [stroke-linejoin:round] [.check-group-icon_&]:size-3.75 [.checks-covered-icon_&]:size-3.5",
): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", className);
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  for (const d of CHECK_ICON_PATHS[name]) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    svg.appendChild(path);
  }
  return svg;
}

function renderCheckOverview(status: "ok" | "warnings" | "errors", errors: number, warnings: number): HTMLElement {
  const card = el("section", "checks-overview flex items-center gap-3.5 py-1 px-0.5");
  card.dataset.status = status;
  const mark = el(
    "span",
    "flex-none grid place-items-center size-11 rounded-xl bg-[color:color-mix(in_srgb,var(--success)_12%,var(--surface))] text-success [.checks-overview[data-status=warnings]_&]:bg-[color:color-mix(in_srgb,var(--warning)_12%,var(--surface))] [.checks-overview[data-status=warnings]_&]:text-warning [.checks-overview[data-status=errors]_&]:bg-[color:color-mix(in_srgb,var(--danger)_12%,var(--surface))] [.checks-overview[data-status=errors]_&]:text-error max-sm:size-9.5 max-sm:rounded-lg",
  );
  mark.appendChild(
    checkIcon(
      status === "errors" ? "error" : status === "warnings" ? "warning" : "ok",
      "checks-icon checks-overview-icon fill-none stroke-current stroke-[1.4] [stroke-linecap:round] [stroke-linejoin:round] [.check-group-icon_&]:size-3.75 [.checks-covered-icon_&]:size-3.5 size-6 max-sm:size-5",
    ),
  );
  const body = el("div", "flex-1 min-w-0 flex flex-col gap-1");
  const title = document.createElement("h2");
  title.className = "checks-overview-title m-0 font-display text-xl font-bold leading-[1.15] tracking-[-0.02em] max-sm:text-xl";
  title.tabIndex = -1;
  title.textContent = status === "errors" ? m.checks_needs_attention() : status === "warnings" ? m.checks_worth_look() : m.checks_all_clear();
  body.append(title);
  const found = [
    ...(errors > 0 ? [`${errors} ${errors === 1 ? m.checks_error_one() : m.checks_error_many()}`] : []),
    ...(warnings > 0 ? [`${warnings} ${warnings === 1 ? m.checks_warning_one() : m.checks_warning_many()}`] : []),
  ];
  if (found.length > 0) body.append(el("p", "checks-overview-copy m-0 max-w-[64ch] text-muted text-sm leading-[1.5]", found.join(", ")));
  card.append(mark, body);
  return card;
}

function renderCheckedAreas(): HTMLElement {
  const box = el(
    "section",
    "checks-covered flex flex-col gap-2.5 p-3.5 border border-base-300 rounded-xl bg-base-200 shadow-[0_1px_2px_color-mix(in_srgb,var(--text)_4%,transparent)]",
  );
  box.setAttribute("aria-labelledby", "checks-covered-title");
  const head = el("header", "flex items-baseline justify-between gap-2.5 flex-wrap");
  const title = document.createElement("h3");
  title.className = "checks-covered-title m-0 font-display text-lg font-bold tracking-[-0.01em]";
  title.id = "checks-covered-title";
  title.textContent = m.checks_checked_areas();
  head.append(title);
  const grid = el("div", "grid grid-cols-[repeat(auto-fit,minmax(230px,1fr))] gap-2 max-sm:grid-cols-1");
  for (const kind of Object.keys(CHECK_GROUPS) as CheckKind[]) {
    const info = CHECK_GROUPS[kind];
    const item = el("div", "checks-covered-item flex items-start gap-2.25 py-2.25 px-2.5 border border-base-300/72 rounded-lg bg-base-100");
    const icon = el("span", "checks-covered-icon flex-none grid place-items-center size-6.5 rounded-lg bg-primary-soft text-primary");
    icon.appendChild(checkIcon(info.icon));
    const text = el(
      "span",
      "flex flex-col gap-px min-w-0 [&_strong]:text-base-content [&_strong]:text-sm [&_strong]:font-semibold [&_small]:text-muted [&_small]:text-xs [&_small]:leading-[1.35]",
    );
    const name = document.createElement("strong");
    name.textContent = checkKindLabel(kind);
    const description = document.createElement("small");
    description.textContent = info.description();
    text.append(name, description);
    item.append(icon, text);
    grid.appendChild(item);
  }
  box.append(head, grid);
  return box;
}

/** Moving a layer is a matter of taste, so it is never done to many at once. */
const NEVER_IN_BULK: ReadonlySet<CheckKind> = new Set(["Layout"]);

function renderGroup(editor: Editor, kind: CheckKind, findings: readonly CheckFinding[], actions: FindingActions): HTMLElement {
  const info = CHECK_GROUPS[kind];
  const box = el("section", "check-group border border-base-300 rounded-xl overflow-hidden");
  box.dataset.kind = kind;
  const titleId = `check-group-${kind.toLowerCase()}`;
  box.setAttribute("aria-labelledby", titleId);
  const icon = el(
    "span",
    "check-group-icon flex-none grid place-items-center size-7 border border-[color:color-mix(in_srgb,var(--accent)_20%,var(--border))] rounded-lg bg-primary-soft text-primary",
  );
  icon.append(checkIcon(info.icon));
  const title = el("h3", "check-group-title m-0 flex items-center gap-1.75 font-display text-lg font-bold leading-[1.2] tracking-[-0.01em]");
  title.id = titleId;
  const count = el(
    "span",
    "check-group-count inline-grid place-items-center min-w-4.75 h-4.75 py-0 px-1.5 border border-base-300 rounded-xl bg-base-100 text-muted font-sans text-xs font-semibold tabular-nums",
    String(findings.length),
  );
  count.setAttribute("aria-label", `${findings.length} ${findings.length === 1 ? m.checks_finding_one() : m.checks_finding_many()}`);
  title.append(el("span", "", checkKindLabel(kind)), " ", count);
  const heading = el("div", "flex-1 min-w-0 flex flex-col gap-0.5");
  heading.append(title);
  const head = el("header", "flex items-start gap-2.5 pt-3 pb-2.5 px-3.5");
  head.append(icon, heading);

  const issues = issuesOf(findings);
  const { fix } = actions;
  const fixable = issues.flatMap((issue) =>
    offersFor(editor.doc, issue)
      .slice(0, 1)
      .map((offer) => ({ offer, count: issue.length })),
  );
  if (fix && fixable.length > 1 && !NEVER_IN_BULK.has(kind)) {
    const fixed = fixable.reduce((sum, { count: found }) => sum + found, 0);
    head.append(
      button("btn btn-outline btn-xs check-fix-all flex-none", m.checks_fix_all(), () =>
        fix(
          fixable.flatMap(({ offer }) => offer.fixes),
          m.checks_fix_all_done({ count: fixed }),
        ),
      ),
    );
  }
  const list = el("ul", "list-none m-0 p-0 grid grid-cols-[repeat(auto-fill,minmax(min(100%,480px),1fr))]");
  list.append(
    ...issues.map((issue, index) => issueCard(editor.doc, issue, actions, issue[0].rule !== undefined && issue[0].rule === issues[index - 1]?.[0].rule)),
  );
  box.append(head, list);
  return box;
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
  const errors = findings.filter((finding) => finding.severity === "error").length;
  const warnings = findings.length - errors;
  const kinds = new Map<CheckKind, CheckFinding[]>();
  for (const finding of findings) kinds.set(finding.kind, [...(kinds.get(finding.kind) ?? []), finding]);
  const status = errors > 0 ? "errors" : warnings > 0 ? "warnings" : "ok";
  const { fix } = actions;
  const kept: FindingActions = { ...actions, ...(fix ? { fix: (fixes, label) => keepPlace(container, () => fix(fixes, label)) } : {}) };
  const page = el("div", "flex flex-col gap-3.5");
  page.append(renderCheckOverview(status, errors, warnings));
  if (findings.length === 0) {
    page.append(renderCheckedAreas());
  } else {
    const groups = el("div", "flex flex-col gap-3");
    groups.append(...[...kinds].map(([kind, group]) => renderGroup(editor, kind, group, kept)));
    page.append(groups);
  }
  container.replaceChildren(page);
}
