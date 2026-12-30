// The screens of the app, and how they lead to each other.

import { m } from "../../paraglide/messages.js";
import { showsShortcuts } from "../../ui/shortcut-label.ts";
import { flowOf } from "../../core/flow/flow.ts";
import type { Editor } from "../../core/editing/state.ts";
import { bpmnXml, drawBpmn } from "../../exchange/diagrams/bpmn.ts";
import { screenMapOf } from "../../exchange/diagrams/screen-map.ts";
import { safeLocalStorage } from "../../platform/design-storage.ts";
import { levelIcon } from "../../ui/alert.ts";
import { el } from "../../ui/dom.ts";
import { emptyState } from "../../ui/empty.ts";
import { glyphButton, showGlyph, type Glyph } from "../../ui/glyphs.ts";
import { stale, staleContent } from "../../ui/stale.ts";
import { addScreen, addScreenState, screenOfNode } from "../../core/flow/screens.ts";
import { flowToJson, flowToMermaid } from "../../core/flow/flow-export.ts";
import { drawScreenMap } from "../../exchange/diagrams/screen-map-picture.ts";

function connectionRow(arrow: string, target: string, detail: string, onJump: () => void): HTMLButtonElement {
  const row = el(
    "button",
    "screen-link min-h-6 flex items-center gap-1.5 bg-transparent py-0.5 px-1 -ml-1 rounded-sm text-sm text-left min-w-0 hover:bg-base-100 hover:text-primary",
  );
  row.type = "button";
  const dir = el("span", "text-muted flex-none");
  dir.textContent = arrow;
  const label = el("span", "font-medium flex-none");
  label.textContent = target;
  const sub = el("span", "text-muted truncate");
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
  const form = el("form", `flex items-center gap-1.5 [.texts-languages_&]:m-0 ${className}`);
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
  { id: "map", label: m.screens_map(), title: m.screens_chart_map_title() },
  { id: "bpmn", label: m.screens_bpmn(), title: m.screens_chart_bpmn_title() },
];
const flowChart = (): FlowChart => (safeLocalStorage()?.getItem(CHART_KEY) === "bpmn" ? "bpmn" : "map");

/** Switches between the charts of the screens. */
function chartSwitch(onChange: () => void): HTMLElement {
  const group = el(
    "div",
    "seg flow-chart-switch flex bg-base-200 rounded-lg p-0.5 gap-0.5 [&_button]:flex-1 [&_button]:inline-flex [&_button]:items-center [&_button]:justify-center [&_button]:border-0 [&_button]:bg-transparent [&_button]:rounded-[calc(var(--radius-lg)_-_2px)] [&_button]:text-sm [&_button]:text-muted [&_button]:whitespace-nowrap [&_button.active]:bg-base-100 [&_button.active]:text-base-content [&_button.active]:ring [&_button.active]:ring-base-300 [&_button_.glyph]:size-3.5 [&_button]:control-motion [&_button]:press [&_button]:py-0.75 [&_button]:px-2.5",
  );
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", m.screens_chart());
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
  if (!staleContent(container, JSON.stringify([chart, report, map]), editor)) return markOpenScreen(editor, container);
  container.replaceChildren();

  const actions =
    bar ??
    container.appendChild(
      el(
        "div",
        "screens-actions flex gap-2 justify-end flex-[1_0_auto] flex-nowrap p-0 font-sans max-sm:[.code-head:has(>.screens-actions)>&]:flex-[1_1_100%] max-sm:[.code-head:has(>.screens-actions)>&]:flex-wrap",
      ),
    );
  actions.replaceChildren();
  actions.appendChild(
    addForm("add-screen max-sm:flex-1 max-sm:min-w-0 max-sm:[&_.input]:flex-1 max-sm:[&_.input]:min-w-0", m.screens_add_name(), m.screens_add(), (name) => {
      if (report.screens.some((screen) => screen.id === name)) return m.screens_exists({ name });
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
    container.appendChild(emptyState("screen", m.screens_empty_title(), m.screens_empty()));
    return;
  }

  const action = (icon: Glyph, label: string, run: () => void): HTMLButtonElement => glyphButton("btn btn-outline btn-sm", icon, label, label, run);
  const exports =
    chart === "bpmn"
      ? [action("download", m.screens_download_bpmn(), () => onDownload(`${editor.doc.name || "design"}.bpmn`, bpmnXml(map, editor.doc.name)))]
      : [
          action("copy", m.screens_copy_mermaid(), () => onCopy(flowToMermaid(report), "Mermaid")),
          action("code", m.screens_copy_json(), () => onCopy(`${JSON.stringify(flowToJson(report), null, 2)}\n`, m.screens_flow_json())),
        ];
  const redraw = (): void => {
    renderScreens(editor, container, onJump, onCopy, onExportImage, onDownload, bar);
    (bar ?? container).querySelector<HTMLElement>(".flow-chart-switch .active")?.focus();
  };
  actions.append(chartSwitch(redraw), ...exports);

  const drawn = chart === "bpmn" ? drawBpmn(map) : drawScreenMap(map, { cards: "full", direction: "LR" });
  const mapWrap = el(
    "div",
    "flow-map overflow-auto border border-base-300 rounded-xl [background:radial-gradient(circle,var(--grid-dot)_1px,transparent_1.2px)_0_0_/_18px_18px_var(--bg)]",
  );
  mapWrap.innerHTML = drawn.svg;
  const svg = mapWrap.querySelector("svg")!;
  svg.setAttribute("role", "group");
  svg.setAttribute("aria-label", chart === "bpmn" ? m.screens_bpmn_label() : m.screens_map_label());
  Object.assign(svg.style, { width: `clamp(${Math.round(drawn.w * LEAST_MAP_SCALE)}px, 100%, ${drawn.w}px)`, height: "auto" });
  svg.querySelectorAll<SVGGElement>("[data-screen]").forEach((group) => {
    const { id, kind, frameId } = map.screens[Number(group.dataset.screen)];
    group.addEventListener("pointerenter", () => showWays(svg, group.dataset.screen!));
    group.addEventListener("pointerleave", () => markOpenScreen(editor, container));
    if (kind !== "screen") return;
    group.dataset.frame = frameId ?? report.screens.find((screen) => screen.id === id)!.frames[0];
    group.setAttribute("tabindex", "0");
    group.setAttribute("role", "button");
    group.setAttribute("aria-label", m.screens_go_to({ screen: id }));
    const jump = (): void => onJump(group.dataset.frame!);
    group.addEventListener("click", jump);
    group.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      jump();
    });
  });
  svg.querySelectorAll<SVGTextElement>("text[data-node]").forEach((text) => text.addEventListener("click", () => onJump(text.dataset.node!)));
  container.appendChild(mapWrap);

  if (report.edges.length === 0) {
    const how = showsShortcuts() ? m.screens_link_key() : m.screens_link_touch();
    container.appendChild(el("div", "text-muted text-xs pt-2 pb-0 px-0", how));
  }

  // One card per screen: states, connections out and in.
  const cards = el("div", "grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3 py-3 px-0");
  for (const screen of report.screens) {
    const card = el("div", "screen-card border border-base-300 rounded-xl bg-base-200 py-2.5 px-3 min-w-0");
    card.dataset.frame = screen.frames[0];
    card.addEventListener("pointerenter", () => showWays(svg, String(map.screens.findIndex(({ id }) => id === screen.id))));
    card.addEventListener("pointerleave", () => markOpenScreen(editor, container));
    const head = el("div", "flex items-center gap-2");
    const title = el("button", "screen-title min-h-6 bg-transparent p-0 font-semibold text-base text-left truncate hover:text-primary");
    title.type = "button";
    title.textContent = `${screen.start ? "▶ " : ""}${screen.id}`;
    title.addEventListener("click", () => onJump(screen.frames[0]));
    const exportAll = el("button", "btn btn-outline btn-sm ml-auto");
    exportAll.type = "button";
    showGlyph(exportAll, "image", m.screens_export_image(), m.screens_export_image_title());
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
    head.append(title, exportAll);
    card.appendChild(head);

    const states = el("div", "flex flex-wrap gap-1.25 pt-1.75 pb-1 px-0");
    for (const state of screen.states) {
      const row = el("span", "state-row inline-flex items-center gap-0.75");
      const chip = el(
        "button",
        `min-h-6 border border-base-300 bg-base-100 rounded-xl py-px px-2 text-xs font-mono hover:border-primary hover:text-primary [&.default]:text-muted${state.name === "default" ? " default" : ""}`,
      );
      chip.type = "button";
      chip.textContent = `${state.name}${state.frameIds.length > 1 ? ` ×${state.frameIds.length}` : ""}`;
      chip.title = m.screens_state_show({ screen: screen.id, state: state.name });
      chip.addEventListener("click", () => onJump(state.frameIds[0]));
      const exportState = el(
        "button",
        "inline-grid flex-none place-items-center [&_.glyph]:size-3.5 min-h-6 min-w-6.5 border border-base-300 bg-transparent text-muted rounded-xl py-px px-1.5 text-xs font-mono hover:border-primary hover:text-primary",
      );
      exportState.type = "button";
      showGlyph(exportState, "image", m.screens_state_export({ screen: screen.id, state: state.name }));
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
      addForm(
        "add-state [&_input]:w-21 [&_input]:py-px [&_input]:px-2 [&_input]:rounded-xl [&_input]:text-xs [&_input]:min-h-6",
        m.screens_add_state_name(),
        m.screens_add_state(),
        (state) => {
          if (!state) return m.screens_state_missing();
          if (screen.states.some((entry) => entry.name === state)) return m.screens_state_exists({ screen: screen.id, state });
          let created = "";
          editor.update((doc) => {
            created = addScreenState(doc, screen.frames[0], state)?.id ?? "";
          });
          editor.select([created]);
          return null;
        },
      ),
    );
    card.appendChild(states);

    const links = el("div", "flex flex-col gap-0.5 pt-1");
    const outgoing = screen.outgoing.map((edge) => ({ ...edge, target: `${edge.to}${edge.toState ? ` · ${edge.toState}` : ""}`, detail: edge.nodeName }));
    const incoming = screen.incoming.map((edge) => ({ ...edge, target: edge.from, detail: edge.nodeName }));
    links.append(...connectionRows("→", outgoing, onJump), ...connectionRows("←", incoming, onJump));
    if (links.childElementCount > 0) card.appendChild(links);
    cards.appendChild(card);
  }
  container.appendChild(cards);

  if (report.issues.length > 0) {
    const issues = el("section", "flow-issues pt-1.5");
    const head = el("div", "text-sm text-muted pt-2 pb-1 px-0 sticky top-0 bg-base-100 z-1");
    head.textContent = m.screens_issues();
    issues.appendChild(head);
    for (const issue of report.issues) {
      const row = el(
        "button",
        `flow-issue flex items-start gap-2 w-full text-left bg-transparent py-1.25 px-1.5 rounded-lg text-sm hover:not-[:disabled]:bg-base-200 disabled:cursor-default ${issue.severity}`,
      );
      row.type = "button";
      const message = el("span", "flex-1 min-w-0");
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
