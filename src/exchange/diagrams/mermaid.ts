// A small Mermaid renderer for comments and docs: flowcharts, sequence diagrams and pie charts.

import { estimateTextWidth, type TextWidth } from "../../core/design/text-metrics.ts";
import { renderFlowchart } from "./flowchart.ts";
import { renderPie } from "./pie-chart.ts";
import { renderSequence } from "./sequence-diagram.ts";

const DIAGRAMS = new Map<string, (source: string, textWidth: TextWidth) => string | null>([
  ["flowchart", renderFlowchart],
  ["graph", renderFlowchart],
  ["sequencediagram", renderSequence],
  ["pie", renderPie],
]);

/** Renders Mermaid source to SVG, or null when the diagram type is unsupported. */
export function renderMermaid(source: string, textWidth: TextWidth = estimateTextWidth): string | null {
  const first = source
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line !== "" && !line.startsWith("%%"));
  const kind = first?.split(/\s+/)[0].toLowerCase() ?? "";
  return DIAGRAMS.get(kind)?.(source, textWidth) ?? null;
}
