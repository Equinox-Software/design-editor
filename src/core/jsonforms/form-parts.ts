// The plain layers forms are drawn with, in the colors of the Material renderers.

import { createNode, type DesignNode, type JsonFormsElement } from "../design/model.ts";
import { isObject } from "./schema.ts";

export const COLORS = { ink: "#1B1B1A", label: "#666666", line: "#949494", bar: "#EEEEEE", rule: "#E0E0E0", accent: "#00456C" };

export type Options = Record<string, unknown>;
export const optionsOf = (element: JsonFormsElement): Options => (isObject(element.options) ? element.options : {});

export const text = (name: string, content: string, x: number, y: number, w: number, size: number, style: Partial<DesignNode> = {}): DesignNode =>
  createNode("text", { name, text: content, x, y, w: Math.max(1, w), h: Math.ceil(size * 1.3), fontSize: size, textColor: COLORS.ink, ...style });

export const line = (name: string, y: number, w: number, color: string): DesignNode =>
  createNode("rect", { name, x: 0, y, w, h: 1, fill: color, radius: 0, resize: { x: "stretch" } });

export const plainFrame = (name: string, w: number, partial: Partial<DesignNode> = {}): DesignNode =>
  createNode("frame", { name, x: 0, y: 0, w, h: 0, fill: "none", radius: 0, ...partial });
