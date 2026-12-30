// The screens found in the code of a project, to draw as designs.

import { type CodeScreens, listCodeScreens, type ProjectInfo } from "../../api/projects.ts";
import { devices } from "../../core/design/devices.ts";
import { m } from "../../paraglide/messages.js";
import { getLocale } from "../../paraglide/runtime.js";
import { errorMessage } from "../../shared/text.ts";
import { alertBox } from "../../ui/alert.ts";
import { LIST_NOTE } from "../../ui/classes.ts";
import { button, el } from "../../ui/dom.ts";
import { glyphButton } from "../../ui/glyphs.ts";
import { skeleton } from "../../ui/skeleton.ts";
import { type Chosen, codeChooser } from "./code-chooser.ts";
import type { CodeHooks, ProjectsContext } from "./context.ts";

/** What stays as it is when the projects are drawn again. */
interface CodeState extends Chosen {
  isOpen: boolean;
  isLoading: boolean;
  found: CodeScreens | null;
  error: string | null;
  /** Where the list is shown. */
  holder: HTMLElement | null;
}

export interface CodeScreenList {
  fill(holder: HTMLElement, project: ProjectInfo): void;
  /** Unfolds the list of a project from the next time it is drawn. */
  unfold(project: string): void;
}

const TOGGLE =
  "code-toggle flex items-center gap-1.5 my-0 -mx-1 p-1 w-[calc(100%_+_8px)] rounded-lg bg-transparent text-sm font-medium text-left before:flex-none before:size-1.25 before:[margin-inline:2px_1px] before:border-muted before:border-r-[1.5px] before:border-b-[1.5px] before:transform-[rotate(-45deg)] aria-expanded:before:transform-[rotate(45deg)] hover:bg-base-100";

const newState = (): CodeState => ({
  isOpen: false,
  isLoading: false,
  found: null,
  error: null,
  filter: "",
  picked: new Set(),
  openModules: new Set(),
  holder: null,
});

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

export function createCodeScreenList(context: ProjectsContext, code: CodeHooks): CodeScreenList {
  const states = new Map<string, CodeState>();
  const stateOf = (project: string): CodeState => {
    const state = states.get(project) ?? newState();
    states.set(project, state);
    return state;
  };

  const load = async (project: ProjectInfo, isFresh: boolean): Promise<void> => {
    const state = stateOf(project.name);
    Object.assign(state, { isLoading: true, error: null });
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

  const drawToggle = (project: ProjectInfo, state: CodeState): HTMLElement => {
    const toggle = button(TOGGLE, m.projects_code(), () => {
      state.isOpen = !state.isOpen;
      draw(project);
    });
    toggle.setAttribute("aria-expanded", String(state.isOpen));
    if (state.found) toggle.append(el("small", "ml-auto text-muted text-xs font-normal tabular-nums", String(state.found.screens.length)));
    return toggle;
  };

  const drawScreens = (project: ProjectInfo, state: CodeState): HTMLElement[] => {
    const refresh = (label: string): HTMLElement => glyphButton("btn btn-outline btn-xs", "refresh", label, label, () => void load(project, true));
    const { found, error, isLoading } = state;
    const parts = error ? [alertBox("error", error, refresh(m.try_again()))] : [];
    if (!found) return isLoading ? [...parts, skeleton("code-screens")] : parts;
    if (found.screens.length === 0) return [...parts, el("div", LIST_NOTE, m.projects_code_none()), refresh(m.projects_code_look_again())];
    const options = drawOptions(code, found.languages, (isFresh) => void load(project, isFresh));
    return [...parts, options, ...codeChooser(context, code, project, state, found.screens)];
  };

  const draw = (project: ProjectInfo): void => {
    const state = stateOf(project.name);
    if (!state.holder) return;
    state.holder.replaceChildren(drawToggle(project, state), ...(state.isOpen ? drawScreens(project, state) : []));
    if (state.isOpen && !state.found && !state.isLoading && !state.error) void load(project, false);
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
