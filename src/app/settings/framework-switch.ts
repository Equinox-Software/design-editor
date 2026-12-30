// Asks before a project moves to a framework that lacks components.

import { readProjectFile, type ProjectInfo } from "../../api/projects.ts";
import {
  type ComponentId,
  componentLabel,
  componentsLacking,
  type Framework,
  frameworkLabel,
  type MissingComponent,
  missingComponents,
  supportsComponent,
} from "../../core/components/components.ts";
import { parseDesign } from "../../core/format/parse.ts";
import type { DesignDoc } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { alertBox } from "../../ui/alert.ts";
import { ask } from "../../ui/dialog.ts";
import { FRAMEWORK_MISSING } from "../../ui/classes.ts";
import { el } from "../../ui/dom.ts";
import { m } from "../base/i18n.ts";

/** Names shown per component; the rest is a number. */
const MOST_NAMES = 4;

/** All designs of a project, the open one with its unsaved changes. */
async function designsOf(editor: Editor, project: ProjectInfo): Promise<DesignDoc[]> {
  const open = editor.file?.project === project.name ? editor.file.path : null;
  const paths = project.files.map(({ path }) => path).filter((path) => path !== open);
  const saved = await Promise.all(
    paths.map(async (path) => {
      try {
        return parseDesign((await readProjectFile(project.name, path)).text);
      } catch {
        // A file that cannot be read does not block the switch.
        return null;
      }
    }),
  );
  return [...(open === null ? [] : [editor.doc]), ...saved.filter((doc) => doc !== null)];
}

function missingInAll(docs: readonly DesignDoc[], framework: Framework): MissingComponent[] {
  const layers = new Map<ComponentId, string[]>();
  for (const doc of docs)
    for (const missing of missingComponents(doc, framework)) layers.set(missing.component, [...(layers.get(missing.component) ?? []), ...missing.layers]);
  return [...layers].map(([component, names]) => ({ component, layers: names }));
}

function usedList(missing: readonly MissingComponent[]): HTMLElement {
  const list = el("ul", FRAMEWORK_MISSING);
  for (const { component, layers } of missing) {
    const names = [...new Set(layers)];
    const shown = names.slice(0, MOST_NAMES).join(", ");
    const row = el("li");
    row.append(
      el("strong", "", componentLabel(component)),
      el("span", "text-muted tabular-nums", `${layers.length} ×`),
      el("small", "", names.length > MOST_NAMES ? m.app_framework_more({ names: shown, count: names.length - MOST_NAMES }) : shown),
    );
    list.append(row);
  }
  return list;
}

/** Says what gets lost with the new framework: first what the designs use, then what the Library no longer offers. */
export async function confirmFrameworkChange(editor: Editor, project: ProjectInfo, framework: Framework): Promise<boolean> {
  const current = project.framework ?? "mui";
  const missing = missingInAll(await designsOf(editor, project), framework);
  const lost = componentsLacking(framework).filter(({ id }) => supportsComponent(current, id));
  if (missing.length === 0 && lost.length === 0) return true;

  const name = frameworkLabel(framework);
  const count = missing.reduce((total, { layers }) => total + layers.length, 0);
  const body = el("div", "framework-switch [&_.alert]:mb-2.5");
  if (count > 0) {
    body.append(
      alertBox("warning", count === 1 ? m.app_framework_layers_one({ name }) : m.app_framework_layers_many({ count, name })),
      usedList(missing),
      el("p", "", m.app_framework_kept({ name })),
    );
  } else body.append(el("p", "", m.app_framework_fits({ project: project.name, name })));
  const unused = lost.filter(({ id }) => !missing.some(({ component }) => component === id));
  if (unused.length > 0) body.append(el("p", "framework-lost text-muted", m.app_framework_lost({ components: unused.map(({ label }) => label).join(", ") })));

  const answer = await ask(m.app_framework_ask({ project: project.name, name }), body, [
    { id: "switch", label: m.app_framework_switch({ name }), kind: "primary" },
  ]);
  return answer === "switch";
}
