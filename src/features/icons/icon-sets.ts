// The sets of icons to choose from, each with a few samples.

import type { IconRef } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import type { IconCatalog, IconifyCollection } from "../../core/icons/icons.ts";
import { MUI_SET } from "../../core/icons/mui-icons.ts";
import { m } from "../../paraglide/messages.js";
import { button, el } from "../../ui/dom.ts";
import { fillIconSvg, iconSvg } from "../../ui/icon-svg.ts";
import { chooseSet } from "./icon-browser-state.ts";

const SAMPLES = 5;
const CARD = "icon-set-card flex flex-col items-start gap-1 border border-base-300 rounded-lg bg-base-200 py-2.5 px-3 text-left hover:border-primary";

interface Sample {
  icon: IconRef;
  svg: SVGElement;
}

export interface SetGrid {
  key: string;
  element: HTMLElement;
  samples: Sample[];
}

function setCard(editor: Editor, { prefix, name }: IconifyCollection, samples: Sample[]): HTMLElement {
  const card = button(CARD, "", () => chooseSet(editor, prefix, ""), name);
  const row = el("span", "flex gap-1.5 mt-0.5 [&_svg]:size-4 [&_svg]:fill-current");
  row.append(...samples.map(({ svg }) => svg));
  card.append(el("span", "font-semibold text-base", prefix === MUI_SET ? m.icons_mui() : name), el("span", "text-muted text-xs font-mono", prefix), row);
  return card;
}

function createSetGrid(editor: Editor, key: string, collections: readonly IconifyCollection[], catalog: IconCatalog): SetGrid {
  const element = el("div", "grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-2");
  const isMui = ({ prefix }: IconifyCollection): boolean => prefix === MUI_SET;
  const all: Sample[] = [];
  for (const collection of [...collections].sort((a, b) => Number(isMui(b)) - Number(isMui(a)))) {
    const icons = (collection.samples ?? []).slice(0, SAMPLES).map((name): IconRef => ({ set: collection.prefix, name }));
    const samples = icons.map((icon) => ({ icon, svg: iconSvg(icon, catalog) }));
    all.push(...samples);
    element.append(setCard(editor, collection, samples));
  }
  return { key, element, samples: all };
}

/** Shows the sets below a note, if there is one; returns the grid to pass next time. */
export function syncSetGrid(editor: Editor, content: HTMLElement, shown: SetGrid | null, note: HTMLElement | null, catalog: IconCatalog): SetGrid {
  const collections = catalog.collections();
  const key = JSON.stringify([collections.map(({ prefix, name, total, samples }) => [prefix, name, total, samples]), note !== null]);
  let grid = shown;
  if (grid?.key === key && grid.element.parentElement === content) {
    for (const { icon, svg } of grid.samples) fillIconSvg(svg, icon, catalog);
  } else {
    grid = createSetGrid(editor, key, collections, catalog);
    content.replaceChildren(...(note ? [note] : []), grid.element);
  }
  void catalog.ensure(grid.samples.map(({ icon }) => icon));
  return grid;
}
