// The row of a layer in the panel.

import type { DesignNode } from "../../core/design/model.ts";
import { linksOf } from "../../core/flow/links.ts";
import { m } from "../../paraglide/messages.js";
import { el } from "../../ui/dom.ts";
import { type Glyph, glyph, glyphButton } from "../../ui/glyphs.ts";
import { layerShape } from "../../ui/layer-shape.ts";
import { isCollapsed, type TreeLayer } from "./layer-tree.ts";

const ROW =
  "layer-row select-none flex items-center gap-1.25 h-6.75 py-0 px-1.25 rounded-lg text-base whitespace-nowrap hover:bg-base-200 [&.selected]:bg-primary-soft [&.selected]:shadow-[inset_2px_0_0_var(--accent)] [-webkit-tap-highlight-color:transparent] touch-manipulation [-webkit-touch-callout:none] pointer-coarse:h-10 relative [&.dragged]:opacity-45 data-[drop=inside]:bg-primary-soft data-[drop=inside]:shadow-[inset_0_0_0_1.5px_var(--accent)] data-[drop=above]:before:absolute data-[drop=above]:before:left-[var(--drop-indent,5px)] data-[drop=above]:before:right-1 data-[drop=above]:before:-top-px data-[drop=above]:before:h-0.5 data-[drop=above]:before:rounded-[1px] data-[drop=above]:before:bg-primary data-[drop=below]:before:absolute data-[drop=below]:before:left-[var(--drop-indent,5px)] data-[drop=below]:before:right-1 data-[drop=below]:before:h-0.5 data-[drop=below]:before:rounded-[1px] data-[drop=below]:before:bg-primary data-[drop=below]:before:top-auto data-[drop=below]:before:-bottom-px control-motion";
const CARET =
  "layer-caret size-3 bg-transparent p-0 grid place-items-center text-muted flex-none [&_.glyph]:size-3 aria-[expanded=false]:[&_.glyph]:-rotate-90 [&.empty]:invisible";
const NAME = "layer-name flex-1 overflow-hidden text-ellipsis [.layer-row.locked-node_&]:italic [.layer-row.hidden-node_&]:opacity-45";
const LINK = "flex-initial min-w-0 font-mono text-xs text-primary bg-primary-soft rounded-sm py-0 px-1 truncate";
const SWITCH =
  "flex-none size-6 -ml-1.25 bg-transparent p-0.5 text-muted opacity-0 rounded-sm grid place-items-center [.layer-row:hover_&]:opacity-80 [&_.glyph]:size-3 [&_.glyph]:fill-none [&_.glyph]:stroke-current [&_.glyph]:stroke-[1.4] [&_.glyph]:[stroke-linecap:round] [&_.glyph]:[stroke-linejoin:round]";
const LOCK = `layer-lock ${SWITCH} [.layer-row.locked-node_&]:opacity-80 [.layer-row.locked-node_&]:text-primary`;
const EYE = `layer-eye ${SWITCH} [.layer-row.hidden-node_&]:opacity-80 pointer-coarse:opacity-80`;

/** The height of a row, which its classes set. */
export const rowHeight = (): number => (globalThis.matchMedia?.("(pointer: coarse)").matches ? 40 : 27);

function linkLabel(node: DesignNode): string {
  const [first, ...others] = linksOf(node);
  if (!first) return "";
  return `${first.screen}${first.state ? ` · ${first.state}` : ""}${others.length > 0 ? ` +${others.length}` : ""}`;
}

/** Everything the row shows; a row with another signature is drawn again. */
export function rowSignature({ node, depth }: TreeLayer): string {
  const { id, name, type, visible, locked, children, master, instance } = node;
  return [name, type, visible, locked, depth, children.length > 0, isCollapsed(id), linkLabel(node), master, instance].join("|");
}

function caret({ id, children }: DesignNode): HTMLElement {
  const button = el("button", CARET);
  button.type = "button";
  button.setAttribute("aria-label", isCollapsed(id) ? m.layers_expand() : m.layers_collapse());
  button.append(glyph("chevron"));
  button.classList.toggle("empty", children.length === 0);
  return button;
}

function componentBadge({ master, instance }: DesignNode): HTMLElement[] {
  if (!master && !instance) return [];
  const badge = el("span", "flex-none text-primary text-xs", master ? "◆" : "◇");
  badge.title = master ? m.layers_main_version({ name: master }) : m.layers_copy_of({ name: instance! });
  return [badge];
}

function linkBadge(node: DesignNode): HTMLElement[] {
  if (!node.link) return [];
  const target = linkLabel(node);
  const badge = el("span", LINK, `→ ${target}`);
  badge.title = m.layers_links_to({ target });
  return [badge];
}

/** A button without an action of its own; the panel listens for all of them. */
const switchButton = (className: string, name: Glyph, label: string): HTMLElement => glyphButton(className, name, label, label, () => {});

export function layerRow({ node, depth }: TreeLayer): HTMLElement {
  const { id, name, type, visible, locked, children } = node;
  const row = el("div", ROW);
  row.style.paddingLeft = `${5 + depth * 13}px`;
  row.dataset.id = id;
  row.id = `layer-${id}`;
  row.setAttribute("role", "treeitem");
  row.setAttribute("aria-level", String(depth + 1));
  row.setAttribute("aria-label", node.link ? `${name} → ${linkLabel(node)}` : name);
  row.setAttribute("aria-selected", "false");
  if (children.length > 0) row.setAttribute("aria-expanded", String(!isCollapsed(id)));
  row.classList.toggle("hidden-node", !visible);
  row.classList.toggle("locked-node", Boolean(locked));

  const icon = el("span", "size-3.25 flex-none grid place-items-center text-muted");
  icon.append(layerShape(type));
  row.append(
    caret(node),
    icon,
    el("span", NAME, name),
    ...componentBadge(node),
    ...linkBadge(node),
    switchButton(LOCK, locked ? "unlock" : "lock", locked ? m.layers_unlock() : m.layers_lock()),
    switchButton(EYE, visible ? "eye" : "eye-off", visible ? m.layers_hide() : m.layers_show()),
  );
  // The list is one stop of the Tab key; the arrow keys lead through it.
  for (const button of row.querySelectorAll("button")) button.tabIndex = -1;
  return row;
}

export function markRow(row: Element, isSelected: boolean): void {
  row.classList.toggle("selected", isSelected);
  row.setAttribute("aria-selected", String(isSelected));
}
