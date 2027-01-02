// The buttons of the Screens view: a field for a new screen, which chart is shown, and what can be taken from it.

import type { Editor } from "../../core/editing/state.ts";
import type { FlowReport } from "../../core/flow/flow-report.ts";
import { flowToJson, flowToMermaid } from "../../core/flow/flow-export.ts";
import { addScreen } from "../../core/flow/screens.ts";
import { bpmnXml } from "../../exchange/diagrams/bpmn.ts";
import type { ScreenMap } from "../../exchange/diagrams/screen-map.ts";
import { m } from "../../paraglide/messages.js";
import { safeLocalStorage } from "../../platform/design-storage.ts";
import { type Glyph, glyphButton } from "../../ui/glyphs.ts";
import { segments } from "../../ui/segments.ts";
import { addForm } from "./add-form.ts";

export type FlowChart = "map" | "bpmn";

const CHART_KEY = "slate.flow-chart";
const CHARTS: ReadonlyArray<{ id: FlowChart; label: string; title: string }> = [
  { id: "map", label: m.screens_map(), title: m.screens_chart_map_title() },
  { id: "bpmn", label: m.screens_bpmn(), title: m.screens_chart_bpmn_title() },
];
const ADD_SCREEN = "add-screen max-sm:flex-1 max-sm:min-w-0 max-sm:[&_.input]:flex-1 max-sm:[&_.input]:min-w-0";

export const flowChart = (): FlowChart => (safeLocalStorage()?.getItem(CHART_KEY) === "bpmn" ? "bpmn" : "map");

/** `added` is called once the view shows the new screen. */
export function addScreenForm(editor: Editor, report: FlowReport, added: () => void): HTMLElement {
  return addForm(ADD_SCREEN, m.screens_add_name(), m.screens_add(), (name) => {
    if (report.screens.some((screen) => screen.id === name)) return m.screens_exists({ name });
    let created = "";
    editor.update((doc) => {
      created = addScreen(doc, name)?.id ?? "";
    });
    editor.select([created]);
    added();
    return null;
  });
}

/** Switches between the charts of the screens. */
export function chartSwitch(changed: () => void): HTMLElement {
  const { element } = segments(m.screens_chart(), CHARTS, flowChart(), (id) => {
    safeLocalStorage()?.setItem(CHART_KEY, id);
    changed();
  });
  element.classList.add("flow-chart-switch", "[&_button]:px-2.5!");
  return element;
}

export interface ExportHooks {
  copy(text: string, label: string): void;
  download(name: string, text: string): void;
}

const action = (icon: Glyph, label: string, run: () => void): HTMLElement => glyphButton("btn btn-outline btn-sm", icon, label, label, run);

export function exportButtons(chart: FlowChart, designName: string, report: FlowReport, map: ScreenMap, { copy, download }: ExportHooks): HTMLElement[] {
  if (chart === "bpmn") return [action("download", m.screens_download_bpmn(), () => download(`${designName || "design"}.bpmn`, bpmnXml(map, designName)))];
  return [
    action("copy", m.screens_copy_mermaid(), () => copy(flowToMermaid(report), "Mermaid")),
    action("code", m.screens_copy_json(), () => copy(`${JSON.stringify(flowToJson(report), null, 2)}\n`, m.screens_flow_json())),
  ];
}
