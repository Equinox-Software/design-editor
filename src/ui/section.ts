// Parts of the edit card that can be folded away.

import { readStored, writeStored } from "../platform/stored-value.ts";
import { el } from "./dom.ts";
import { glyph } from "./glyphs.ts";

const SECTIONS_KEY = "slate.inspector.sections";
const HEAD =
  "insp-section-head flex items-center gap-2 py-2.25 px-3 cursor-pointer list-none select-none [&::-webkit-details-marker]:hidden focus-visible:-outline-offset-3 [&_.glyph]:flex-none [&_.glyph]:size-3.25 [&_.glyph]:ml-auto [&_.glyph]:text-muted [&_.glyph]:opacity-60 [&_.glyph]:-rotate-90 [&_.glyph]:[transition:rotate_0.16s_var(--ease-out)] [.insp-section[open]>&]:[&_.glyph]:rotate-0 hover:[&_.glyph]:opacity-100";
const HINT = "min-w-0 text-muted text-xs truncate [.insp-section[open]>.insp-section-head_&]:hidden";

let openSections: Record<string, boolean> | null = null;

const sectionStates = (): Record<string, boolean> => (openSections ??= (readStored(SECTIONS_KEY) as Record<string, boolean> | null) ?? {});

function rememberSection(title: string, isOpen: boolean): void {
  openSections = { ...sectionStates(), [title]: isOpen };
  writeStored(SECTIONS_KEY, openSections);
}

/**
 * Adds a section that stays the way it was left, and returns the place for its content.
 * `hint` tells what is set in it while it is closed.
 */
export function section(container: HTMLElement, title: string, options: { open?: boolean; hint?: string } = {}): HTMLElement {
  const box = el("details", "insp-section [.insp-section+&]:border-t [.insp-section+&]:border-t-base-300");
  box.dataset.section = title;
  box.open = sectionStates()[title] ?? options.open ?? true;
  const head = el("summary", HEAD);
  head.append(el("span", "insp-section-title flex-none text-base-content text-sm font-semibold", title));
  if (options.hint) head.append(el("span", HINT, options.hint));
  head.append(glyph("chevron"));
  head.addEventListener("click", () => rememberSection(title, !box.open));
  const body = el("div", "flex flex-col gap-1.5 pt-0 pb-3 px-3");
  box.append(head, body);
  container.append(box);
  return body;
}
