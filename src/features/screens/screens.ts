// The screens of the app, and how they lead to each other.

import type { Editor } from "../../core/editing/state.ts";
import { flowOf } from "../../core/flow/flow.ts";
import { screenMapOf } from "../../exchange/diagrams/screen-map.ts";
import { m } from "../../paraglide/messages.js";
import { el } from "../../ui/dom.ts";
import { emptyState } from "../../ui/empty.ts";
import { showsShortcuts } from "../../ui/shortcut-label.ts";
import { stale, staleContent } from "../../ui/stale.ts";
import { flowIssues } from "./flow-issues.ts";
import { flowMap, markOpenScreen, scrollToOpenScreen, showWays } from "./flow-map.ts";
import { type CardHooks, screenCard } from "./screen-card.ts";
import { addScreenForm, chartSwitch, type ExportHooks, exportButtons, flowChart } from "./screens-bar.ts";

export interface ScreensHooks extends CardHooks, ExportHooks {}

const BAR =
  "screens-actions flex gap-2 justify-end flex-[1_0_auto] flex-nowrap p-0 font-sans max-sm:[.code-head:has(>.screens-actions)>&]:flex-[1_1_100%] max-sm:[.code-head:has(>.screens-actions)>&]:flex-wrap";

/** The app's screens: their map, the states of each, connections and issues. The buttons go to `bar`, or above the map. */
export function renderScreens(editor: Editor, container: HTMLElement, hooks: ScreensHooks, bar?: HTMLElement): void {
  const chart = flowChart();
  const markOpen = (): void => markOpenScreen(editor, container);
  if (!stale(container, `${editor.docRevision} ${chart}`, editor)) return markOpen();
  const report = flowOf(editor);
  const map = screenMapOf(report, editor.doc);
  if (!staleContent(container, JSON.stringify([chart, report, map]), editor)) return markOpen();

  container.replaceChildren();
  const actions = bar ?? container.appendChild(el("div", BAR));
  const focusIn = (selector: string): void => (bar ?? container).querySelector<HTMLElement>(selector)?.focus();
  actions.replaceChildren(addScreenForm(editor, report, () => focusIn(".add-screen input")));
  if (report.screens.length === 0) {
    container.append(emptyState("screen", m.screens_empty_title(), m.screens_empty()));
    return;
  }
  const changeChart = (): void => {
    renderScreens(editor, container, hooks, bar);
    focusIn(".flow-chart-switch .active");
  };
  actions.append(chartSwitch(changeChart), ...exportButtons(chart, editor.doc.name, report, map, hooks));

  const { wrap, svg } = flowMap(chart, report, map, hooks.jump, markOpen);
  container.append(wrap);
  if (report.edges.length === 0)
    container.append(el("div", "text-muted text-xs pt-2 pb-0 px-0", showsShortcuts() ? m.screens_link_key() : m.screens_link_touch()));

  const cards = el("div", "grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3 py-3 px-0");
  for (const screen of report.screens) {
    const card = screenCard(editor, screen, hooks);
    card.addEventListener("pointerenter", () => showWays(svg, String(map.screens.findIndex(({ id }) => id === screen.id))));
    card.addEventListener("pointerleave", markOpen);
    cards.append(card);
  }
  container.append(cards);
  if (report.issues.length > 0) container.append(flowIssues(report.issues, hooks.jump));
  markOpen();
  scrollToOpenScreen(wrap);
}
