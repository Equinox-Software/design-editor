// The Projects tab. A project is a workspace folder of .slate designs on the
// server: the tab lists projects, opens their files and follows the active one.

import { listProjects, type ProjectInfo, type ProjectsPayload, readProjectFile, setProjectLook } from "../../api/projects.ts";
import type { Look } from "../../core/components/looks.ts";
import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import { alertBox } from "../../ui/alert.ts";
import { whileBusy } from "../../ui/busy.ts";
import { brandMarkSrc } from "../../ui/brand.ts";
import { attachContextMenu } from "../../ui/context-menu.ts";
import { MENU } from "../../ui/classes.ts";
import { button, el } from "../../ui/dom.ts";
import { glyph, glyphButton } from "../../ui/glyphs.ts";
import { createMenu, type Menu } from "../../ui/menu.ts";
import { skeleton } from "../../ui/skeleton.ts";
import { createCodeScreenList } from "./code-screens.ts";
import type { ProjectHooks, ProjectsContext } from "./context.ts";
import { acceptFiles } from "./design-files.ts";
import { createProjectActions } from "./project-actions.ts";
import { type CardParts, drawProjectCard, frameworkSelect, inOrder, itemsAt, matching } from "./project-card.ts";
import { icon } from "./project-icons.ts";
import { createVersionList } from "./version-list.ts";
import { createWizard, type WizardMode } from "./wizard.ts";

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

const isFileProtocol = (): boolean => typeof location !== "undefined" && location.protocol === "file:";

export function createProjectsView(container: HTMLElement, hooks: ProjectHooks, options: ProjectsOptions = {}): ProjectsView {
  const request = options.request ?? fetch;
  let payload: ProjectsPayload | null = null;
  let error: string | null = null;
  let isLoading = false;
  let pending: Promise<void> | null = null;

  const openFile = async (project: string, path: string): Promise<void> => {
    try {
      const { text, version } = await whileBusy(readProjectFile(project, path, request));
      hooks.openFile(project, path, text, version);
    } catch (cause) {
      hooks.toast(m.projects_open_failed({ file: `${project}/${path}`, error: errorMessage(cause) }), "error");
    }
  };

  const setLook = async (name: string, look: Look | null): Promise<void> => {
    try {
      const updated = await whileBusy(setProjectLook(name, look, request));
      if (payload) payload.projects = payload.projects.map((project) => (project.name === name ? updated : project));
      render();
      hooks.lookChanged?.(name, updated.look ?? null);
    } catch (cause) {
      hooks.toast(errorMessage(cause), "error");
    }
  };

  const reload = async (): Promise<void> => {
    if (pending) return pending;
    if (isFileProtocol()) {
      render();
      return;
    }
    parts.versions.forget();
    isLoading = true;
    error = null;
    render();
    pending = (async () => {
      try {
        payload = await whileBusy(listProjects(request));
        hooks.onProjects?.(payload.projects);
      } catch (cause) {
        error = errorMessage(cause);
      } finally {
        isLoading = false;
        pending = null;
        render();
      }
    })();
    return pending;
  };

  const isTaken = (name: string): boolean => {
    const folder = name.trim().replace(/\s+/g, "-").toLowerCase();
    return payload?.projects.some((project) => project.name.toLowerCase() === folder) ?? false;
  };
  const context: ProjectsContext = { request, hooks, reload, openFile, isTaken };
  let menu: Menu | null = null;
  const cardMenu = (): Menu => {
    if (menu) return menu;
    const root = el("div", MENU);
    document.body.append(root);
    return (menu = createMenu(root));
  };
  const parts: CardParts = {
    versions: createVersionList(context),
    actions: createProjectActions(context),
    menu: { open: (items, x, y) => cardMenu().open(items, x, y), close: () => menu?.close(), isOpen: () => menu?.isOpen() ?? false },
    shown: { settings: new Set(), history: new Set(), designs: new Set() },
    screens: hooks.code ? createCodeScreenList(context, hooks.code) : null,
    setLook,
  };
  const wizard = createWizard(context, {
    templates: () => payload?.templates ?? [],
    connected: (project) => parts.screens?.unfold(project),
  });

  const drawToolbar = (): HTMLElement => {
    const importProject = button("btn btn-outline btn-sm", "", () => wizard.open("files"));
    importProject.append(glyph("import"), m.projects_import());
    importProject.title = m.projects_import_title();
    const refresh = button(
      "btn btn-ghost btn-square btn-sm projects-refresh flex-none text-muted [&_svg]:size-3.5 [&_svg]:fill-none [&_svg]:stroke-current [&_svg]:stroke-[1.35] [&_svg]:[stroke-linecap:round] [&_svg]:[stroke-linejoin:round] control-motion press",
      "",
      () => void reload(),
    );
    refresh.title = m.projects_refresh();
    refresh.setAttribute("aria-label", m.projects_refresh());
    refresh.replaceChildren(icon("refresh"));
    const create = button("btn btn-primary btn-sm", "", () => wizard.open("new"));
    create.append(glyph("plus"), m.projects_new());
    const actions = el("div", "projects-actions flex items-center gap-1.5 [&_.btn-primary]:flex-1 [&_.btn]:gap-1.5");
    actions.append(create, importProject, refresh);
    const toolbar = el("div", "sticky top-0 z-3 pt-2.5 pb-2.25 px-3 border-b border-b-base-300/72 bg-base-100/92 backdrop-blur-[10px]");
    toolbar.append(actions);
    return toolbar;
  };

  const drawContent = (): HTMLElement[] => {
    if (isFileProtocol()) return [drawOffline()];
    if (isLoading && !payload) return [skeleton("projects", m.projects_loading())];
    if (error)
      return [
        alertBox(
          "error",
          m.projects_load_failed({ error }),
          glyphButton("btn btn-outline btn-xs", "refresh", m.try_again(), m.try_again(), () => void reload()),
        ),
      ];
    if (!payload) return [];
    const { projects } = payload;
    if (projects.length === 0) return [drawSummary(payload), drawEmpty()];
    fillList();
    return [drawSummary(payload), ...(projects.length >= SEARCH_FROM ? [search] : []), list];
  };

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
    const projects = payload?.projects ?? [];
    const query = projects.length >= SEARCH_FROM ? search.value : "";
    const found = inOrder(projects, hooks.active()?.project).flatMap((project) => matching(project, query) ?? []);
    list.replaceChildren(...found.map((project) => drawProjectCard(context, project, parts)));
    if (found.length === 0) list.append(el("p", "empty-note pt-0.5 pb-1.5 px-1.5 text-muted text-sm leading-[1.5]", m.projects_no_match()));
  };

  const render = (): void => {
    const content = el("div", "flex flex-col gap-3 pt-3 pb-4.5 px-3");
    content.append(...drawContent());
    const hadFocus = document.activeElement === search;
    container.replaceChildren(...(isFileProtocol() ? [] : [drawToolbar()]), content);
    if (hadFocus) search.focus();
  };
  if (!isFileProtocol()) acceptFiles(container, (files) => wizard.open("files", files));

  const loaded = async (): Promise<ProjectsPayload | null> => {
    if (!payload) await reload();
    return payload;
  };
  const find = async (name: string): Promise<ProjectInfo | undefined> => (await loaded())?.projects.find((project) => project.name === name);

  render();
  return {
    show: () => void reload(),
    reload,
    openWizard: wizard.open,
    lookOf: async (name) => (await find(name))?.look ?? null,
    setLook,
    frameworkSelect(name) {
      const holder = el("span");
      void find(name).then((project) => project && holder.append(frameworkSelect(context, project)));
      return holder;
    },
  };
}

function drawSummary({ root }: ProjectsPayload): HTMLElement {
  const path = el("code", "projects-root min-w-0 truncate text-muted font-mono text-xs [direction:rtl] text-left");
  path.append(el("bdi", "", root));
  path.title = root;
  const row = el("div", "flex items-center gap-1.5 min-w-0 text-muted");
  row.append(icon("folder", "fill-none stroke-current stroke-[1.35] [stroke-linecap:round] [stroke-linejoin:round] flex-none size-3.25"), path);
  const summary = el("section", "projects-summary flex flex-col gap-1 py-0 px-0.5");
  summary.setAttribute("aria-label", m.projects_workspace());
  summary.append(row);
  return summary;
}

function drawEmpty(): HTMLElement {
  const mark = el("img", "brand-mark projects-empty-mark flex-none shadow-[0_1px_2px_rgba(20,20,18,0.18),0_0_0_1px_var(--hairline)] size-9 rounded-lg");
  Object.assign(mark, { src: brandMarkSrc(), alt: "", width: 36, height: 36 });
  const empty = el("div", "flex flex-col items-center gap-2 pt-6.5 pb-6 px-4.5 text-center");
  empty.append(
    mark,
    el("strong", "projects-empty-title font-display text-lg font-bold tracking-[-0.015em]", m.projects_empty_title()),
    el("p", "projects-empty-copy m-0 max-w-[34ch] text-muted text-sm leading-[1.5]", m.projects_empty_copy()),
  );
  return empty;
}

/** Shown when the page was opened as a file, without a server. */
function drawOffline(): HTMLElement {
  const mark = el(
    "span",
    "flex-none grid place-items-center size-7.5 border border-[color:color-mix(in_srgb,var(--accent)_20%,var(--border))] rounded-lg bg-primary-soft text-primary",
  );
  mark.setAttribute("aria-hidden", "true");
  mark.append(
    icon("folder", "projects-icon projects-offline-icon fill-none stroke-current stroke-[1.35] [stroke-linecap:round] [stroke-linejoin:round] size-3.75"),
  );
  const text = el("p", "projects-offline-text m-0 text-muted text-xs leading-[1.5]", m.projects_offline_text());
  text.append(
    el(
      "code",
      "projects-offline-command py-px px-1.25 border border-base-300 rounded-sm bg-base-100 text-base-content font-mono text-xs whitespace-nowrap",
      "bun run dev",
    ),
    m.projects_offline_tail(),
  );
  const copy = el("div", "flex flex-col gap-1 min-w-0");
  copy.append(el("strong", "projects-offline-title font-display text-lg font-bold tracking-[-0.01em]", m.projects_offline_title()), text);
  const box = el(
    "div",
    "flex items-start gap-2.75 p-3.5 border border-dashed border-[color:color-mix(in_srgb,var(--border)_82%,var(--text)_18%)] rounded-xl bg-base-200/55",
  );
  box.append(mark, copy);
  return box;
}
