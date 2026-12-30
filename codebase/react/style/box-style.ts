// The box style that all ways of styling an element come down to.

import type { Border, BoxShadow, DesignNode } from "../../../src/core/design/model.ts";

export interface BoxStyle {
  dir?: "row" | "column";
  wrap: boolean;
  grid: boolean;
  columns?: number;
  gap?: number;
  pad: [number, number, number, number];
  fill?: string;
  border?: Border | null;
  shadow?: BoxShadow | null;
  radius?: number;
  color?: string;
  fontSize?: number;
  fontWeight?: number;
  textAlign?: "left" | "center" | "right";
  align?: "start" | "center" | "end" | "stretch";
  justify?: "start" | "center" | "end" | "between";
  flex?: number;
  width?: number;
  widthPercent?: number;
  fullWidth: boolean;
  height?: number;
  hidden: boolean;
  opacity?: number;
  classes: string[];
}

export function emptyStyle(): BoxStyle {
  return { wrap: false, grid: false, pad: [0, 0, 0, 0], fullWidth: false, hidden: false, classes: [] };
}

/** Makes a layer as transparent as its element. */
export function faded(node: DesignNode, style: BoxStyle): DesignNode {
  if (style.opacity !== undefined) node.opacity = style.opacity;
  return node;
}
