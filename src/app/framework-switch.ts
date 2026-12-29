// Asks before a project moves to a framework that lacks components.

import { readProjectFile, type ProjectInfo } from "../api/projects.ts";
import {
  type ComponentId,
  componentLabel,
  componentsLacking,
  type Framework,
  frameworkLabel,
  type MissingComponent,
  missingComponents,
  supportsComponent,
} from "../core/components.ts";
import { parseDesign } from "../core/format/parse.ts";
import type { DesignDoc } from "../core/model.ts";
import type { Editor } from "../core/state.ts";
import { alertBox } from "../ui/alert.ts";
import { ask } from "../ui/dialog.ts";
import { el } from "../ui/dom.ts";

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
  const list = el("ul", "framework-missing");
  for (const { component, layers } of missing) {
    const names = [...new Set(layers)];
    const more = names.length > MOST_NAMES ? ` and ${names.length - MOST_NAMES} more` : "";
    const row = el("li");
    row.append(
      el("strong", "", componentLabel(component)),
      el("span", "framework-count", `${layers.length} ×`),
      el("small", "", `${names.slice(0, MOST_NAMES).join(", ")}${more}`),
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
  const body = el("div", "framework-switch");
  if (count > 0) {
    body.append(
      alertBox("warning", `${count === 1 ? "1 layer uses a component" : `${count} layers use components`} that ${name} does not have.`),
      usedList(missing),
      el("p", "", `Nothing is deleted: the layers stay as designed, but ${name} has no look for them and whoever builds the screen has to make them by hand.`),
    );
  } else body.append(el("p", "", `The designs of ${project.name} use nothing that ${name} lacks.`));
  const unused = lost.filter(({ id }) => !missing.some(({ component }) => component === id));
  if (unused.length > 0) body.append(el("p", "framework-lost", `The Library no longer offers: ${unused.map(({ label }) => label).join(", ")}.`));

  const answer = await ask(`Switch ${project.name} to ${name}?`, body, [{ id: "switch", label: `Switch to ${name}`, kind: "primary" }]);
  return answer === "switch";
}
