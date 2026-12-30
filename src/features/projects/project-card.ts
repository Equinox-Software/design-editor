// One project in the list: its designs, settings, code and versions.

import { disconnectCodebase, type ProjectFile, type ProjectInfo, setProjectFramework, setProjectLiveUrl } from "../../api/projects.ts";
import { type Framework, frameworkLabel, FRAMEWORKS } from "../../core/components/components.ts";
import type { Look } from "../../core/components/looks.ts";
import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import { button, el } from "../../ui/dom.ts";
import { glyph, glyphButton, showGlyph } from "../../ui/glyphs.ts";
import { lookSelect } from "../../ui/look-select.ts";
import type { Menu, MenuItem } from "../../ui/menu.ts";
import { formatRelativeDate, formatSize } from "../../ui/readable.ts";
import type { CodeScreenList } from "./code-screens.ts";
import { openCodebasePicker } from "./codebase-picker.ts";
import type { ProjectsContext } from "./context.ts";
import { acceptFiles } from "./design-files.ts";
import { designLabel, type ProjectActions } from "./project-actions.ts";
import { icon } from "./project-icons.ts";
import type { VersionList } from "./version-list.ts";

export interface CardParts {
  versions: VersionList;
  actions: ProjectActions;
  menu: Menu;
  /** Projects whose settings, versions or whole list of designs are shown. */
  shown: Record<"settings" | "history" | "designs", Set<string>>;
  screens: CodeScreenList | null;
  setLook(project: string, look: Look | null): Promise<void>;
}

/** Longer lists of designs are cut until somebody asks for the rest. */
const MOST_DESIGNS = 6;

const initialOf = (name: string): string => (name.match(/[A-Za-z0-9]/)?.[0] ?? name.trim().charAt(0) ?? "#").toUpperCase();

const lastChange = ({ files }: ProjectInfo): number => Math.max(0, ...files.map(({ modified }) => modified));

const whenChanged = (time: number): string => (time > 0 ? formatRelativeDate(new Date(time).toISOString()) : "");

/** The open project first, then the ones changed last. */
export function inOrder(projects: ProjectInfo[], active: string | undefined): ProjectInfo[] {
  const isActive = ({ name }: ProjectInfo): number => Number(name === active);
  return [...projects].sort((a, b) => isActive(b) - isActive(a) || lastChange(b) - lastChange(a) || a.name.localeCompare(b.name));
}

/** The designs of a project that fit a search; all of them when its name does, null when nothing does. */
export function matching(project: ProjectInfo, query: string): ProjectInfo | null {
  const wanted = query.trim().toLowerCase();
  if (!wanted || project.name.toLowerCase().includes(wanted)) return project;
  const files = project.files.filter(({ path }) => path.toLowerCase().includes(wanted));
  return files.length > 0 ? { ...project, files } : null;
}

export function drawProjectCard(context: ProjectsContext, project: ProjectInfo, parts: CardParts): HTMLElement {
  const card = el("section", "project-card");
  card.setAttribute("aria-label", project.name);
  const isActive = context.hooks.active()?.project === project.name;
  card.classList.toggle("active", isActive);
  acceptFiles(card, (files) => void parts.actions.addFiles(project, files));
  card.append(drawHead(project, isActive, parts), drawFiles(context, project, parts));
  if (project.codebase?.exists && parts.screens) {
    const holder = el("div", "project-code");
    parts.screens.fill(holder, project);
    card.append(holder);
  }
  card.append(...drawFolds(context, card, project, parts));
  return card;
}

const menuItems = new WeakMap<Element, () => MenuItem[]>();

/** What the menu of a project or a design offers, for a click with the right button on it. */
export function itemsAt(target: Element): MenuItem[] | null {
  const row = target.closest(".project-file-row, .project-head");
  const more = row?.querySelector(".project-more");
  return (more && menuItems.get(more)?.()) ?? null;
}

function menuButton(menu: Menu, label: string, items: () => MenuItem[]): HTMLButtonElement {
  const open = glyphButton("btn btn-ghost btn-xs project-more", "more", label, label, () => {
    const { left, bottom } = open.getBoundingClientRect();
    menu.open(items(), left, bottom + 4);
  });
  menuItems.set(open, items);
  open.setAttribute("aria-haspopup", "menu");
  return open;
}

function drawHead(project: ProjectInfo, isActive: boolean, { actions, menu }: CardParts): HTMLElement {
  const avatar = el("span", "project-avatar", initialOf(project.name));
  avatar.setAttribute("aria-hidden", "true");
  const changed = whenChanged(lastChange(project));
  const name = el("span", "project-name", project.name);
  name.title = project.path;
  const heading = el("div", "project-heading");
  heading.append(name);
  if (changed) heading.append(el("span", "project-meta", changed));
  const head = el("header", "project-head");
  head.append(avatar, heading);
  if (isActive) head.append(el("span", "project-open-chip", m.projects_is_open()));
  head.append(
    glyphButton("btn btn-ghost btn-xs", "plus", m.projects_new_design_in({ project: project.name }), m.cmd_new_design(), () => void actions.newDesign(project)),
    menuButton(menu, m.projects_more_for({ name: project.name }), () => actions.projectItems(project)),
  );
  return head;
}

function drawFiles(context: ProjectsContext, project: ProjectInfo, parts: CardParts): HTMLElement {
  if (project.files.length === 0) {
    const empty = el("div", "project-empty", m.projects_no_designs());
    empty.append(
      button("text-link", m.projects_start_new(), () => void parts.actions.newDesign(project)),
      ".",
    );
    return empty;
  }
  const files = el("div", "project-files");
  const active = context.hooks.active();
  const isCut = project.files.length > MOST_DESIGNS + 1 && !parts.shown.designs.has(project.name);
  const isOpen = (file: ProjectFile): boolean => active?.project === project.name && active.path === file.path;
  const shown = isCut ? project.files.filter((file, index) => index < MOST_DESIGNS || isOpen(file)) : project.files;
  files.append(...shown.map((file) => drawFile(context, project, file, isOpen(file), parts)));
  if (isCut) {
    const more = button("project-files-more", m.projects_show_all({ count: project.files.length }), () => {
      parts.shown.designs.add(project.name);
      files.replaceWith(drawFiles(context, project, parts));
    });
    files.append(more);
  }
  return files;
}

function drawFile({ openFile }: ProjectsContext, project: ProjectInfo, file: ProjectFile, isActive: boolean, { actions, menu }: CardParts): HTMLElement {
  const open = button("project-file", "", () => {
    open.setAttribute("aria-busy", "true");
    void openFile(project.name, file.path).finally(() => open.removeAttribute("aria-busy"));
  });
  open.classList.toggle("active", isActive);
  if (isActive) open.setAttribute("aria-current", "true");
  const label = designLabel(file.path);
  const folderEnd = label.lastIndexOf("/") + 1;
  const name = el("span", "project-file-name");
  if (folderEnd > 0) name.append(el("span", "project-file-folder", label.slice(0, folderEnd)));
  name.append(label.slice(folderEnd));
  open.append(icon("file", "projects-icon project-file-icon"), name, el("span", "project-file-time", whenChanged(file.modified)));
  open.title = `${project.path}/${file.path} · ${formatSize(file.size)}`;
  const row = el("div", "project-file-row");
  row.append(
    open,
    menuButton(menu, m.projects_more_for({ name: label }), () => actions.designItems(project, file)),
  );
  return row;
}

/** The settings and the versions, which are out of the way until somebody wants them. */
function drawFolds(context: ProjectsContext, card: HTMLElement, project: ProjectInfo, { shown, versions, setLook }: CardParts): HTMLElement[] {
  const { hooks } = context;
  const settings = el("div", "project-details");
  if (hooks.gitRow) settings.append(hooks.gitRow(project.name));
  const look = el("label", "project-look");
  look.append(
    el("span", "codebase-label", m.projects_look()),
    lookSelect(project.look ?? null, (chosen) => void setLook(project.name, chosen), m.projects_look_unset()),
  );
  settings.append(drawFramework(context, project), look, drawCodebase(context, project));
  if (hooks.openLive) settings.append(drawLiveApp(context, project));
  const history = el("div", "history-holder");

  const toggle = (label: string, name: Parameters<typeof glyph>[0], open: Set<string>, content: HTMLElement, show?: () => void): HTMLElement => {
    const apply = (): void => {
      const isOpen = open.has(project.name);
      content.classList.toggle("hidden", !isOpen);
      fold.setAttribute("aria-expanded", String(isOpen));
      card.classList.toggle("history-open", shown.history.has(project.name));
      if (isOpen) show?.();
    };
    const fold = button("history-toggle", "", () => {
      if (!open.delete(project.name)) open.add(project.name);
      apply();
    });
    fold.append(glyph(name), el("span", "history-toggle-label", label));
    apply();
    return fold;
  };
  const toggles = el("div", "project-folds");
  toggles.append(
    toggle(m.settings(), "settings", shown.settings, settings),
    toggle(m.tab_history(), "history", shown.history, history, () => versions.fill(history, project.name)),
  );
  return [toggles, settings, history];
}

/** Chooses the framework of a project, after a warning about components the new one lacks. */
export function frameworkSelect({ request, hooks, reload }: ProjectsContext, project: ProjectInfo): HTMLSelectElement {
  let current = project.framework ?? "mui";
  const select = el("select", "select select-xs project-framework");
  select.setAttribute("aria-label", m.projects_framework_of({ project: project.name }));
  select.title = m.projects_framework_title();
  for (const { id, label } of FRAMEWORKS) {
    const option = el("option", "", label);
    option.value = id;
    option.selected = id === current;
    select.append(option);
  }
  select.addEventListener("change", async () => {
    const framework = select.value as Framework;
    if (framework === current) return;
    if (hooks.confirmFrameworkChange && !(await hooks.confirmFrameworkChange(project, framework))) {
      select.value = current;
      return;
    }
    select.disabled = true;
    try {
      await setProjectFramework(project.name, framework, request);
      current = framework;
      hooks.toast(m.projects_framework_set({ project: project.name, framework: frameworkLabel(framework) }), "success");
      await reload();
    } catch (cause) {
      select.value = current;
      hooks.toast(m.projects_framework_failed({ error: errorMessage(cause) }), "error");
    } finally {
      select.disabled = false;
    }
  });
  return select;
}

function drawFramework(context: ProjectsContext, project: ProjectInfo): HTMLElement {
  const row = el("div", "project-settings");
  row.append(el("span", "codebase-label", m.settings_framework()), frameworkSelect(context, project));
  return row;
}

function drawCodebase(context: ProjectsContext, { name, codebase }: ProjectInfo): HTMLElement {
  const { request, hooks, reload } = context;
  const value = el("div", "project-codebase-value");
  if (codebase) {
    const path = el("code", "codebase-path", codebase.path);
    path.title = codebase.path;
    value.append(path);
    if (!codebase.exists) value.append(el("span", "codebase-missing", m.projects_codebase_missing()));
    const change = button("btn btn-link btn-xs", "", () => openCodebasePicker(context, name, codebase.path));
    showGlyph(change, "pencil", m.projects_change(), m.projects_codebase_change());
    const disconnect = button("btn btn-link btn-error btn-xs", "", async () => {
      try {
        await disconnectCodebase(name, request);
        hooks.toast(m.projects_codebase_disconnected({ project: name }));
        await reload();
      } catch (cause) {
        hooks.toast(m.projects_codebase_disconnect_failed({ error: errorMessage(cause) }), "error");
      }
    });
    showGlyph(disconnect, "unlink", m.track_disconnect(), m.projects_codebase_disconnect());
    const actions = el("span", "project-row-actions");
    actions.append(change, disconnect);
    value.append(actions);
  } else {
    value.append(
      el("span", "codebase-none", m.projects_codebase_none()),
      glyphButton("btn btn-link btn-xs", "link", m.projects_codebase_connect(), m.projects_codebase_connect(), () => openCodebasePicker(context, name, "")),
    );
  }
  const row = el("div", "project-codebase");
  row.append(el("span", "codebase-label", m.projects_codebase()), value);
  return row;
}

/** Opens the running web app, or asks where it runs. */
function drawLiveApp({ request, hooks, reload }: ProjectsContext, { name, liveUrl }: ProjectInfo): HTMLElement {
  const body = el("div", "project-live-value");
  const save = async (url: string): Promise<void> => {
    try {
      await setProjectLiveUrl(name, url, request);
      await reload();
    } catch (cause) {
      hooks.toast(errorMessage(cause), "error");
    }
  };
  const edit = (): void => {
    const input = el("input", "input input-xs code-filter");
    Object.assign(input, { type: "text", placeholder: "http://localhost:3000", value: liveUrl ?? "", spellcheck: false });
    input.setAttribute("aria-label", m.projects_live_address_of({ project: name }));
    const submit = el("button", "btn btn-outline btn-xs", m.cmd_save());
    submit.type = "submit";
    const form = el("form", "project-live-form");
    form.append(
      input,
      submit,
      glyphButton("btn btn-ghost btn-xs", "close", m.close(), m.close(), () => form.replaceWith(body)),
    );
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      void save(input.value);
    });
    body.replaceWith(form);
    input.focus();
  };
  if (liveUrl) {
    const address = el("code", "codebase-path project-live-url", liveUrl);
    address.title = liveUrl;
    const change = button("btn btn-link btn-xs", "", edit);
    showGlyph(change, "pencil", m.projects_live_change());
    body.append(
      glyphButton("btn btn-outline btn-xs", "play", m.projects_live_open(), m.projects_live_open(), () => hooks.openLive?.(liveUrl)),
      address,
      change,
    );
  } else {
    body.append(
      el("span", "codebase-none", m.projects_live_none()),
      glyphButton("btn btn-link btn-xs", "plus", m.projects_live_add(), m.projects_live_add(), edit),
    );
  }
  const row = el("div", "project-live");
  row.append(el("span", "codebase-label", m.projects_live()), body);
  return row;
}
