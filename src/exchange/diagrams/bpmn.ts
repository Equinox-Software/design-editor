// The screens as a BPMN 2.0 process: a user task per screen, an exclusive gateway
// where a screen leads to several others, and events where the app starts and ends.
// Drawn beside the map, and written as a .bpmn file for modeling tools.

import { estimateTextWidth, wrapText, type TextWidth } from "../../core/design/text-metrics.ts";

import type { ScreenMap } from "./screen-map.ts";
import { escapeXml } from "../image/xml.ts";
import { drawGraph, linkLabel, shorten, type Chart, type ChartLink, type MapWay } from "./chart.ts";
import { round } from "./graph-paths.ts";
import type { GraphNode } from "./graph-ranks.ts";

type BpmnKind = "start" | "end" | "task" | "gateway";

interface BpmnNode extends GraphNode {
  kind: BpmnKind;
  /** The screen it belongs to, by its number on the map. */
  screen: number;
  name: string;
  lines: string[];
}

interface BpmnFlow extends ChartLink {
  id: string;
  ways: MapWay[];
}

const TASK = { w: 132, h: 64 };
const EVENT = 34;
const GATEWAY = 44;
const NAME = 12;

/** The process a map of screens stands for. */
function processOf({ screens, links }: ScreenMap, textWidth: TextWidth): { nodes: BpmnNode[]; flows: BpmnFlow[] } {
  const nodes: BpmnNode[] = [];
  const flows: BpmnFlow[] = [];
  const numberOf = new Map(screens.map((screen, index) => [screen.id, index]));
  const add = (kind: BpmnKind, screen: number, size: { w: number; h: number }, name = "", lines: string[] = []): string => {
    const id = `${{ start: "StartEvent", end: "EndEvent", task: "Task", gateway: "Gateway" }[kind]}_${screen + 1}`;
    nodes.push({ id, kind, screen, name, lines, x: 0, y: 0, ...size, isPointed: kind !== "task" });
    return id;
  };
  const connect = (from: string, to: string, ends: { from: number; to: number }, ways: MapWay[]): void => {
    flows.push({ id: `Flow_${flows.length + 1}`, from, to, screens: ends, ways, ...linkLabel(ways, textWidth) });
  };
  const taskOf = (screen: number): string => `Task_${screen + 1}`;

  const isEntry = ({ id, isStart }: ScreenMap["screens"][number]): boolean =>
    isStart || (links.some((link) => link.from === id) && !links.some((link) => link.to === id));
  const entries = screens.some(isEntry) ? screens.filter(isEntry) : screens.filter(({ id }) => links[0]?.from === id);
  for (const [index, screen] of screens.entries()) {
    const isStart = entries.includes(screen);
    if (isStart) connect(add("start", index, { w: EVENT, h: EVENT }), taskOf(index), { from: index, to: index }, []);
    const wrapped = wrapText(screen.id, TASK.w - 20, NAME, 600, textWidth);
    const lines = wrapped.length > 2 ? [wrapped[0], shorten(wrapped.slice(1).join(" "), TASK.w - 20, NAME, 600, textWidth)] : wrapped;
    add(
      "task",
      index,
      TASK,
      screen.id,
      lines.map((line) => shorten(line, TASK.w - 16, NAME, 600, textWidth)),
    );
    const outgoing = links.filter((link) => link.from === screen.id);
    if (outgoing.length === 0) {
      if (isStart || links.some((link) => link.to === screen.id))
        connect(taskOf(index), add("end", index, { w: EVENT, h: EVENT }), { from: index, to: index }, []);
      continue;
    }
    let from = taskOf(index);
    if (outgoing.length > 1) {
      from = add("gateway", index, { w: GATEWAY, h: GATEWAY });
      connect(taskOf(index), from, { from: index, to: index }, []);
    }
    for (const { to, ways } of outgoing) {
      const target = numberOf.get(to)!;
      connect(from, taskOf(target), { from: index, to: target }, ways);
    }
  }
  return { nodes, flows };
}

const USER = "M8 7.6a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8zM3.6 13.2c.3-2.6 2-4 4.4-4s4.1 1.4 4.4 4z";

function drawNode(map: ScreenMap, node: BpmnNode): string {
  const { kind, screen, x, y, w, h, lines } = node;
  const [cx, cy] = [x + w / 2, y + h / 2];
  const belongs = `data-from="${screen}" data-to="${screen}"`;
  if (kind === "start" || kind === "end") {
    return `<g class="bpmn-event bpmn-${kind}" ${belongs}><title>${kind === "start" ? "Start" : "End"}</title><circle cx="${round(cx)}" cy="${round(cy)}" r="${round(w / 2 - 1)}"/></g>`;
  }
  if (kind === "gateway") {
    const r = w / 2;
    return `<g class="bpmn-gateway" ${belongs}><title>Exactly one of these ways</title><path d="M ${round(cx)} ${round(cy - r)} L ${round(cx + r)} ${round(cy)} L ${round(cx)} ${round(cy + r)} L ${round(cx - r)} ${round(cy)} z"/><path class="bpmn-mark" d="M ${round(cx - 6)} ${round(cy - 7)} l 12 14 m 0 -14 l -12 14"/></g>`;
  }
  const { kind: screenKind } = map.screens[screen];
  const first = cy + 5 + NAME * 0.36 - ((lines.length - 1) * 15) / 2;
  const text = lines.map(
    (line, index) => `<text class="map-name" x="${round(cx)}" y="${round(first + index * 15)}" text-anchor="middle">${escapeXml(line)}</text>`,
  );
  return `<g class="map-card map-${screenKind} bpmn-task" data-screen="${screen}"><title>${escapeXml(node.name)}</title><rect class="map-box" x="${round(x)}" y="${round(y)}" width="${w}" height="${h}" rx="10"/><path class="bpmn-user" transform="translate(${round(x + 6)} ${round(y + 5)})" d="${USER}"/>${text.join("")}</g>`;
}

interface BpmnChart extends Chart<BpmnFlow> {
  nodes: BpmnNode[];
}

/** The process as a picture, with the same marks on it as the map of the screens. */
export function drawBpmn(map: ScreenMap, textWidth: TextWidth = estimateTextWidth): BpmnChart {
  const { nodes, flows } = processOf(map, textWidth);
  return { ...drawGraph(nodes, flows, { direction: "LR", isSquare: true, draw: (node) => drawNode(map, node) }), nodes };
}

const TAGS: Record<BpmnKind, string> = { start: "startEvent", end: "endEvent", task: "userTask", gateway: "exclusiveGateway" };

/** Attribute values keep their line breaks only as references. */
const attribute = (text: string): string => escapeXml(text).replace(/\n/g, "&#10;");

/** The process as BPMN 2.0 XML with its layout, as Camunda Modeler, bpmn.io or Signavio open it. */
export function bpmnXml(map: ScreenMap, name: string): string {
  const { nodes, links } = drawBpmn(map);
  const flows = links.map(({ link }) => link);
  const nameOf = ({ ways }: BpmnFlow): string => ways.map(({ text, when }) => (when ? `${text}: ${when}` : text)).join("\n");
  const named = (text: string): string => (text ? ` name="${attribute(text)}"` : "");
  const elements = nodes.map(({ id, kind, name: label }) => {
    const ends = [
      ...flows.filter((flow) => flow.to === id).map((flow) => `      <bpmn:incoming>${flow.id}</bpmn:incoming>`),
      ...flows.filter((flow) => flow.from === id).map((flow) => `      <bpmn:outgoing>${flow.id}</bpmn:outgoing>`),
    ];
    const open = `    <bpmn:${TAGS[kind]} id="${id}"${named(label)}`;
    return ends.length > 0 ? `${open}>\n${ends.join("\n")}\n    </bpmn:${TAGS[kind]}>` : `${open} />`;
  });
  const isGateway = new Set(nodes.filter(({ kind }) => kind === "gateway").map(({ id }) => id));
  const sequence = flows.map((flow) => {
    const open = `    <bpmn:sequenceFlow id="${flow.id}"${named(nameOf(flow))} sourceRef="${flow.from}" targetRef="${flow.to}"`;
    const conditions = flow.ways.map(({ when }) => when).filter(Boolean);
    if (!isGateway.has(flow.from) || conditions.length === 0) return `${open} />`;
    return `${open}>\n      <bpmn:conditionExpression xsi:type="bpmn:tFormalExpression">${escapeXml(conditions.join(" or "))}</bpmn:conditionExpression>\n    </bpmn:sequenceFlow>`;
  });
  const bounds = (x: number, y: number, w: number, h: number): string =>
    `<dc:Bounds x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}" />`;
  const shapes = nodes.map(
    ({ id, kind, x, y, w, h }) =>
      `      <bpmndi:BPMNShape id="${id}_di" bpmnElement="${id}"${kind === "gateway" ? ' isMarkerVisible="true"' : ""}>\n        ${bounds(x, y, w, h)}\n      </bpmndi:BPMNShape>`,
  );
  const edges = links.map(({ link, points, label }) => {
    const at =
      label && link.label
        ? `\n        <bpmndi:BPMNLabel>\n          ${bounds(label.x - link.label.w / 2, label.y - link.label.h / 2, link.label.w, link.label.h)}\n        </bpmndi:BPMNLabel>`
        : "";
    return `      <bpmndi:BPMNEdge id="${link.id}_di" bpmnElement="${link.id}">\n${points.map(({ x, y }) => `        <di:waypoint x="${round(x)}" y="${round(y)}" />`).join("\n")}${at}\n      </bpmndi:BPMNEdge>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" id="Definitions_1" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="Process_1"${named(name)} isExecutable="false">
${[...elements, ...sequence].join("\n")}
  </bpmn:process>
  <bpmndi:BPMNDiagram id="BPMNDiagram_1">
    <bpmndi:BPMNPlane id="BPMNPlane_1" bpmnElement="Process_1">
${[...shapes, ...edges].join("\n")}
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>
`;
}
