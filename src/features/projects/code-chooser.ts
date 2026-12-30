// Chooses screens from the code of a project and draws them as designs.

import { type CodeScreen, drawCodeScreens, type ProjectInfo } from "../../api/projects.ts";
import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import { LIST_NOTE } from "../../ui/classes.ts";
import { button, el } from "../../ui/dom.ts";
import { glyphButton } from "../../ui/glyphs.ts";
import { codeModule } from "./code-module.ts";
import type { CodeHooks, ProjectsContext } from "./context.ts";

/** What stays chosen when the list is drawn again. */
export interface Chosen {
  filter: string;
  picked: Set<string>;
  openModules: Set<string>;
}

/** The first name for a new design that no design of the project has yet. */
function freePath(project: ProjectInfo): string {
  const taken = new Set(project.files.map((file) => file.path));
  let path = "screens.slate";
  for (let count = 2; taken.has(path); count += 1) path = `screens-${count}.slate`;
  return path;
}

function screensByModule(screens: CodeScreen[], filter: string): Array<[string, CodeScreen[]]> {
  const wanted = filter.trim().toLowerCase();
  return [
    ...Map.groupBy(
      screens.filter(({ module, name }) => `${module} ${name}`.toLowerCase().includes(wanted)),
      ({ module }) => module,
    ),
  ];
}

/** The filter, the screens by module, and what to do with the chosen ones. */
export function codeChooser({ request, hooks }: ProjectsContext, code: CodeHooks, project: ProjectInfo, chosen: Chosen, screens: CodeScreen[]): HTMLElement[] {
  const { picked, openModules } = chosen;
  const filter = el("input", "input input-sm code-filter");
  Object.assign(filter, { type: "search", placeholder: m.projects_code_filter({ count: screens.length }), value: chosen.filter, spellcheck: false });
  filter.setAttribute("aria-label", m.projects_code_filter_label());
  const list = el("div", "code-list max-h-[min(46vh,460px)] overflow-auto my-0 -mx-1.5");
  const foot = el("div", "code-foot flex flex-wrap items-center gap-1.5");

  const drawDesign = async (ids: string[], mode: "open" | "add"): Promise<void> => {
    for (const element of foot.querySelectorAll("button")) element.disabled = true;
    foot.prepend(el("span", "loading flex-[1_1_100%] p-0 text-muted text-sm", m.projects_code_drawing({ count: ids.length })));
    try {
      const result = await drawCodeScreens(project.name, ids, code.options(), project.name, request);
      hooks.openCode?.(project.name, freePath(project), result, mode);
    } catch (cause) {
      hooks.toast(m.projects_code_failed({ error: errorMessage(cause) }), "error");
    }
    drawFoot();
  };

  const clear = (): void => {
    picked.clear();
    drawList();
    drawFoot();
  };

  const drawFoot = (): void => {
    const count = picked.size;
    const draw = (mode: "open" | "add"): void => {
      const wanted = screens.filter(({ id }) => count === 0 || picked.has(id));
      void drawDesign(
        wanted.map(({ id }) => id),
        mode,
      );
    };
    const label = count === 0 ? m.projects_code_open_all({ count: screens.length }) : m.projects_code_open({ name: count });
    const add = glyphButton("btn btn-outline btn-xs", "import", m.projects_code_add(), m.projects_code_add_title(), () => draw("add"));
    add.disabled = count === 0;
    foot.replaceChildren(
      button("btn btn-primary btn-xs", label, () => draw("open")),
      add,
    );
    if (count > 0) foot.append(glyphButton("btn btn-link btn-xs", "close", m.clear(), m.projects_code_choose_none(), clear));
  };

  const drawList = (): void => {
    const modules = screensByModule(screens, chosen.filter);
    list.replaceChildren(
      ...modules.map(([module, entries]) => {
        const group = codeModule(module, entries, picked, openModules, { chosen: drawFoot, open: (id) => void drawDesign([id], "open") });
        group.open = chosen.filter.trim() !== "" || modules.length === 1 || openModules.has(module);
        return group;
      }),
    );
    if (modules.length === 0) list.append(el("div", LIST_NOTE, m.projects_code_no_match()));
  };

  filter.addEventListener("input", () => {
    chosen.filter = filter.value;
    drawList();
  });
  drawList();
  drawFoot();
  return [filter, list, foot];
}
