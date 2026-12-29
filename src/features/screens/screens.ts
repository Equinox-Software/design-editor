// The screens of the app, and how they lead to each other.

import { showsShortcuts } from "../../ui/shortcut-label.ts";
import { addScreen, addScreenState, flowOf, flowSummary, flowToJson, flowToMermaid, screenOfNode } from "../../core/flow.ts";
import type { Editor } from "../../core/state.ts";
import { bpmnXml, drawBpmn } from "../../exchange/bpmn.ts";
import { drawScreenMap, screenMapOf } from "../../exchange/screen-map.ts";
import { safeLocalStorage } from "../../platform/design-storage.ts";
import { levelIcon } from "../../ui/alert.ts";
import { el } from "../../ui/dom.ts";
import { emptyState } from "../../ui/empty.ts";
import { glyphButton, showGlyph, type Glyph } from "../../ui/glyphs.ts";
import { stale, staleContent } from "../../ui/stale.ts";

function connectionRow(arrow: string, target: string, detail: string, onJump: () => void): HTMLButtonElement {
  const row = el("button", "screen-link");
  row.type = "button";
  const dir = el("span", "screen-link-dir");
  dir.textContent = arrow;
  const label = el("span", "screen-link-target");
  label.textContent = target;
  const sub = el("span", "screen-link-detail");
  sub.textContent = detail;
  row.append(dir, label, sub);
  row.addEventListener("click", onJump);
  return row;
}

/** One row for all layers that lead the same way; it goes to the first of them. */
function connectionRows(arrow: string, ways: Array<{ target: string; detail: string; nodeId: string }>, onJump: (id: string) => void): HTMLElement[] {
  const alike = new Map<string, typeof ways>();
  for (const way of ways) {
    const key = JSON.stringify([way.target, way.detail]);
    alike.set(key, [...(alike.get(key) ?? []), way]);
  }
  return [...alike.values()].map(([way, ...others]) =>
    connectionRow(arrow, way.target, others.length > 0 ? `${way.detail} ×${others.length + 1}` : way.detail, () => onJump(way.nodeId)),
  );
}

/** A name field with a submit button; `onAdd` returns an error to show, or null. */
function addForm(className: string, placeholder: string, buttonLabel: string, onAdd: (name: string) => string | null): HTMLFormElement {
  const form = el("form", `add-form ${className}`) as HTMLFormElement;
  const input = el("input", "input input-sm");
  input.placeholder = placeholder;
  input.setAttribute("aria-label", placeholder);
  input.addEventListener("input", () => input.setCustomValidity(""));
  const button = el("button", "btn btn-outline btn-sm");
  button.type = "submit";
  showGlyph(button, "plus", buttonLabel);
  form.append(input, button);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const error = onAdd(input.value.trim());
    if (!error) return;
    input.setCustomValidity(error);
    input.reportValidity();
  });
  return form;
}

/** A wide map shrinks this far to fit, then it scrolls. */
const LEAST_MAP_SCALE = 0.9;

type FlowChart = "map" | "bpmn";
const CHART_KEY = "slate.flow-chart";
const CHARTS: ReadonlyArray<{ id: FlowChart; label: string; title: string }> = [
  { id: "map", label: "Map", title: "Screens and what leads where" },
  { id: "bpmn", label: "BPMN 2.0", title: "The screens as a business process" },
];
const flowChart = (): FlowChart => (safeLocalStorage()?.getItem(CHART_KEY) === "bpmn" ? "bpmn" : "map");

/** Switches between the charts of the screens. */
function chartSwitch(onChange: () => void): HTMLElement {
  const group = el("div", "seg flow-chart-switch");
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", "Chart");
  for (const { id, label, title } of CHARTS) {
    const isActive = flowChart() === id;
    const button = el("button", isActive ? "active" : "");
    Object.assign(button, { type: "button", textContent: label, title });
    button.dataset.chart = id;
    button.setAttribute("aria-pressed", String(isActive));
    button.addEventListener("click", () => {
      safeLocalStorage()?.setItem(CHART_KEY, id);
      onChange();
    });
    group.append(button);
  }
  return group;
}

/** Points out a screen of the map with everything it leads to and from; none for all alike. */
function showWays(svg: Element, screen: string | null): void {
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
function markOpenScreen(editor: Editor, container: HTMLElement): void {
  const svg = container.querySelector(".flow-map svg");
  if (!svg) return;
  const [selected] = editor.selection;
  const open = selected ? screenOfNode(editor.doc, selected) : null;
  const cards = [...svg.querySelectorAll<SVGElement>("[data-screen]")];
  const card = open === null ? undefined : cards.find((entry) => entry.querySelector("title")?.textContent === open);
  showWays(svg, card?.dataset.screen ?? null);
}

/** The app's screens: their map, the states of each, connections and issues. */
export function renderScreens(
  editor: Editor,
  container: HTMLElement,
  summary: HTMLElement,
  onJump: (id: string) => void,
  onCopy: (text: string, label: string) => void,
  onExportImage: (frames: Array<{ frameId: string; title?: string }>, name: string) => void,
  onDownload: (name: string, text: string) => void,
  /** Where the buttons go; above the map when left out. */
  bar?: HTMLElement,
): void {
  const chart = flowChart();
  if (!stale(container, `${editor.docRevision} ${chart}`, editor)) return markOpenScreen(editor, container);
  const report = flowOf(editor);
  const map = screenMapOf(report, editor.doc);
  const counts = flowSummary(report);
  summary.textContent = `${counts.screens} screens · ${counts.states} states · ${counts.edges} links · ${counts.issues} issues`;
  if (!staleContent(container, JSON.stringify([chart, report, map]), editor)) return markOpenScreen(editor, container);
  container.replaceChildren();

  const actions = bar ?? container.appendChild(el("div", "screens-actions"));
  actions.replaceChildren();
  actions.appendChild(
    addForm("add-screen", "New screen name", "Add screen", (name) => {
      if (report.screens.some((screen) => screen.id === name)) return `There is already a screen "${name}"`;
      let created = "";
      editor.update((doc) => {
        created = addScreen(doc, name)?.id ?? "";
      });
      editor.select([created]);
      // The panel was rebuilt; keep typing in its new field.
      (bar ?? container).querySelector<HTMLInputElement>(".add-screen input")?.focus();
      return null;
    }),
  );

  if (report.screens.length === 0) {
    container.appendChild(emptyState("screen", "No screens yet", "Every root frame is a screen. Add one here or draw a frame on the canvas."));
    return;
  }

  const action = (icon: Glyph, label: string, run: () => void): HTMLButtonElement => glyphButton("btn btn-outline btn-sm", icon, label, label, run);
  const exports =
    chart === "bpmn"
      ? [action("download", "Download .bpmn", () => onDownload(`${editor.doc.name || "design"}.bpmn`, bpmnXml(map, editor.doc.name)))]
      : [
          action("copy", "Copy Mermaid", () => onCopy(flowToMermaid(report), "Mermaid")),
          action("code", "Copy JSON", () => onCopy(`${JSON.stringify(flowToJson(report), null, 2)}\n`, "flow JSON")),
        ];
  const redraw = (): void => {
    renderScreens(editor, container, summary, onJump, onCopy, onExportImage, onDownload, bar);
    (bar ?? container).querySelector<HTMLElement>(".flow-chart-switch .active")?.focus();
  };
  actions.append(chartSwitch(redraw), ...exports);

  const drawn = chart === "bpmn" ? drawBpmn(map) : drawScreenMap(map, { cards: "full", direction: "LR" });
  const mapWrap = el("div", "flow-map");
  mapWrap.innerHTML = drawn.svg;
  const svg = mapWrap.querySelector("svg")!;
  svg.setAttribute("role", "group");
  svg.setAttribute("aria-label", chart === "bpmn" ? "The screens as a BPMN process" : "Map of the screens");
  Object.assign(svg.style, { width: `clamp(${Math.round(drawn.w * LEAST_MAP_SCALE)}px, 100%, ${drawn.w}px)`, height: "auto" });
  svg.querySelectorAll<SVGGElement>("[data-screen]").forEach((group) => {
    const { id, kind, frameId } = map.screens[Number(group.dataset.screen)];
    group.addEventListener("pointerenter", () => showWays(svg, group.dataset.screen!));
    group.addEventListener("pointerleave", () => markOpenScreen(editor, container));
    if (kind !== "screen") return;
    group.setAttribute("tabindex", "0");
    group.setAttribute("role", "button");
    group.setAttribute("aria-label", `Go to ${id}`);
    const jump = (): void => onJump(frameId ?? report.screens.find((screen) => screen.id === id)!.frames[0]);
    group.addEventListener("click", jump);
    group.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      jump();
    });
  });
  svg.querySelectorAll<SVGTextElement>("text[data-node]").forEach((text) => text.addEventListener("click", () => onJump(text.dataset.node!)));
  container.appendChild(mapWrap);

  const hint = el("div", "flow-hint");
  hint.textContent = showsShortcuts()
    ? "Select a layer and press L to link it to a screen; double-click a linked layer to follow it."
    : "Select a layer and pick the screen it leads to under Link in the edit panel.";
  container.appendChild(hint);

  // One card per screen: states, connections out and in.
  const cards = el("div", "screen-cards");
  for (const screen of report.screens) {
    const card = el("div", "screen-card");
    card.addEventListener("pointerenter", () => showWays(svg, String(map.screens.findIndex(({ id }) => id === screen.id))));
    card.addEventListener("pointerleave", () => markOpenScreen(editor, container));
    const head = el("div", "screen-card-head");
    const title = el("button", "screen-title");
    title.type = "button";
    title.textContent = `${screen.start ? "▶ " : ""}${screen.id}`;
    title.addEventListener("click", () => onJump(screen.frames[0]));
    const meta = el("span", "overview-meta");
    meta.textContent = `${screen.states.length} ${screen.states.length === 1 ? "state" : "states"} · ${screen.outgoing.length} out · ${screen.incoming.length} in`;
    const exportAll = el("button", "btn btn-outline btn-sm screen-export");
    exportAll.type = "button";
    showGlyph(exportAll, "image", "Export image", "Export every state side by side as one PNG");
    exportAll.addEventListener("click", () =>
      onExportImage(
        screen.states.flatMap((state) =>
          state.frameIds.map((frameId, index) => ({
            frameId,
            title: screen.states.length > 1 || state.frameIds.length > 1 ? (state.frameIds.length > 1 ? `${state.name} ${index + 1}` : state.name) : undefined,
          })),
        ),
        screen.id,
      ),
    );
    head.append(title, meta, exportAll);
    card.appendChild(head);

    const states = el("div", "screen-states");
    for (const state of screen.states) {
      const row = el("span", "state-row");
      const chip = el("button", `state-chip${state.name === "default" ? " default" : ""}`);
      chip.type = "button";
      chip.textContent = `${state.name}${state.frameIds.length > 1 ? ` ×${state.frameIds.length}` : ""}`;
      chip.title = `Show ${screen.id} · ${state.name}`;
      chip.addEventListener("click", () => onJump(state.frameIds[0]));
      const exportState = el("button", "state-export");
      exportState.type = "button";
      showGlyph(exportState, "image", `Export ${screen.id} ${state.name} as an image`);
      exportState.addEventListener("click", () =>
        onExportImage(
          state.frameIds.map((frameId, index) => ({
            frameId,
            title: screen.states.length > 1 || state.frameIds.length > 1 ? (state.frameIds.length > 1 ? `${state.name} ${index + 1}` : state.name) : undefined,
          })),
          `${screen.id} ${state.name}`,
        ),
      );
      row.append(chip, exportState);
      states.appendChild(row);
    }
    states.appendChild(
      addForm("add-state", "New state", "Add state", (state) => {
        if (!state) return "Name the state, e.g. error or loading";
        if (screen.states.some((entry) => entry.name === state)) return `${screen.id} already has a state "${state}"`;
        let created = "";
        editor.update((doc) => {
          created = addScreenState(doc, screen.frames[0], state)?.id ?? "";
        });
        editor.select([created]);
        return null;
      }),
    );
    card.appendChild(states);

    const links = el("div", "screen-links");
    const outgoing = screen.outgoing.map((edge) => ({ ...edge, target: `${edge.to}${edge.toState ? ` · ${edge.toState}` : ""}`, detail: edge.nodeName }));
    const incoming = screen.incoming.map((edge) => ({ ...edge, target: edge.from, detail: edge.nodeName }));
    links.append(...connectionRows("→", outgoing, onJump), ...connectionRows("←", incoming, onJump));
    if (screen.outgoing.length === 0 && screen.incoming.length === 0) {
      const none = el("div", "screen-none");
      none.textContent = "No connections";
      links.appendChild(none);
    }
    card.appendChild(links);
    cards.appendChild(card);
  }
  container.appendChild(cards);

  if (report.issues.length > 0) {
    const issues = el("section", "flow-issues");
    const head = el("div", "overview-head");
    head.textContent = "Issues";
    issues.appendChild(head);
    for (const issue of report.issues) {
      const row = el("button", `flow-issue ${issue.severity}`);
      row.type = "button";
      const message = el("span", "flow-issue-text");
      message.textContent = issue.message;
      row.append(levelIcon(issue.severity), message);
      if (issue.nodeId) {
        const nodeId = issue.nodeId;
        row.addEventListener("click", () => onJump(nodeId));
      } else {
        row.disabled = true;
      }
      issues.appendChild(row);
    }
    container.appendChild(issues);
  }
  markOpenScreen(editor, container);
  const open = mapWrap.querySelector(".current");
  if (open) mapWrap.scrollLeft += open.getBoundingClientRect().left - mapWrap.getBoundingClientRect().left - mapWrap.clientWidth / 2;
}
