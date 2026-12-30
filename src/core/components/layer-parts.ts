// The colors and pieces the ready-made component layers are built from.

import { createNode, type DesignNode } from "../design/model.ts";
import { muiIcon } from "../icons/mui-icons.ts";
import type { ComponentId } from "./components.ts";

/** Draws one component, placed at the origin. */
export type LayerRecipes = Partial<Record<ComponentId, () => DesignNode>>;

export const BUTTON_FILL = "#4F6BF0";
export const WHITE = "#FFFFFF";
export const INK = "#1F2329";
export const MUTED = "#6B6F7A";
export const SOFT = "#5A5F6B";
export const LINE = "#C4C7CF";
export const PANEL_LINE = "#E2E4EA";
export const HAIRLINE = "#E4E7EE";

export const text = (name: string, value: string, x: number, y: number, w: number, h: number, extra: Partial<DesignNode> = {}): DesignNode =>
  createNode("text", { name, text: value, x, y, w, h, fill: "none", fontSize: 14, ...extra });

export const box = (
  type: "frame" | "rect" | "ellipse",
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  extra: Partial<DesignNode> = {},
): DesignNode => createNode(type, { name, x, y, w, h, ...extra });

export const icon = (name: string, glyph: string, x: number, y: number, size: number, textColor: string): DesignNode =>
  createNode("icon", { name, icon: muiIcon(glyph), x, y, w: size, h: size, textColor });

export const hairline = (w: number, y: number): DesignNode => box("rect", "Divider", 0, y, w, 1, { fill: HAIRLINE, radius: 0, component: "divider" });

export const field = (name: string, w: number, children: DesignNode[], component: ComponentId): DesignNode =>
  box("frame", name, 0, 0, w, 44, { fill: WHITE, border: { color: LINE, width: 1 }, radius: 8, component, children });

export const buttonRow = (name: string, labels: string[], component: ComponentId, isActive: (at: number) => boolean): DesignNode =>
  box("frame", name, 0, 0, labels.length * 88, 40, {
    fill: WHITE,
    border: { color: LINE, width: 1 },
    radius: 8,
    clip: true,
    component,
    children: labels.map((label, at) =>
      box("frame", label, at * 88, 0, 88, 40, {
        fill: isActive(at) ? BUTTON_FILL : "none",
        component: "none",
        children: [
          ...(at > 0 ? [box("rect", "Divider", 0, 0, 1, 40, { fill: LINE, radius: 0, component: "divider" })] : []),
          text("Label", label, 0, 10, 88, 20, { align: "center", fontWeight: 600, textColor: isActive(at) ? WHITE : INK }),
        ],
      }),
    ),
  });
