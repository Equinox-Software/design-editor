// What the Projects tab says around the list: which folder it shows, that it is empty, or that there is no server.

import type { ProjectsPayload } from "../../api/projects.ts";
import { m } from "../../paraglide/messages.js";
import { brandMarkSrc } from "../../ui/brand.ts";
import { el } from "../../ui/dom.ts";
import { icon } from "./project-icons.ts";

export function workspaceSummary({ root }: ProjectsPayload): HTMLElement {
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

export function noProjects(): HTMLElement {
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
export function offlineNote(): HTMLElement {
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
