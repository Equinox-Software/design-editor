// The chart of the screens and how they lead to each other. It points out a screen with its ways.

import type { Editor } from "../../core/editing/state.ts";
import type { FlowReport } from "../../core/flow/flow-report.ts";
import { screenOfNode } from "../../core/flow/screens.ts";
import { drawBpmn } from "../../exchange/diagrams/bpmn.ts";
import type { ScreenMap } from "../../exchange/diagrams/screen-map.ts";
import { drawScreenMap } from "../../exchange/diagrams/screen-map-picture.ts";
import { m } from "../../paraglide/messages.js";
import { el } from "../../ui/dom.ts";
import type { FlowChart } from "./screens-bar.ts";

/** A wide map shrinks this far to fit, then it scrolls. */
const LEAST_SCALE = 0.9;
const WRAP =
  "flow-map overflow-auto border border-base-300 rounded-xl [background:radial-gradient(circle,var(--grid-dot)_1px,transparent_1.2px)_0_0_/_18px_18px_var(--bg)]";

/** Points out a screen of the map with everything it leads to and from; none for all alike. */
export function showWays(svg: Element, screen: string | null): void {
  const near = new Set<string>();
  const items = [...svg.querySelectorAll<SVGElement>("[data-from]")];
  for (const { dataset } of items) if (dataset.from === screen || dataset.to === screen) near.add(dataset.from!).add(dataset.to!);
  const mark = (item: SVGElement, isNear: boolean): void => {
    item.classList.toggle("near", screen !== null && isNear);
    item.classList.toggle("far", screen !== null && !isNear);
  };
  for (const item of items) {
    const isNear = item.dataset.from === screen || item.dataset.to === screen;
    mark(item, isNear);
    const arrow = item.getAttribute("marker-end");
    if (arrow) item.setAttribute("marker-end", arrow.replace(/(?:-near)?\)$/, isNear ? "-near)" : ")"));
  }
  svg.querySelectorAll<SVGElement>("[data-screen]").forEach((card) => {
    const isCurrent = card.dataset.screen === screen;
    mark(card, near.has(card.dataset.screen!) || isCurrent);
    card.classList.toggle("current", isCurrent);
  });
}

/** Points out the screen of the selected layer on the map. */
export function markOpenScreen(editor: Editor, container: HTMLElement): void {
  const svg = container.querySelector(".flow-map svg");
  if (!svg) return;
  const [selected] = editor.selection;
  const open = selected ? screenOfNode(editor.doc, selected) : null;
  const cards = [...svg.querySelectorAll<SVGElement>("[data-screen]")];
  const card = open === null ? undefined : cards.find((entry) => entry.querySelector("title")?.textContent === open);
  showWays(svg, card?.dataset.screen ?? null);
}

/** Makes a screen of the map a button that leads to it on the canvas. */
function makeClickable(card: SVGGElement, screen: string, frameId: string, jump: (id: string) => void): void {
  card.dataset.frame = frameId;
  card.setAttribute("tabindex", "0");
  card.setAttribute("role", "button");
  card.setAttribute("aria-label", m.screens_go_to({ screen }));
  const go = (): void => jump(frameId);
  card.addEventListener("click", go);
  card.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    go();
  });
}

/** `restore` points out what is pointed out while nobody points at a screen. */
export function flowMap(
  chart: FlowChart,
  report: FlowReport,
  map: ScreenMap,
  jump: (id: string) => void,
  restore: () => void,
): { wrap: HTMLElement; svg: SVGSVGElement } {
  const drawn = chart === "bpmn" ? drawBpmn(map) : drawScreenMap(map, { cards: "full", direction: "LR" });
  const wrap = el("div", WRAP);
  wrap.innerHTML = drawn.svg;
  const svg = wrap.querySelector("svg")!;
  svg.setAttribute("role", "group");
  svg.setAttribute("aria-label", chart === "bpmn" ? m.screens_bpmn_label() : m.screens_map_label());
  Object.assign(svg.style, { width: `clamp(${Math.round(drawn.w * LEAST_SCALE)}px, 100%, ${drawn.w}px)`, height: "auto" });
  for (const card of svg.querySelectorAll<SVGGElement>("[data-screen]")) {
    const { id, kind, frameId } = map.screens[Number(card.dataset.screen)];
    card.addEventListener("pointerenter", () => showWays(svg, card.dataset.screen!));
    card.addEventListener("pointerleave", restore);
    if (kind === "screen") makeClickable(card, id, frameId ?? report.screens.find((screen) => screen.id === id)!.frames[0], jump);
  }
  for (const text of svg.querySelectorAll<SVGTextElement>("text[data-node]")) text.addEventListener("click", () => jump(text.dataset.node!));
  return { wrap, svg };
}

/** Scrolls the map to the screen that is pointed out. */
export function scrollToOpenScreen(wrap: HTMLElement): void {
  const open = wrap.querySelector(".current");
  if (open) wrap.scrollLeft += open.getBoundingClientRect().left - wrap.getBoundingClientRect().left - wrap.clientWidth / 2;
}
