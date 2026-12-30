// The plain layers forms are drawn with, in the colors of the Material renderers.

import { createNode, type DesignNode, type JsonFormsElement } from "../design/model.ts";
import { DEFAULT_LINE_HEIGHT, wrapText } from "../design/text-metrics.ts";
import { isObject } from "./schema.ts";

export const COLORS = { ink: "#1B1B1A", label: "#666666", line: "#949494", bar: "#EEEEEE", rule: "#E0E0E0", accent: "#00456C" };

export type Options = Record<string, unknown>;
export const optionsOf = (element: JsonFormsElement): Options => (isObject(element.options) ? element.options : {});

export const text = (name: string, content: string, x: number, y: number, w: number, size: number, style: Partial<DesignNode> = {}): DesignNode =>
  createNode("text", {
    name,
    text: content,
    x,
    y,
    w: Math.max(1, w),
    h: Math.ceil(size * DEFAULT_LINE_HEIGHT),
    fontSize: size,
    textColor: COLORS.ink,
    ...style,
  });

/** What a browser may draw a text wider than estimated. */
export const TEXT_RESERVE = 8;

/** A text as high as the lines it needs. */
export function wrappedText(...args: Parameters<typeof text>): DesignNode {
  const node = text(...args);
  node.h = Math.ceil(wrapText(node.text, node.w - TEXT_RESERVE, node.fontSize, node.fontWeight).length * node.fontSize * DEFAULT_LINE_HEIGHT);
  return node;
}

export const line = (name: string, y: number, w: number, color: string): DesignNode =>
  createNode("rect", { name, x: 0, y, w, h: 1, fill: color, radius: 0, resize: { x: "stretch" } });

export const plainFrame = (name: string, w: number, partial: Partial<DesignNode> = {}): DesignNode =>
  createNode("frame", { name, x: 0, y: 0, w, h: 0, fill: "none", radius: 0, ...partial });
