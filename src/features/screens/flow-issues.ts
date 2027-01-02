// What is wrong with the ways between the screens.

import type { FlowReport } from "../../core/flow/flow-report.ts";
import { m } from "../../paraglide/messages.js";
import { levelIcon } from "../../ui/alert.ts";
import { button, el } from "../../ui/dom.ts";

const ISSUE =
  "flow-issue flex items-start gap-2 w-full text-left bg-transparent py-1.25 px-1.5 rounded-lg text-sm hover:not-[:disabled]:bg-base-200 disabled:cursor-default";

export function flowIssues(issues: FlowReport["issues"], jump: (id: string) => void): HTMLElement {
  const box = el("section", "flow-issues pt-1.5");
  box.append(el("div", "text-sm text-muted pt-2 pb-1 px-0 sticky top-0 bg-base-100 z-1", m.screens_issues()));
  for (const { severity, message, nodeId } of issues) {
    const row = button(`${ISSUE} ${severity}`, "", () => nodeId && jump(nodeId));
    row.disabled = !nodeId;
    row.append(levelIcon(severity), el("span", "flex-1 min-w-0", message));
    box.append(row);
  }
  return box;
}
