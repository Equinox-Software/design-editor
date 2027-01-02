// The problems of one kind.

import type { CheckFinding, CheckKind } from "../../core/checks/findings.ts";
import type { DesignDoc } from "../../core/design/model.ts";
import { m } from "../../paraglide/messages.js";
import { button, el } from "../../ui/dom.ts";
import { AREAS } from "./check-areas.ts";
import { checkIcon } from "./check-icon.ts";
import { issueCard } from "./issue-card.ts";
import { type FindingActions, type Issue, issuesOf, offersFor } from "./issues.ts";

/** Moving a layer is a matter of taste, so it is never done to many at once. */
const NEVER_IN_BULK: ReadonlySet<CheckKind> = new Set(["Layout"]);

const ICON =
  "check-group-icon flex-none grid place-items-center size-7 border border-[color:color-mix(in_srgb,var(--accent)_20%,var(--border))] rounded-lg bg-primary-soft text-primary";
const TITLE = "check-group-title m-0 flex items-center gap-1.75 font-display text-lg font-bold leading-[1.2] tracking-[-0.01em]";
const COUNT =
  "check-group-count inline-grid place-items-center min-w-4.75 h-4.75 py-0 px-1.5 border border-base-300 rounded-xl bg-base-100 text-muted font-sans text-xs font-semibold tabular-nums";

function titleOf(kind: CheckKind, count: number): HTMLElement {
  const badge = el("span", COUNT, String(count));
  badge.setAttribute("aria-label", `${count} ${count === 1 ? m.checks_finding_one() : m.checks_finding_many()}`);
  const title = el("h3", TITLE);
  title.id = `check-group-${kind.toLowerCase()}`;
  title.append(el("span", "", AREAS[kind].label()), " ", badge);
  return title;
}

/** Does the best for every issue at once, when there are several. */
function fixAllButton(doc: DesignDoc, issues: Issue[], fix: NonNullable<FindingActions["fix"]>): HTMLElement[] {
  const fixable = issues.flatMap((issue) =>
    offersFor(doc, issue)
      .slice(0, 1)
      .map(({ fixes }) => ({ fixes, count: issue.length })),
  );
  if (fixable.length < 2) return [];
  const count = fixable.reduce((sum, issue) => sum + issue.count, 0);
  const run = (): void =>
    fix(
      fixable.flatMap(({ fixes }) => fixes),
      m.checks_fix_all_done({ count }),
    );
  return [button("btn btn-outline btn-xs check-fix-all flex-none", m.checks_fix_all(), run)];
}

export function checkGroup(doc: DesignDoc, kind: CheckKind, findings: readonly CheckFinding[], actions: FindingActions): HTMLElement {
  const issues = issuesOf(findings);
  const title = titleOf(kind, findings.length);
  const icon = el("span", ICON);
  icon.append(checkIcon(AREAS[kind].icon, "size-3.75"));
  const heading = el("div", "flex-1 min-w-0 flex flex-col gap-0.5");
  heading.append(title);
  const head = el("header", "flex items-start gap-2.5 pt-3 pb-2.5 px-3.5");
  head.append(icon, heading, ...(actions.fix && !NEVER_IN_BULK.has(kind) ? fixAllButton(doc, issues, actions.fix) : []));

  const list = el("ul", "list-none m-0 p-0 grid grid-cols-[repeat(auto-fill,minmax(min(100%,480px),1fr))]");
  const isExplained = ([{ rule }]: Issue, index: number): boolean => rule !== undefined && rule === issues[index - 1]?.[0].rule;
  list.append(...issues.map((issue, index) => issueCard(doc, issue, actions, isExplained(issue, index))));
  const box = el("section", "check-group border border-base-300 rounded-xl overflow-hidden");
  box.dataset.kind = kind;
  box.setAttribute("aria-labelledby", title.id);
  box.append(head, list);
  return box;
}
