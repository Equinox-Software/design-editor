// Instructions that move the selected layers: into a stack, or onto one line.

import { createNode, type DesignNode } from "../../../core/design/model.ts";
import { removeNode } from "../../../core/design/tree.ts";
import { m } from "../../../paraglide/messages.js";
import { type AgentRequest, type AgentResult, changeSelected, type Instruction, layerCount, onLayers, selectedNodes, unchanged } from "./instruction.ts";

const smallest = (values: number[]): number => Math.min(...values);
const largest = (values: number[]): number => Math.max(...values);

// ------------------------------------------------------------ stacks

type Stack = NonNullable<DesignNode["stack"]>;

const readNumber = (input: string, pattern: RegExp, fallback: number): number => Number(pattern.exec(input)?.[1] ?? fallback);

const readStack = (input: string) =>
  ({
    dir: /\brow\b|\bhorizontal\b/i.test(input) ? "row" : "column",
    gap: readNumber(input, /\bgap\s+(\d+)/i, 8),
    pad: readNumber(input, /\b(?:pad|padding)\s+(\d+)/i, 16),
  }) satisfies Stack;

/** Lines the layers up from the padding on; returns the size of all of them together. */
function lineUp(nodes: DesignNode[], { dir, gap, pad }: ReturnType<typeof readStack>): { w: number; h: number } {
  const [along, across, length, breadth] = dir === "row" ? (["x", "y", "w", "h"] as const) : (["y", "x", "h", "w"] as const);
  let cursor = pad;
  for (const node of nodes) {
    node[along] = cursor;
    node[across] = pad;
    cursor += node[length] + gap;
  }
  const total = nodes.reduce((sum, node) => sum + node[length], 0) + gap * (nodes.length - 1);
  const widest = largest(nodes.map((node) => node[breadth]));
  return dir === "row" ? { w: total, h: widest } : { w: widest, h: total };
}

/** Wraps the selected layers of the canvas in a frame that lays them out. */
function stack(request: AgentRequest): AgentResult {
  if (request.selection.length === 0) return unchanged(request, m.agent_need_selection());
  const work = structuredClone(request.doc);
  const ids = new Set(request.selection);
  const picked = work.root.filter((node) => ids.has(node.id));
  if (picked.length === 0) return unchanged(request, m.agent_stack_need());
  const index = work.root.indexOf(picked[0]);
  const x = smallest(picked.map((node) => node.x));
  const y = smallest(picked.map((node) => node.y));
  for (const node of picked) removeNode(work, node.id);
  const wanted = readStack(request.input);
  const { pad } = wanted;
  const size = lineUp(picked, wanted);
  const frame = createNode("frame", {
    name: "Stack",
    x: x - pad,
    y: y - pad,
    w: size.w + pad * 2,
    h: size.h + pad * 2,
    fill: "none",
    stack: wanted,
    children: picked,
  });
  work.root.splice(Math.min(index, work.root.length), 0, frame);
  const reply = wanted.dir === "row" ? m.agent_stacked_row : m.agent_stacked_column;
  return { reply: reply({ layers: layerCount(picked) }), doc: work, changedIds: [frame.id] };
}

// ------------------------------------------------------------ lines

interface Bounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const boundsOf = (nodes: DesignNode[]): Bounds => ({
  left: smallest(nodes.map((node) => node.x)),
  right: largest(nodes.map((node) => node.x + node.w)),
  top: smallest(nodes.map((node) => node.y)),
  bottom: largest(nodes.map((node) => node.y + node.h)),
});

interface Alignment {
  reply(inputs: { layers: string }): string;
  place(node: DesignNode, bounds: Bounds): void;
}

const ALIGNMENTS: Record<string, Alignment> = {
  left: { reply: m.agent_aligned_left, place: (node, { left }) => void (node.x = Math.round(left)) },
  center: { reply: m.agent_aligned_center, place: (node, { left, right }) => void (node.x = Math.round((left + right) / 2 - node.w / 2)) },
  right: { reply: m.agent_aligned_right, place: (node, { right }) => void (node.x = Math.round(right - node.w)) },
  top: { reply: m.agent_aligned_top, place: (node, { top }) => void (node.y = Math.round(top)) },
  middle: { reply: m.agent_aligned_middle, place: (node, { top, bottom }) => void (node.y = Math.round((top + bottom) / 2 - node.h / 2)) },
  bottom: { reply: m.agent_aligned_bottom, place: (node, { bottom }) => void (node.y = Math.round(bottom - node.h)) },
};

const align = onLayers((request, [, mode]) => {
  if (selectedNodes(request.doc, request.selection).length < 2) return unchanged(request, m.agent_align_need());
  const { reply, place } = ALIGNMENTS[mode.toLowerCase()];
  return changeSelected(request, (targets) => {
    const bounds = boundsOf(targets);
    for (const node of targets) place(node, bounds);
    return reply({ layers: layerCount(targets) });
  });
});

export const ARRANGEMENTS: readonly Instruction[] = [
  { pattern: /\bstack\b/i, run: stack },
  { pattern: /\balign\s+(left|center|right|top|middle|bottom)\b/i, run: align },
];
