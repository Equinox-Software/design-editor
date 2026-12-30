// One project in the list: its designs, settings, code and versions.

import type { ProjectInfo } from "../../api/projects.ts";
import { m } from "../../paraglide/messages.js";
import { button, el } from "../../ui/dom.ts";
import { type Glyph, glyph, glyphButton } from "../../ui/glyphs.ts";
import { sinceTime } from "../../ui/readable.ts";
import type { CodeScreenList } from "./code-screens.ts";
import type { ProjectsContext } from "./context.ts";
import { acceptFiles } from "./design-files.ts";
import { menuButton } from "./more-menu.ts";
import { designList, type DesignListParts } from "./project-designs.ts";
import { lastChange } from "./project-order.ts";
import { projectSettings, type SetLook } from "./project-settings.ts";
import type { VersionList } from "./version-list.ts";

export interface CardParts extends DesignListParts {
  versions: VersionList;
  /** Projects whose settings or versions are shown. */
  unfolded: Record<"settings" | "history", Set<string>>;
  screens: CodeScreenList | null;
  setLook: SetLook;
}

const CARD =
  "project-card relative flex flex-col gap-2.5 min-w-0 p-3 border border-base-300 rounded-xl bg-base-200 shadow-[0_1px_2px_color-mix(in_srgb,var(--text)_4%,transparent)] motion-safe:[transition:border-color_0.14s_ease,box-shadow_0.14s_ease] hover:border-line-strong hover:shadow-[0_4px_16px_color-mix(in_srgb,var(--text)_7%,transparent)] [&.active]:border-[color:color-mix(in_srgb,var(--accent)_34%,var(--border))] [&.history-open]:col-span-full";
const AVATAR =
  "project-avatar flex-none grid place-items-center size-7.5 border border-[color:color-mix(in_srgb,var(--accent)_26%,var(--border))] rounded-lg [background:linear-gradient(145deg,color-mix(in_srgb,var(--brand-sun)_15%,var(--surface)),color-mix(in_srgb,var(--accent-soft)_62%,var(--surface)))] text-primary font-display text-lg font-bold leading-none shadow-[inset_0_1px_0_color-mix(in_srgb,var(--surface)_55%,transparent)]";
const OPEN_CHIP = "project-open-chip flex-none py-0.5 px-1.75 rounded-xl bg-primary-soft text-primary text-xs font-bold tracking-[0.08em] uppercase";
const HISTORY =
  "history-holder min-w-0 p-1.5 border border-base-300/72 rounded-lg bg-base-100 [&_.history-row]:flex [&_.history-row]:flex-col [&_.history-row]:items-stretch [&_.history-row]:justify-start [&_.history-row]:gap-1.25 [&_.history-row]:w-full [&_.history-row]:min-w-0 [&_.history-row]:py-0.75 [&_.history-row]:px-0.5 [&_.history-row]:border-0 [&_.history-row]:rounded-lg [&_.history-row]:bg-transparent [&_.history-row]:text-base-content [&_.history-row]:text-left [&_.history-row]:cursor-default [&_.history-row]:hover:bg-transparent";
const FOLD =
  "history-toggle inline-flex items-center gap-1.5 py-1 px-1.75 rounded-lg bg-transparent text-muted text-sm font-medium text-left hover:bg-base-100 hover:text-primary aria-expanded:bg-primary-soft aria-expanded:text-primary [&_.glyph]:flex-none [&_.glyph]:size-3.5 control-motion press";

const initialOf = (name: string): string => (name.match(/[A-Za-z0-9]/)?.[0] ?? name.trim().charAt(0) ?? "#").toUpperCase();

function cardHead(project: ProjectInfo, isActive: boolean, { actions, menu }: CardParts): HTMLElement {
  const avatar = el("span", AVATAR, initialOf(project.name));
  avatar.setAttribute("aria-hidden", "true");
  const name = el("span", "project-name font-display text-lg font-bold leading-[1.15] tracking-[-0.015em] truncate", project.name);
  name.title = project.path;
  const heading = el("div", "flex-1 min-w-0 flex flex-col gap-0.5");
  heading.append(name);
  const changed = sinceTime(lastChange(project));
  if (changed) heading.append(el("span", "project-meta text-muted text-xs tracking-[0.01em] tabular-nums truncate", changed));
  const head = el("header", "project-head flex items-center gap-2.5 min-w-0");
  head.append(avatar, heading);
  if (isActive) head.append(el("span", OPEN_CHIP, m.projects_is_open()));
  head.append(
    glyphButton("btn btn-ghost btn-xs", "plus", m.projects_new_design_in({ project: project.name }), m.cmd_new_design(), () => void actions.newDesign(project)),
    menuButton(menu, m.projects_more_for({ name: project.name }), () => actions.projectItems(project)),
  );
  return head;
}

/** A button that shows and hides a part of the card, which stays that way when the card is drawn again. */
function foldButton(name: Glyph, label: string, project: string, unfolded: Set<string>, onChange: (isOpen: boolean) => void): HTMLElement {
  const apply = (): void => {
    fold.setAttribute("aria-expanded", String(unfolded.has(project)));
    onChange(unfolded.has(project));
  };
  const fold = button(FOLD, "", () => {
    if (!unfolded.delete(project)) unfolded.add(project);
    apply();
  });
  fold.append(glyph(name), el("span", "", label));
  apply();
  return fold;
}

/** The settings and the versions, which are out of the way until somebody wants them. */
function cardFolds(context: ProjectsContext, card: HTMLElement, project: ProjectInfo, { unfolded, versions, setLook }: CardParts): HTMLElement[] {
  const settings = projectSettings(context, project, setLook);
  const history = el("div", HISTORY);
  const buttons = el("div", "flex gap-1");
  buttons.append(
    foldButton("settings", m.settings(), project.name, unfolded.settings, (isOpen) => settings.classList.toggle("hidden", !isOpen)),
    foldButton("history", m.tab_history(), project.name, unfolded.history, (isOpen) => {
      history.classList.toggle("hidden", !isOpen);
      card.classList.toggle("history-open", isOpen);
      if (isOpen) versions.fill(history, project.name);
    }),
  );
  return [buttons, settings, history];
}

export function drawProjectCard(context: ProjectsContext, project: ProjectInfo, parts: CardParts): HTMLElement {
  const card = el("section", CARD);
  card.setAttribute("aria-label", project.name);
  const isActive = context.hooks.active()?.project === project.name;
  card.classList.toggle("active", isActive);
  acceptFiles(card, (files) => void parts.actions.addFiles(project, files));
  card.append(cardHead(project, isActive, parts), designList(context, project, parts));
  if (project.codebase?.exists && parts.screens) {
    const holder = el("div", "project-code flex flex-col gap-1.5 min-w-0 py-1.5 px-0");
    parts.screens.fill(holder, project);
    card.append(holder);
  }
  card.append(...cardFolds(context, card, project, parts));
  return card;
}
