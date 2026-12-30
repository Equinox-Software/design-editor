// The designs of a project, each with a menu.

import type { ProjectFile, ProjectInfo } from "../../api/projects.ts";
import { m } from "../../paraglide/messages.js";
import { button, el } from "../../ui/dom.ts";
import type { Menu } from "../../ui/menu.ts";
import { formatSize, sinceTime } from "../../ui/readable.ts";
import type { ProjectsContext } from "./context.ts";
import { menuButton } from "./more-menu.ts";
import { designLabel, type ProjectActions } from "./project-actions.ts";
import { icon } from "./project-icons.ts";

export interface DesignListParts {
  actions: ProjectActions;
  menu: Menu;
  /** Projects whose whole list of designs is shown. */
  uncut: Set<string>;
}

/** Longer lists of designs are cut until somebody asks for the rest. */
const MOST_DESIGNS = 6;

const NOTHING =
  "project-empty p-2.5 border border-dashed border-[color:color-mix(in_srgb,var(--border)_88%,var(--text)_12%)] rounded-lg bg-base-100/55 text-muted text-xs leading-[1.4] text-center";
const LIST =
  "flex flex-col gap-px p-0.75 border border-base-300/75 rounded-lg bg-base-100 shadow-[inset_0_1px_2px_color-mix(in_srgb,var(--text)_3%,transparent)]";
const FILE =
  "project-file flex flex-1 items-center gap-1.75 min-w-0 py-1.25 px-1.75 rounded-lg bg-transparent text-base-content text-left hover:text-primary [&.active]:bg-primary-soft [&.active]:text-primary aria-busy:animate-loading control-motion";
const FILE_ICON =
  "project-file-icon fill-none stroke-current stroke-[1.35] [stroke-linecap:round] [stroke-linejoin:round] flex-none size-3.25 text-muted opacity-85 [.project-file:hover_&]:text-primary [.project-file:hover_&]:opacity-100 [.project-file.active_&]:text-primary [.project-file.active_&]:opacity-100";
const CHANGED = "[.project-file-row:hover_&]:hidden [.project-file-row:focus-within_&]:hidden flex-none text-muted text-xs tabular-nums";

function noDesigns(project: ProjectInfo, { newDesign }: ProjectActions): HTMLElement {
  const empty = el("div", NOTHING, m.projects_no_designs());
  empty.append(
    button("p-0 bg-transparent text-primary [font:inherit] underline underline-offset-2", m.projects_start_new(), () => void newDesign(project)),
    ".",
  );
  return empty;
}

/** The name of a design, with its folder in the background. */
function fileName(label: string): HTMLElement {
  const folderEnd = label.lastIndexOf("/") + 1;
  const name = el("span", "[.project-file.active_&]:font-semibold flex-1 min-w-0 text-sm truncate");
  if (folderEnd > 0) name.append(el("span", "text-muted", label.slice(0, folderEnd)));
  name.append(label.slice(folderEnd));
  return name;
}

function fileRow({ openFile }: ProjectsContext, project: ProjectInfo, file: ProjectFile, isActive: boolean, parts: DesignListParts): HTMLElement {
  const { actions, menu } = parts;
  const label = designLabel(file.path);
  const open = button(
    FILE,
    "",
    () => {
      open.setAttribute("aria-busy", "true");
      void openFile(project.name, file.path).finally(() => open.removeAttribute("aria-busy"));
    },
    `${project.path}/${file.path} · ${formatSize(file.size)}`,
  );
  open.classList.toggle("active", isActive);
  if (isActive) open.setAttribute("aria-current", "true");
  open.append(icon("file", FILE_ICON), fileName(label), el("span", CHANGED, sinceTime(file.modified)));
  const row = el("div", "project-file-row flex items-center rounded-lg hover:bg-base-200");
  row.append(
    open,
    menuButton(menu, m.projects_more_for({ name: label }), () => actions.designItems(project, file)),
  );
  return row;
}

export function designList(context: ProjectsContext, project: ProjectInfo, parts: DesignListParts): HTMLElement {
  if (project.files.length === 0) return noDesigns(project, parts.actions);
  const active = context.hooks.active();
  const isOpen = ({ path }: ProjectFile): boolean => active?.project === project.name && active.path === path;
  const isCut = project.files.length > MOST_DESIGNS + 1 && !parts.uncut.has(project.name);
  const shown = isCut ? project.files.filter((file, index) => index < MOST_DESIGNS || isOpen(file)) : project.files;
  const list = el("div", LIST);
  list.append(...shown.map((file) => fileRow(context, project, file, isOpen(file), parts)));
  if (!isCut) return list;
  const showAll = (): void => {
    parts.uncut.add(project.name);
    list.replaceWith(designList(context, project, parts));
  };
  const count = project.files.length;
  list.append(
    button(
      "py-1.25 px-1.75 rounded-lg bg-transparent text-muted text-sm text-left hover:bg-base-200 hover:text-base-content",
      m.projects_show_all({ count }),
      showAll,
    ),
  );
  return list;
}
