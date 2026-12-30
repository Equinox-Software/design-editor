// Compares two versions of a design: their screens, what changed in each, and
// parts of one that can be taken into the open design.

import { compareDesigns, type Comparison, type LayerChange, type ScreenChange } from "../../core/editing/compare.ts";
import { m } from "../../paraglide/messages.js";
import { SUMMARY } from "../../ui/classes.ts";
import { createDialog } from "../../ui/dialog.ts";
import { button, el } from "../../ui/dom.ts";
import { colorRows, layerRows, screenRows } from "./compare-lists.ts";
import { type ComparedVersions, createCompareStage } from "./compare-stage.ts";
import { DIFFERENT_KINDS, summaryOf } from "./comparison-words.ts";

export interface CompareRequest extends ComparedVersions {
  title: string;
  /** Takes the version of a screen into the open design. */
  take?: { label: string; run(change: ScreenChange): void };
  /** Takes one layer change of the picked screen into the open design. */
  takeLayer?: { label: string; run(screen: ScreenChange, change: LayerChange): void };
}

export interface CompareView {
  open(request: CompareRequest): void;
}

const DIALOG =
  "compare [&_.dialog-head_.seg]:ml-auto [&_.dialog-head_.seg_button]:py-1 [&_.dialog-head_.seg_button]:px-2.5 [&_.dialog-head_.seg_button]:whitespace-nowrap [&_.dialog-body]:grid [&_.dialog-body]:p-0 [&_.dialog-body]:border-t [&_.dialog-body]:border-t-base-300 [&_.dialog-body]:overflow-hidden [&_.dialog-body]:grid-cols-[210px_minmax(0,1fr)_260px] max-[1001px]:[&_.dialog-body]:grid-cols-1 max-[1001px]:[&_.dialog-body]:grid-rows-[auto_minmax(0,1fr)_minmax(0,30%)]";
const SCREENS =
  "compare-list overflow-auto p-2 border-r border-r-base-300 [&_summary]:pt-2 [&_summary]:pb-1 [&_summary]:px-2 [&_summary]:text-muted [&_summary]:text-sm [&_summary]:cursor-pointer max-[1001px]:flex max-[1001px]:gap-1 max-[1001px]:border-0 max-[1001px]:border-b max-[1001px]:border-b-base-300";
const CHANGES =
  "compare-changes overflow-auto p-2 border-l border-l-base-300 [&_h3]:my-1.5 [&_h3]:mx-2 [&_h3]:text-sm max-[1001px]:border-0 max-[1001px]:border-t max-[1001px]:border-t-base-300";

export function createCompareView(): CompareView {
  let request: CompareRequest | null = null;
  let comparison: Comparison = { screens: [], tokens: [] };
  let current: ScreenChange | null = null;
  let picked: LayerChange | null = null;

  const summary = el("span", SUMMARY);
  const stage = createCompareStage();
  const list = el("nav", SCREENS);
  list.setAttribute("aria-label", m.tab_screens());
  const changes = el("aside", CHANGES);
  changes.setAttribute("aria-label", m.changes());

  /** Runs what takes a part over, and compares again. */
  const takeOver = (run: (screen: ScreenChange) => void): void => {
    if (!current) return;
    const { name } = current;
    run(current);
    refresh(name);
  };
  const takeLayer = button("btn btn-outline btn-sm", "", () => {
    const change = picked;
    if (change) takeOver((screen) => request?.takeLayer?.run(screen, change));
  });
  const take = button("btn btn-outline btn-sm", "", () => takeOver((screen) => request?.take?.run(screen)));

  const dialog = createDialog({
    title: "",
    size: "full",
    className: DIALOG,
    onClose: () => {
      request = null;
      stage.clear();
    },
  });
  dialog.title.after(summary, ...stage.controls, takeLayer, take);
  dialog.body.append(list, stage.element, changes);

  const drawCurrent = (): void => {
    if (!request) return;
    takeLayer.classList.toggle("hidden", !request.takeLayer || !current || !picked);
    take.classList.toggle("hidden", !request.take || !current || current.kind === "same");
    stage.show(request, current, picked);
  };

  const show = (screen: ScreenChange | null): void => {
    current = screen;
    picked = null;
    list.replaceChildren(...screenRows(comparison, current, show));
    const pick = (change: LayerChange | null): void => {
      picked = change;
      drawCurrent();
    };
    changes.replaceChildren(...(current ? layerRows(current, pick) : []), ...colorRows(comparison));
    drawCurrent();
    stage.element.scrollTop = 0;
  };

  /** Compares again, and stays at the screen of a name while it is different. */
  const refresh = (name?: string): void => {
    if (!request) return;
    comparison = compareDesigns(request.before.doc, request.after.doc);
    summary.textContent = summaryOf(comparison);
    const different = DIFFERENT_KINDS.flatMap((kind) => comparison.screens.filter((screen) => screen.kind === kind));
    show(different.find((screen) => screen.name === name) ?? different[0] ?? null);
  };

  return {
    open(next) {
      request = next;
      dialog.title.textContent = next.title;
      take.textContent = next.take?.label ?? "";
      takeLayer.textContent = next.takeLayer?.label ?? "";
      if (!dialog.element.open) dialog.open();
      refresh();
    },
  };
}
