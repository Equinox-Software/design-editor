// What the checks found at the selected layer, for the inspector, and fixing it.

import type { CheckFinding } from "../../core/checks/findings.ts";
import type { Editor } from "../../core/editing/state.ts";
import { layerIssues } from "../../features/checks/issue-card.ts";
import { applyFixes, type LayerFix } from "../../features/checks/issues.ts";
import type { InspectorOptions } from "../../features/inspector/inspector.ts";
import { toast } from "../base/toast.ts";

export interface LayerFindings {
  /** Makes the changes as one step of the history with this name. */
  fix(fixes: readonly LayerFix[], label: string): void;
  forInspector(): Pick<InspectorOptions, "issues" | "issuesKey">;
}

export function createLayerFindings(editor: Editor, known: () => CheckFinding[]): LayerFindings {
  const findingsOf = (id: string): CheckFinding[] => known().filter((finding) => finding.nodeId === id);
  const fix = (fixes: readonly LayerFix[], label: string): void => {
    let isFixed = false;
    editor.update((doc) => {
      isFixed = applyFixes(doc, fixes);
    }, label);
    if (isFixed) toast(label, "success");
  };
  return {
    fix,
    forInspector: () => ({
      issues: (id) => layerIssues(editor.doc, findingsOf(id), fix),
      issuesKey: JSON.stringify(editor.selectedIds().slice(0, 1).flatMap(findingsOf)),
    }),
  };
}
