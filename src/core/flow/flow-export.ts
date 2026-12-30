// The flow as a Mermaid flowchart and as JSON.

import type { FlowReport } from "./flow-report.ts";

/** Mermaid flowchart of the screens, their states and the links between them. */
export function flowToMermaid(report: FlowReport): string {
  const index = new Map(report.screens.map((screen, i) => [screen.id, `s${i}`]));
  const quote = (value: string): string => value.replace(/"/g, "'");
  const lines = ["flowchart LR"];
  for (const screen of report.screens) {
    const id = index.get(screen.id)!;
    const label = `${screen.start ? "▶ " : ""}${quote(screen.id)}${screen.states.length > 1 ? `<br/>${quote(screen.states.map((state) => state.name).join(" · "))}` : ""}`;
    lines.push(`  ${id}["${label}"]`);
  }
  for (const edge of report.edges) {
    const from = index.get(edge.from);
    const to = index.get(edge.to) ?? `missing${index.size}`;
    const label = `${quote(edge.nodeName)}${edge.toState ? ` → ${quote(edge.toState)}` : ""}${edge.when ? `<br/>when ${quote(edge.when)}` : ""}`;
    lines.push(`  ${from} -->|"${label}"| ${to}`);
  }
  return lines.join("\n");
}

/** The flow as plain JSON - for a backend, a router skeleton or a diff. */
export function flowToJson(report: FlowReport): {
  start: string | null;
  screens: Array<{ id: string; start: boolean; states: Array<{ name: string; frames: string[] }> }>;
  links: Array<{ from: string; to: string; state?: string; when?: string; layer: string; path: string[] }>;
} {
  return {
    start: report.start,
    screens: report.screens.map((screen) => ({
      id: screen.id,
      start: screen.start,
      states: screen.states.map((state) => ({ name: state.name, frames: state.frameIds })),
    })),
    links: report.edges.map((edge) => ({
      from: edge.from,
      to: edge.to,
      ...(edge.toState ? { state: edge.toState } : {}),
      ...(edge.when ? { when: edge.when } : {}),
      layer: edge.nodeName,
      path: edge.path,
    })),
  };
}
