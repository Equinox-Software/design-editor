// The icons that were found. The grid stays while more of them are shown, and icons that load late are drawn in place.

import type { IconRef } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { iconLabel } from "../../core/icons/icon-ref.ts";
import type { IconCatalog } from "../../core/icons/icons.ts";
import { m } from "../../paraglide/messages.js";
import { button, el } from "../../ui/dom.ts";
import { fillIconSvg } from "../../ui/icon-svg.ts";
import { browsing, PAGE, showMore } from "./icon-browser-state.ts";

const CELL =
  "icon-cell aspect-square grid place-items-center border border-transparent rounded-lg bg-base-200 text-base-content p-2 hover:border-primary hover:text-primary [&.pending]:opacity-35 [&_svg]:size-full [&_svg]:fill-current";

interface Cell {
  icon: IconRef;
  element: HTMLButtonElement;
  svg: SVGElement;
}

export interface IconGrid {
  /** What was searched for. */
  key: string;
  element: HTMLElement;
  cells: Cell[];
  total: number;
  more: HTMLButtonElement;
}

function drawCell({ icon, element, svg }: Cell, catalog: IconCatalog): void {
  element.classList.toggle("pending", !fillIconSvg(svg, icon, catalog));
}

function iconCell(icon: IconRef, onPick: (icon: IconRef) => void): Cell {
  const element = button(CELL, "", () => onPick(icon), iconLabel(icon));
  element.setAttribute("aria-label", iconLabel(icon));
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("aria-hidden", "true");
  element.append(svg);
  return { icon, element, svg };
}

function createGrid(editor: Editor, content: HTMLElement, key: string, total: number): IconGrid {
  const element = el("div", "grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-1.5");
  const more = button("btn btn-outline btn-sm flex mt-3.5 mb-1 mx-auto", "", () => showMore(editor));
  content.replaceChildren(element);
  return { key, element, cells: [], total, more };
}

/** Shows as many of the icons as wanted; returns the grid to pass next time. */
export function syncIconGrid(
  editor: Editor,
  content: HTMLElement,
  shown: IconGrid | null,
  { key, found }: { key: string; found: IconRef[] },
  onPick: (icon: IconRef) => void,
  catalog: IconCatalog,
): IconGrid {
  const isSame = shown?.key === key && shown.total === found.length && shown.element.parentElement === content;
  const grid = isSame ? shown : createGrid(editor, content, key, found.length);

  const wanted = Math.min(browsing.limit, found.length);
  for (const { element } of grid.cells.splice(wanted)) element.remove();
  const added = found.slice(grid.cells.length, wanted).map((icon) => iconCell(icon, onPick));
  grid.cells.push(...added);
  grid.element.append(...added.map(({ element }) => element));
  for (const cell of grid.cells) drawCell(cell, catalog);
  void catalog.ensure(grid.cells.map(({ icon }) => icon));

  const hidden = found.length - wanted;
  grid.more.textContent = m.show_more({ count: Math.min(PAGE, hidden) });
  if (hidden === 0) grid.more.remove();
  else if (grid.more.parentElement !== content) content.append(grid.more);
  return grid;
}
