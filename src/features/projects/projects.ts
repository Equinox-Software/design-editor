// The Projects tab. A project is a workspace folder of .slate designs on the
// server: the tab lists projects, opens their files and follows the active one.

import type { Look } from "../../core/components/looks.ts";
import { m } from "../../paraglide/messages.js";
import { alertBox } from "../../ui/alert.ts";
import { MENU } from "../../ui/classes.ts";
import { attachContextMenu } from "../../ui/context-menu.ts";
import { button, el } from "../../ui/dom.ts";
import { glyph, glyphButton } from "../../ui/glyphs.ts";
import { createMenu, type Menu } from "../../ui/menu.ts";
import { skeleton } from "../../ui/skeleton.ts";
import { createCodeScreenList } from "./code-screens.ts";
import type { ProjectHooks } from "./context.ts";
import { acceptFiles } from "./design-files.ts";
import { noProjects, offlineNote, workspaceSummary } from "./list-notes.ts";
import { itemsAt } from "./more-menu.ts";
import { createProjectActions } from "./project-actions.ts";
import { type CardParts, drawProjectCard } from "./project-card.ts";
import { icon } from "./project-icons.ts";
import { inOrder, matching } from "./project-order.ts";
import { frameworkSelect } from "./project-settings.ts";
import { createVersionList } from "./version-list.ts";
import { createWizard, type Wizard } from "./wizard.ts";
import type { WizardMode } from "./wizard-pages.ts";
import { createWorkspace, isFileProtocol } from "./workspace.ts";

export interface ProjectsView {
  /** Called when the Projects tab becomes visible. */
  show(): void;
  /** Fetches the workspace and re-renders the list. */
  reload(): Promise<void>;
  /** Opens the new/import wizard. */
  openWizard(mode?: WizardMode, files?: File[]): void;
  /** The look chosen for a project; null when there is none. */
  lookOf(project: string): Promise<Look | null>;
  setLook(project: string, look: Look | null): Promise<void>;
  /** Chooses the framework of a project; empty until the projects are loaded. */
  frameworkSelect(project: string): HTMLElement;
}

export interface ProjectsOptions {
  /** Fetch implementation; injectable so tests can fake the server. */
  request?: typeof fetch;
}

/** With this many projects there is a field to search them. */
const SEARCH_FROM = 4;

const REFRESH =
  "btn btn-ghost btn-square btn-sm projects-refresh flex-none text-muted [&_svg]:size-3.5 [&_svg]:fill-none [&_svg]:stroke-current [&_svg]:stroke-[1.35] [&_svg]:[stroke-linecap:round] [&_svg]:[stroke-linejoin:round] control-motion press";

/** A menu that is only added to the page when it is opened. */
function createLateMenu(): Menu {
  let menu: Menu | null = null;
  const create = (): Menu => {
    const root = el("div", MENU);
    document.body.append(root);
    return createMenu(root);
  };
  return {
    open: (items, x, y) => (menu ??= create()).open(items, x, y),
    close: () => menu?.close(),
    isOpen: () => menu?.isOpen() ?? false,
  };
}

function drawToolbar(wizard: Wizard, reload: () => void): HTMLElement {
  const create = button("btn btn-primary btn-sm", "", () => wizard.open("new"));
  create.append(glyph("plus"), m.projects_new());
  const importProject = button("btn btn-outline btn-sm", "", () => wizard.open("files"), m.projects_import_title());
  importProject.append(glyph("import"), m.projects_import());
  const refresh = button(REFRESH, "", reload, m.projects_refresh());
  refresh.setAttribute("aria-label", m.projects_refresh());
  refresh.append(icon("refresh"));
  const actions = el("div", "projects-actions flex items-center gap-1.5 [&_.btn-primary]:flex-1 [&_.btn]:gap-1.5");
  actions.append(create, importProject, refresh);
  const toolbar = el("div", "sticky top-0 z-3 pt-2.5 pb-2.25 px-3 border-b border-b-base-300/72 bg-base-100/92 backdrop-blur-[10px]");
  toolbar.append(actions);
  return toolbar;
}

export function createProjectsView(container: HTMLElement, hooks: ProjectHooks, options: ProjectsOptions = {}): ProjectsView {
  const workspace = createWorkspace(
    hooks,
    options.request ?? fetch,
    () => render(),
    () => parts.versions.forget(),
  );
  const { state, context } = workspace;
  const { reload } = context;
  const parts: CardParts = {
    versions: createVersionList(context),
    actions: createProjectActions(context),
    menu: createLateMenu(),
    unfolded: { settings: new Set(), history: new Set() },
    uncut: new Set(),
    screens: hooks.code ? createCodeScreenList(context, hooks.code) : null,
    setLook: workspace.setLook,
  };
  const wizard = createWizard(context, {
    templates: () => state.payload?.templates ?? [],
    connected: (project) => parts.screens?.unfold(project),
  });

  const list = el("div", "projects-list grid gap-3 items-start grid-cols-1");
  attachContextMenu(list, (place) => {
    const target = (place?.target ?? document.activeElement) as Element | null;
    const items = target && itemsAt(target);
    if (!items) return;
    const { left, bottom } = target.getBoundingClientRect();
    parts.menu.open(items, place?.clientX ?? left, place?.clientY ?? bottom);
  });
  const search = el("input", "input input-sm projects-search");
  Object.assign(search, { type: "search", placeholder: m.projects_search(), spellcheck: false });
  search.setAttribute("aria-label", m.projects_search());
  search.addEventListener("input", () => fillList());

  const fillList = (): void => {
    const projects = state.payload?.projects ?? [];
    const query = projects.length >= SEARCH_FROM ? search.value : "";
    const found = inOrder(projects, hooks.active()?.project).flatMap((project) => matching(project, query) ?? []);
    list.replaceChildren(...found.map((project) => drawProjectCard(context, project, parts)));
    if (found.length === 0) list.append(el("p", "empty-note pt-0.5 pb-1.5 px-1.5 text-muted text-sm leading-[1.5]", m.projects_no_match()));
  };

  const drawContent = (): HTMLElement[] => {
    const { payload, error, isLoading } = state;
    if (isFileProtocol()) return [offlineNote()];
    if (isLoading && !payload) return [skeleton("projects", m.projects_loading())];
    if (error) {
      const retry = glyphButton("btn btn-outline btn-xs", "refresh", m.try_again(), m.try_again(), () => void reload());
      return [alertBox("error", m.projects_load_failed({ error }), retry)];
    }
    if (!payload) return [];
    if (payload.projects.length === 0) return [workspaceSummary(payload), noProjects()];
    fillList();
    return [workspaceSummary(payload), ...(payload.projects.length >= SEARCH_FROM ? [search] : []), list];
  };

  const render = (): void => {
    const content = el("div", "flex flex-col gap-3 pt-3 pb-4.5 px-3");
    content.append(...drawContent());
    const hadFocus = document.activeElement === search;
    container.replaceChildren(...(isFileProtocol() ? [] : [drawToolbar(wizard, () => void reload())]), content);
    if (hadFocus) search.focus();
  };
  if (!isFileProtocol()) acceptFiles(container, (files) => wizard.open("files", files));

  render();
  return {
    show: () => void reload(),
    reload,
    openWizard: wizard.open,
    lookOf: async (name) => (await workspace.find(name))?.look ?? null,
    setLook: workspace.setLook,
    frameworkSelect(name) {
      const holder = el("span");
      void workspace.find(name).then((project) => project && holder.append(frameworkSelect(context, project)));
      return holder;
    },
  };
}
