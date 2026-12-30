// The screens found in the code of a project, to draw as designs.

import { type CodeScreen, type CodeScreens, drawCodeScreens, listCodeScreens, type ProjectInfo } from "../../api/projects.ts";
import { devices } from "../../core/design/devices.ts";
import { m } from "../../paraglide/messages.js";
import { getLocale } from "../../paraglide/runtime.js";
import { errorMessage } from "../../shared/text.ts";
import { alertBox } from "../../ui/alert.ts";
import { LIST_NOTE } from "../../ui/classes.ts";
import { button, el } from "../../ui/dom.ts";
import { skeleton } from "../../ui/skeleton.ts";
import type { ProjectHooks, ProjectsContext } from "./context.ts";
import { glyphButton } from "../../ui/glyphs.ts";

/** What stays as it is when the projects are drawn again. */
interface CodeState {
  isOpen: boolean;
  isLoading: boolean;
  found: CodeScreens | null;
  error: string | null;
  filter: string;
  picked: Set<string>;
  openModules: Set<string>;
  /** Where the list is shown. */
  holder: HTMLElement | null;
}

type CodeHooks = NonNullable<ProjectHooks["code"]>;

export interface CodeScreenList {
  fill(holder: HTMLElement, project: ProjectInfo): void;
  /** Unfolds the list of a project from the next time it is drawn. */
  unfold(project: string): void;
}

export function createCodeScreenList(context: ProjectsContext, code: CodeHooks): CodeScreenList {
  const states = new Map<string, CodeState>();
  const stateOf = (project: string): CodeState => {
    let state = states.get(project);
    if (!state)
      states.set(
        project,
        (state = { isOpen: false, isLoading: false, found: null, error: null, filter: "", picked: new Set(), openModules: new Set(), holder: null }),
      );
    return state;
  };

  const load = async (project: ProjectInfo, isFresh: boolean): Promise<void> => {
    const state = stateOf(project.name);
    state.isLoading = true;
    state.error = null;
    draw(project);
    try {
      state.found = await listCodeScreens(project.name, code.options().lang, isFresh, context.request);
      const known = new Set(state.found.screens.map((screen) => screen.id));
      for (const id of state.picked) if (!known.has(id)) state.picked.delete(id);
    } catch (cause) {
      state.error = errorMessage(cause);
    }
    state.isLoading = false;
    draw(project);
  };

  const draw = (project: ProjectInfo): void => {
    const state = stateOf(project.name);
    const { holder, found } = state;
    if (!holder) return;
    const toggle = button(
      "code-toggle [.project-code_&]:my-0 [.project-code_&]:-mx-1 [.project-code_&]:p-1 [.project-code_&]:w-[calc(100%_+_8px)] [.project-code_&]:text-sm flex items-center gap-1.5 my-0 -mx-1.5 py-1.25 px-1.5 rounded-lg bg-transparent text-sm font-medium text-left before:flex-none before:size-1.25 before:[margin-inline:2px_1px] before:border-muted before:border-r-[1.5px] before:border-b-[1.5px] before:transform-[rotate(-45deg)] aria-expanded:before:transform-[rotate(45deg)] hover:bg-base-100 [&_small]:ml-auto [&_small]:text-muted [&_small]:text-xs [&_small]:font-normal [&_small]:tabular-nums",
      m.projects_code(),
      () => {
        state.isOpen = !state.isOpen;
        draw(project);
      },
    );
    toggle.setAttribute("aria-expanded", String(state.isOpen));
    if (found) toggle.append(el("small", "", String(found.screens.length)));
    holder.replaceChildren(toggle);
    if (!state.isOpen) return;
    if (state.error)
      holder.append(
        alertBox(
          "error",
          state.error,
          glyphButton("btn btn-outline btn-xs", "refresh", m.try_again(), m.try_again(), () => void load(project, true)),
        ),
      );
    if (!found) {
      if (state.isLoading) holder.append(skeleton("code-screens"));
      else if (!state.error) void load(project, false);
      return;
    }
    if (found.screens.length === 0) {
      holder.append(
        el("div", LIST_NOTE, m.projects_code_none()),
        glyphButton("btn btn-outline btn-xs", "refresh", m.projects_code_look_again(), m.projects_code_look_again(), () => void load(project, true)),
      );
      return;
    }
    holder.append(
      drawOptions(code, found.languages, (isFresh) => void load(project, isFresh)),
      ...drawChooser(context, code, project, state, found.screens),
    );
  };

  return {
    fill(holder, project) {
      stateOf(project.name).holder = holder;
      draw(project);
    },
    unfold(project) {
      stateOf(project).isOpen = true;
    },
  };
}

function choice(label: string, value: string, entries: Array<[string, string]>, run: (value: string) => void): HTMLSelectElement {
  const select = el("select", "select select-sm");
  select.setAttribute("aria-label", label);
  select.title = label;
  select.append(...entries.map(([id, text]) => new Option(text, id, false, id === value)));
  select.addEventListener("change", () => run(select.value));
  return select;
}

function drawOptions(code: CodeHooks, languages: string[], load: (isFresh: boolean) => void): HTMLElement {
  const { lang, width, height } = code.options();
  const sizes = devices().map(({ id, label, w, h }): [string, string] => [id, `${label}, ${w} × ${h}`]);
  const picked = code.device();
  const device = picked === "custom" || sizes.some(([id]) => id === picked) ? picked : sizes[0][0];
  if (device === "custom") sizes.push(["custom", m.projects_code_custom({ width, height })]);
  const names = new Intl.DisplayNames([getLocale()], { type: "language" });
  const allLanguages = [...new Set([...languages, "en", lang])].sort();
  const refresh = glyphButton("btn btn-ghost btn-sm", "refresh", m.projects_code_look_new(), m.projects_code_look_new(), () => load(true));
  const bar = el("div", "flex gap-1.5 [&_select]:flex-[1_1_0]");
  bar.append(
    choice(
      m.projects_code_language(),
      lang,
      allLanguages.map((id) => [id, names.of(id) ?? id]),
      (value) => {
        code.change({ lang: value });
        load(false);
      },
    ),
    choice(m.projects_code_size(), device, sizes, (value) => code.change({ device: value })),
    refresh,
  );
  return bar;
}

/** The first name for a new design that no design of the project has yet. */
function freePath(project: ProjectInfo): string {
  const taken = new Set(project.files.map((file) => file.path));
  let path = "screens.slate";
  for (let count = 2; taken.has(path); count += 1) path = `screens-${count}.slate`;
  return path;
}

/** The filter, the screens by module, and what to do with the chosen ones. */
function drawChooser({ request, hooks }: ProjectsContext, code: CodeHooks, project: ProjectInfo, state: CodeState, screens: CodeScreen[]): HTMLElement[] {
  const filter = el("input", "input input-sm code-filter [.project-live-form_&]:flex-1 [.project-live-form_&]:min-w-0");
  Object.assign(filter, { type: "search", placeholder: m.projects_code_filter({ count: screens.length }), value: state.filter, spellcheck: false });
  filter.setAttribute("aria-label", m.projects_code_filter_label());
  const list = el("div", "code-list max-h-[min(46vh,460px)] overflow-auto my-0 -mx-1.5");
  const foot = el("div", "code-foot flex flex-wrap items-center gap-1.5");

  const drawDesign = async (ids: string[], mode: "open" | "add"): Promise<void> => {
    for (const element of foot.querySelectorAll("button")) element.disabled = true;
    foot.prepend(
      el(
        "span",
        "loading text-muted text-sm py-2 px-0.5 [&.error]:text-error [.projects-error_&]:[&.error]:p-0 [.projects-error_&]:[&.error]:leading-[1.45] [.code-foot_&]:flex-[1_1_100%] [.code-foot_&]:p-0",
        m.projects_code_drawing({ count: ids.length }),
      ),
    );
    try {
      const result = await drawCodeScreens(project.name, ids, code.options(), project.name, request);
      hooks.openCode?.(project.name, freePath(project), result, mode);
    } catch (cause) {
      hooks.toast(m.projects_code_failed({ error: errorMessage(cause) }), "error");
    }
    drawFoot();
  };

  const drawFoot = (): void => {
    const count = state.picked.size;
    const ids = (): string[] => screens.filter((screen) => count === 0 || state.picked.has(screen.id)).map((screen) => screen.id);
    const add = glyphButton("btn btn-outline btn-xs", "import", m.projects_code_add(), m.projects_code_add_title(), () => void drawDesign(ids(), "add"));
    add.disabled = count === 0;
    foot.replaceChildren(
      button(
        "btn btn-primary btn-xs",
        count === 0 ? m.projects_code_open_all({ count: screens.length }) : m.projects_code_open({ name: count }),
        () => void drawDesign(ids(), "open"),
      ),
      add,
    );
    if (count === 0) return;
    foot.append(
      glyphButton("btn btn-link btn-xs", "close", m.clear(), m.projects_code_choose_none(), () => {
        state.picked.clear();
        drawList();
        drawFoot();
      }),
    );
  };

  const drawList = (): void => {
    const wanted = state.filter.trim().toLowerCase();
    const modules = new Map<string, CodeScreen[]>();
    for (const screen of screens) {
      if (wanted && !`${screen.module} ${screen.name}`.toLowerCase().includes(wanted)) continue;
      modules.set(screen.module, [...(modules.get(screen.module) ?? []), screen]);
    }
    list.replaceChildren(
      ...[...modules].map(([module, entries]) => {
        const group = drawModule(module, entries, state, { chosen: drawFoot, open: (id) => void drawDesign([id], "open") });
        group.open = Boolean(wanted) || modules.size === 1 || state.openModules.has(module);
        return group;
      }),
    );
    if (modules.size === 0) list.append(el("div", LIST_NOTE, m.projects_code_no_match()));
  };

  filter.addEventListener("input", () => {
    state.filter = filter.value;
    drawList();
  });
  drawList();
  drawFoot();
  return [filter, list, foot];
}

/** The screens of one module, chosen one by one or all at once. */
function drawModule(
  module: string,
  screens: CodeScreen[],
  { picked, openModules }: CodeState,
  on: { chosen(): void; open(id: string): void },
): HTMLDetailsElement {
  const group = el(
    "details",
    "code-module [&>summary]:before:flex-none [&>summary]:before:size-1.25 [&>summary]:before:[margin-inline:2px_1px] [&>summary]:before:border-muted [&>summary]:before:border-r-[1.5px] [&>summary]:before:border-b-[1.5px] [&>summary]:before:transform-[rotate(-45deg)] open:[&>summary]:before:transform-[rotate(45deg)] [&>summary_small]:ml-auto [&>summary_small]:text-muted [&>summary_small]:text-xs [&>summary_small]:font-normal [&>summary_small]:tabular-nums [&>summary]:sticky [&>summary]:top-0 [&>summary]:flex [&>summary]:items-center [&>summary]:gap-1.5 [&>summary]:py-1 [&>summary]:px-1.5 [&>summary]:bg-base-200 [&>summary]:text-sm [&>summary]:cursor-pointer [&>summary]:list-none [&>summary::-webkit-details-marker]:hidden [&>summary_span]:overflow-hidden [&>summary_span]:text-ellipsis [&>summary_span]:whitespace-nowrap [&_input]:flex-none [&_input]:m-0 motion-safe:details-content:[interpolate-size:allow-keywords] motion-safe:details-content:overflow-clip motion-safe:details-content:[contain:layout] motion-safe:details-content:[transition:block-size_0.18s_var(--ease-out),content-visibility_0.18s] motion-safe:details-content:transition-discrete motion-safe:not-open:details-content:[block-size:0]",
  );
  group.addEventListener("toggle", () => {
    if (group.open) openModules.add(module);
    else openModules.delete(module);
  });
  const choose = (id: string, isChosen: boolean): void => void (isChosen ? picked.add(id) : picked.delete(id));

  const all = el("input");
  all.type = "checkbox";
  all.setAttribute("aria-label", m.projects_code_choose_all({ module }));
  const boxes = screens.map(({ id }) => {
    const box = el("input");
    box.type = "checkbox";
    box.addEventListener("change", () => {
      choose(id, box.checked);
      showChosen();
      on.chosen();
    });
    return box;
  });
  const showChosen = (): void => {
    for (const [index, box] of boxes.entries()) box.checked = picked.has(screens[index].id);
    const count = boxes.filter((box) => box.checked).length;
    all.checked = count === boxes.length;
    all.indeterminate = count > 0 && count < boxes.length;
  };
  all.addEventListener("change", () => {
    for (const { id } of screens) choose(id, all.checked);
    showChosen();
    on.chosen();
  });

  const head = el("summary");
  head.append(all, el("span", "", module), el("small", "", String(screens.length)));
  group.append(head);
  for (const [index, screen] of screens.entries()) {
    const label = el("label");
    label.append(boxes[index], el("span", "", screen.name));
    label.title = screen.file;
    const row = el(
      "div",
      "code-screen [&_label_span]:overflow-hidden [&_label_span]:text-ellipsis [&_label_span]:whitespace-nowrap [&_input]:flex-none [&_input]:m-0 flex items-center py-0 pr-1 pl-4.5 rounded-lg hover:bg-base-100 [&_label]:flex-1 [&_label]:flex [&_label]:items-center [&_label]:gap-1.75 [&_label]:min-w-0 [&_label]:py-1 [&_label]:px-0 [&_label]:text-sm",
    );
    row.append(
      label,
      glyphButton("btn btn-link btn-xs", "open", m.open(), m.projects_code_open({ name: screen.name }), () => on.open(screen.id)),
    );
    group.append(row);
  }
  showChosen();
  return group;
}
