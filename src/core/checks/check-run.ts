// What the single checks share while they go through a design.

import type { DesignDoc, DesignNode } from "../design/model.ts";
import { type CountLines, DEFAULT_LINE_HEIGHT } from "../design/text-metrics.ts";
import { resolveColor } from "../design/tokens.ts";
import type { LayoutEntry } from "../geometry/layout.ts";
import type { CheckFinding, CheckKind } from "./findings.ts";

/** What a finding has beside its message. */
export type Details = Pick<CheckFinding, "rule" | "layer" | "screen" | "value" | "fix" | "alternatives" | "contrast">;

export interface CheckRun {
  doc: DesignDoc;
  layout: ReadonlyMap<string, LayoutEntry>;
  findings: CheckFinding[];
  /** The color a value stands for. */
  resolve: (value: string) => string;
  countLines: CountLines;
}

/** Remembers the answers for as long as a run takes. */
function remembering<K, V>(answer: (key: K) => V): (key: K) => V {
  const known = new Map<K, V>();
  return (key) => {
    let value = known.get(key);
    if (value === undefined) known.set(key, (value = answer(key)));
    return value;
  };
}

/** Layers keep their id when a screen is adapted to another size, so their lines are counted once per width. */
function countOnce(lines: CountLines): CountLines {
  const known = new Map<string, Map<number, number>>();
  return (node, width) => {
    let byWidth = known.get(node.id);
    if (!byWidth) known.set(node.id, (byWidth = new Map()));
    let count = byWidth.get(width);
    if (count === undefined) byWidth.set(width, (count = lines(node, width)));
    return count;
  };
}

export const startRun = (doc: DesignDoc, layout: ReadonlyMap<string, LayoutEntry>, lines: CountLines): CheckRun => ({
  doc,
  layout,
  findings: [],
  resolve: remembering((value: string) => resolveColor(doc, value)),
  countLines: countOnce(lines),
});

export function addFinding(
  { findings }: CheckRun,
  kind: CheckKind,
  severity: CheckFinding["severity"],
  message: string,
  nodeId?: string,
  details: Details = {},
): CheckFinding {
  const finding = { kind, severity, message, ...(nodeId ? { nodeId } : {}), ...details };
  findings.push(finding);
  return finding;
}

const lineHeightOf = (node: DesignNode): number => node.fontSize * (node.lineHeight ?? DEFAULT_LINE_HEIGHT);

export const heightOfText = (node: DesignNode, lines: CountLines): number => Math.ceil(lines(node, node.w) * lineHeightOf(node));

/** Whether a text fits its box. The descent of the last line may stick out unnoticed, so half a line is tolerated. */
export function textFits(node: DesignNode, lines: CountLines): boolean {
  const lineHeight = lineHeightOf(node);
  return lines(node, node.w) * lineHeight <= node.h + lineHeight / 2;
}
