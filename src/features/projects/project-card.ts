// One project in the list: its designs, settings, code and versions.

import { disconnectCodebase, type ProjectFile, type ProjectInfo, setProjectFramework, setProjectLiveUrl } from "../../api/projects.ts";
import { type Framework, frameworkLabel, FRAMEWORKS } from "../../core/components/components.ts";
import type { Look } from "../../core/components/looks.ts";
import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import { CODEBASE_PATH } from "../../ui/classes.ts";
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
  const card = el(
    "section",
    "project-card relative flex flex-col gap-2.5 min-w-0 p-3 border border-base-300 rounded-xl bg-base-200 shadow-[0_1px_2px_color-mix(in_srgb,var(--text)_4%,transparent)] motion-safe:[transition:border-color_0.14s_ease,box-shadow_0.14s_ease] hover:border-line-strong hover:shadow-[0_4px_16px_color-mix(in_srgb,var(--text)_7%,transparent)] [&.active]:border-[color:color-mix(in_srgb,var(--accent)_34%,var(--border))] [&.history-open]:col-span-full",
  );
  card.setAttribute("aria-label", project.name);
  const isActive = context.hooks.active()?.project === project.name;
  card.classList.toggle("active", isActive);
  acceptFiles(card, (files) => void parts.actions.addFiles(project, files));
  card.append(drawHead(project, isActive, parts), drawFiles(context, project, parts));
  if (project.codebase?.exists && parts.screens) {
    const holder = el("div", "project-code flex flex-col gap-1.5 min-w-0 py-1.5 px-0");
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
  const open = glyphButton(
    "btn btn-ghost btn-xs project-more [.project-file-row_&]:hidden [.project-file-row:hover_&]:inline-flex [.project-file-row:focus-within_&]:inline-flex pointer-coarse:[.project-file-row_&]:inline-flex",
    "more",
    label,
    label,
    () => {
      const { left, bottom } = open.getBoundingClientRect();
      menu.open(items(), left, bottom + 4);
    },
  );
  menuItems.set(open, items);
  open.setAttribute("aria-haspopup", "menu");
  return open;
}

function drawHead(project: ProjectInfo, isActive: boolean, { actions, menu }: CardParts): HTMLElement {
  const avatar = el(
    "span",
    "project-avatar flex-none grid place-items-center size-7.5 border border-[color:color-mix(in_srgb,var(--accent)_26%,var(--border))] rounded-lg [background:linear-gradient(145deg,color-mix(in_srgb,var(--brand-sun)_15%,var(--surface)),color-mix(in_srgb,var(--accent-soft)_62%,var(--surface)))] text-primary font-display text-lg font-bold leading-none shadow-[inset_0_1px_0_color-mix(in_srgb,var(--surface)_55%,transparent)]",
    initialOf(project.name),
  );
  avatar.setAttribute("aria-hidden", "true");
  const changed = whenChanged(lastChange(project));
  const name = el("span", "project-name font-display text-lg font-bold leading-[1.15] tracking-[-0.015em] truncate", project.name);
  name.title = project.path;
  const heading = el("div", "flex-1 min-w-0 flex flex-col gap-0.5");
  heading.append(name);
  if (changed) heading.append(el("span", "project-meta text-muted text-xs tracking-[0.01em] tabular-nums truncate", changed));
  const head = el("header", "project-head flex items-center gap-2.5 min-w-0");
  head.append(avatar, heading);
  if (isActive)
    head.append(
      el(
        "span",
        "project-open-chip flex-none py-0.5 px-1.75 rounded-xl bg-primary-soft text-primary text-xs font-bold tracking-[0.08em] uppercase",
        m.projects_is_open(),
      ),
    );
  head.append(
    glyphButton("btn btn-ghost btn-xs", "plus", m.projects_new_design_in({ project: project.name }), m.cmd_new_design(), () => void actions.newDesign(project)),
    menuButton(menu, m.projects_more_for({ name: project.name }), () => actions.projectItems(project)),
  );
  return head;
}

function drawFiles(context: ProjectsContext, project: ProjectInfo, parts: CardParts): HTMLElement {
  if (project.files.length === 0) {
    const empty = el(
      "div",
      "project-empty p-2.5 border border-dashed border-[color:color-mix(in_srgb,var(--border)_88%,var(--text)_12%)] rounded-lg bg-base-100/55 text-muted text-xs leading-[1.4] text-center",
      m.projects_no_designs(),
    );
    empty.append(
      button(
        "p-0 bg-transparent text-primary [font:inherit] underline underline-offset-2",
        m.projects_start_new(),
        () => void parts.actions.newDesign(project),
      ),
      ".",
    );
    return empty;
  }
  const files = el(
    "div",
    "flex flex-col gap-px p-0.75 border border-base-300/75 rounded-lg bg-base-100 shadow-[inset_0_1px_2px_color-mix(in_srgb,var(--text)_3%,transparent)]",
  );
  const active = context.hooks.active();
  const isCut = project.files.length > MOST_DESIGNS + 1 && !parts.shown.designs.has(project.name);
  const isOpen = (file: ProjectFile): boolean => active?.project === project.name && active.path === file.path;
  const shown = isCut ? project.files.filter((file, index) => index < MOST_DESIGNS || isOpen(file)) : project.files;
  files.append(...shown.map((file) => drawFile(context, project, file, isOpen(file), parts)));
  if (isCut) {
    const more = button(
      "py-1.25 px-1.75 rounded-lg bg-transparent text-muted text-sm text-left hover:bg-base-200 hover:text-base-content",
      m.projects_show_all({ count: project.files.length }),
      () => {
        parts.shown.designs.add(project.name);
        files.replaceWith(drawFiles(context, project, parts));
      },
    );
    files.append(more);
  }
  return files;
}

function drawFile({ openFile }: ProjectsContext, project: ProjectInfo, file: ProjectFile, isActive: boolean, { actions, menu }: CardParts): HTMLElement {
  const open = button(
    "project-file flex flex-1 items-center gap-1.75 min-w-0 py-1.25 px-1.75 rounded-lg bg-transparent text-base-content text-left hover:text-primary [&.active]:bg-primary-soft [&.active]:text-primary aria-busy:animate-loading control-motion",
    "",
    () => {
      open.setAttribute("aria-busy", "true");
      void openFile(project.name, file.path).finally(() => open.removeAttribute("aria-busy"));
    },
  );
  open.classList.toggle("active", isActive);
  if (isActive) open.setAttribute("aria-current", "true");
  const label = designLabel(file.path);
  const folderEnd = label.lastIndexOf("/") + 1;
  const name = el("span", "[.project-file.active_&]:font-semibold flex-1 min-w-0 text-sm truncate");
  if (folderEnd > 0) name.append(el("span", "text-muted", label.slice(0, folderEnd)));
  name.append(label.slice(folderEnd));
  open.append(
    icon(
      "file",
      "project-file-icon fill-none stroke-current stroke-[1.35] [stroke-linecap:round] [stroke-linejoin:round] flex-none size-3.25 text-muted opacity-85 [.project-file:hover_&]:text-primary [.project-file:hover_&]:opacity-100 [.project-file.active_&]:text-primary [.project-file.active_&]:opacity-100",
    ),
    name,
    el(
      "span",
      "[.project-file-row:hover_&]:hidden [.project-file-row:focus-within_&]:hidden flex-none text-muted text-xs tabular-nums",
      whenChanged(file.modified),
    ),
  );
  open.title = `${project.path}/${file.path} · ${formatSize(file.size)}`;
  const row = el("div", "project-file-row flex items-center rounded-lg hover:bg-base-200");
  row.append(
    open,
    menuButton(menu, m.projects_more_for({ name: label }), () => actions.designItems(project, file)),
  );
  return row;
}

/** The settings and the versions, which are out of the way until somebody wants them. */
function drawFolds(context: ProjectsContext, card: HTMLElement, project: ProjectInfo, { shown, versions, setLook }: CardParts): HTMLElement[] {
  const { hooks } = context;
  const settings = el("div", "project-details flex flex-col min-w-0");
  if (hooks.gitRow) settings.append(hooks.gitRow(project.name));
  const look = el("label", "flex items-center gap-2 py-1.5 px-0 text-muted");
  look.append(
    el("span", "codebase-label flex-none min-w-17 text-muted text-sm", m.projects_look()),
    lookSelect(project.look ?? null, (chosen) => void setLook(project.name, chosen), m.projects_look_unset()),
  );
  settings.append(drawFramework(context, project), look, drawCodebase(context, project));
  if (hooks.openLive) settings.append(drawLiveApp(context, project));
  const history = el(
    "div",
    "history-holder min-w-0 p-1.5 border border-base-300/72 rounded-lg bg-base-100 [&_.history-row]:flex [&_.history-row]:flex-col [&_.history-row]:items-stretch [&_.history-row]:justify-start [&_.history-row]:gap-1.25 [&_.history-row]:w-full [&_.history-row]:min-w-0 [&_.history-row]:py-0.75 [&_.history-row]:px-0.5 [&_.history-row]:border-0 [&_.history-row]:rounded-lg [&_.history-row]:bg-transparent [&_.history-row]:text-base-content [&_.history-row]:text-left [&_.history-row]:cursor-default [&_.history-row]:hover:bg-transparent",
  );

  const toggle = (label: string, name: Parameters<typeof glyph>[0], open: Set<string>, content: HTMLElement, show?: () => void): HTMLElement => {
    const apply = (): void => {
      const isOpen = open.has(project.name);
      content.classList.toggle("hidden", !isOpen);
      fold.setAttribute("aria-expanded", String(isOpen));
      card.classList.toggle("history-open", shown.history.has(project.name));
      if (isOpen) show?.();
    };
    const fold = button(
      "history-toggle inline-flex items-center gap-1.5 py-1 px-1.75 rounded-lg bg-transparent text-muted text-sm font-medium text-left hover:bg-base-100 hover:text-primary aria-expanded:bg-primary-soft aria-expanded:text-primary [&_.glyph]:flex-none [&_.glyph]:size-3.5 control-motion press",
      "",
      () => {
        if (!open.delete(project.name)) open.add(project.name);
        apply();
      },
    );
    fold.append(glyph(name), el("span", "", label));
    apply();
    return fold;
  };
  const toggles = el("div", "flex gap-1");
  toggles.append(
    toggle(m.settings(), "settings", shown.settings, settings),
    toggle(m.tab_history(), "history", shown.history, history, () => versions.fill(history, project.name)),
  );
  return [toggles, settings, history];
}

/** Chooses the framework of a project, after a warning about components the new one lacks. */
export function frameworkSelect({ request, hooks, reload }: ProjectsContext, project: ProjectInfo): HTMLSelectElement {
  let current = project.framework ?? "mui";
  const select = el("select", "select select-xs project-framework w-full");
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
  const row = el("div", "project-settings grid grid-cols-[68px_minmax(0,1fr)] items-center gap-2 min-w-0 m-0 py-1.5 px-0 text-xs text-muted");
  row.append(el("span", "codebase-label flex-none min-w-17 text-muted text-sm", m.settings_framework()), frameworkSelect(context, project));
  return row;
}

function drawCodebase(context: ProjectsContext, { name, codebase }: ProjectInfo): HTMLElement {
  const { request, hooks, reload } = context;
  const value = el("div", "flex items-center gap-y-1 gap-x-1.5 min-w-0");
  if (codebase) {
    const path = el("code", CODEBASE_PATH, codebase.path);
    path.title = codebase.path;
    value.append(path);
    if (!codebase.exists) value.append(el("span", "flex-none text-warning text-xs font-semibold uppercase tracking-[0.04em]", m.projects_codebase_missing()));
    const change = button("btn btn-link btn-xs", "", () => openCodebasePicker(context, name, codebase.path));
    showGlyph(change, "pencil", m.projects_change(), m.projects_codebase_change());
    const disconnect = button("btn btn-link btn-error btn-xs [.git-setup_.dialog-foot_&]:mr-auto", "", async () => {
      try {
        await disconnectCodebase(name, request);
        hooks.toast(m.projects_codebase_disconnected({ project: name }));
        await reload();
      } catch (cause) {
        hooks.toast(m.projects_codebase_disconnect_failed({ error: errorMessage(cause) }), "error");
      }
    });
    showGlyph(disconnect, "unlink", m.track_disconnect(), m.projects_codebase_disconnect());
    const actions = el("span", "project-row-actions inline-flex items-center flex-none gap-px");
    actions.append(change, disconnect);
    value.append(actions);
  } else {
    value.append(
      el("span", "text-muted text-sm", m.projects_codebase_none()),
      glyphButton("btn btn-link btn-xs", "link", m.projects_codebase_connect(), m.projects_codebase_connect(), () => openCodebasePicker(context, name, "")),
    );
  }
  const row = el("div", "project-codebase grid grid-cols-[68px_minmax(0,1fr)] items-center gap-2 min-w-0 m-0 py-1.5 px-0 text-xs text-muted");
  row.append(el("span", "codebase-label flex-none min-w-17 text-muted text-sm", m.projects_codebase()), value);
  return row;
}

/** Opens the running web app, or asks where it runs. */
function drawLiveApp({ request, hooks, reload }: ProjectsContext, { name, liveUrl }: ProjectInfo): HTMLElement {
  const body = el("div", "project-live-value flex items-center flex-wrap gap-y-1 gap-x-1.5 min-w-0");
  const save = async (url: string): Promise<void> => {
    try {
      await setProjectLiveUrl(name, url, request);
      await reload();
    } catch (cause) {
      hooks.toast(errorMessage(cause), "error");
    }
  };
  const edit = (): void => {
    const input = el("input", "input input-xs code-filter [.project-live-form_&]:flex-1 [.project-live-form_&]:min-w-0");
    Object.assign(input, { type: "text", placeholder: "http://localhost:3000", value: liveUrl ?? "", spellcheck: false });
    input.setAttribute("aria-label", m.projects_live_address_of({ project: name }));
    const submit = el("button", "btn btn-outline btn-xs", m.cmd_save());
    submit.type = "submit";
    const form = el("form", "project-live-form flex items-center gap-1 min-w-0");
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
    const address = el(
      "code",
      "codebase-path project-live-url flex-[1_1_0] min-w-0 py-0.5 px-1.5 rounded-sm bg-base-100/70 font-mono text-xs text-base-content truncate [.project-live-value_&]:flex-[1_1_100%] [.project-live-value_&]:order-3 [.project-git_&]:text-base-content [.project-git_&]:no-underline [.project-git_&]:hover:underline",
      liveUrl,
    );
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
      el("span", "text-muted text-sm", m.projects_live_none()),
      glyphButton("btn btn-link btn-xs", "plus", m.projects_live_add(), m.projects_live_add(), edit),
    );
  }
  const row = el("div", "project-live grid grid-cols-[68px_minmax(0,1fr)] items-center gap-2 min-w-0 m-0 py-1.5 px-0 text-xs text-muted");
  row.append(el("span", "codebase-label flex-none min-w-17 text-muted text-sm", m.projects_live()), body);
  return row;
}
