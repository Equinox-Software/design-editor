// Asks before a project moves to a framework that lacks components its designs use.

import { frameworkLabel, missingComponents, missingSummary, type ComponentId, type Framework } from "../core/components.ts";
import { parseDesign } from "../core/format/parse.ts";
import type { DesignDoc } from "../core/model.ts";
import type { Editor } from "../core/state.ts";
import { readProjectFile, type ProjectInfo } from "../api/projects.ts";
import { ask } from "../ui/dialog.ts";

/** Warns when a framework lacks components the project's designs use. */
export async function confirmFrameworkChange(editor: Editor, project: ProjectInfo, framework: Framework): Promise<boolean> {
  const docs: DesignDoc[] = [];
  const seen = new Set<string>();
  for (const file of project.files) {
    seen.add(file.path);
    try {
      if (editor.file?.project === project.name && editor.file.path === file.path) {
        docs.push(editor.doc);
        continue;
      }
      docs.push(parseDesign((await readProjectFile(project.name, file.path)).text));
    } catch {
      // A file that cannot be read does not block the switch.
    }
  }
  if (editor.file?.project === project.name && !seen.has(editor.file.path)) docs.push(editor.doc);
  const combined = new Map<ComponentId, string[]>();
  for (const doc of docs) {
    for (const missing of missingComponents(doc, framework)) {
      combined.set(missing.component, [...(combined.get(missing.component) ?? []), ...missing.layers]);
    }
  }
  const missing = [...combined].map(([component, layers]) => ({ component, layers }));
  if (missing.length === 0) return true;
  const count = missing.reduce((total, entry) => total + entry.layers.length, 0);
  const answer = await ask(
    `Switch to ${frameworkLabel(framework)}?`,
    `${count} ${count === 1 ? "layer uses a component" : "layers use components"} that ${frameworkLabel(framework)} does not have: ${missingSummary(missing)}. They stay on the canvas, but ${frameworkLabel(framework)} has no look for them.`,
    [{ id: "switch", label: `Switch to ${frameworkLabel(framework)}`, kind: "primary" }],
  );
  return answer === "switch";
}
