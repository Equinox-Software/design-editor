// Which UI component a layer stands for. The canvas can show a design in the
// look of a component library (styles.css, "component looks"); this decides
// which layers such a look restyles. Pure data, no DOM.

import type { DesignDoc, DesignNode } from "./model.ts";
import { resolveColor } from "./model.ts";
import { luminance, parseHex } from "./theme.ts";

export type Look = "design" | "mui" | "egui" | "daisyui";

export const LOOKS: ReadonlyArray<{ id: Look; label: string }> = [
  { id: "design", label: "As designed" },
  { id: "mui", label: "MUI (React)" },
  { id: "egui", label: "egui (Rust)" },
  { id: "daisyui", label: "daisyUI (Tailwind)" },
];

export const COMPONENTS = ["button", "input", "card", "chip", "checkbox", "radio", "knob", "rail", "progress", "divider"] as const;
export type Component = "screen" | (typeof COMPONENTS)[number];

/** Tallest layer that still reads as a button or a text field. */
const MAX_CONTROL_HEIGHT = 64;
const LIGHT_FILL = 0.6;

function drawnBox(node: DesignNode): boolean {
  return node.fill !== "none" || node.border !== null;
}

/** A box whose only content is one centered line of text. */
function holdsCenteredLabel(node: DesignNode): boolean {
  const visible = node.children.filter((child) => child.visible);
  return visible.length === 1 && visible[0].type === "text" && visible[0].align === "center";
}

/** The component a layer stands for: the one it names, else by its name, size and content. */
export function componentOf(node: DesignNode, isRoot: boolean): Component | null {
  if (node.component === "none") return null;
  return COMPONENTS.find((component) => component === node.component) ?? recognize(node, isRoot);
}

function recognize(node: DesignNode, isRoot: boolean): Component | null {
  if (node.type === "ellipse") {
    if (/\bradio\b/i.test(node.name)) return "radio";
    return /\b(knob|thumb)\b/i.test(node.name) ? "knob" : null;
  }
  if (node.type !== "frame" && node.type !== "rect") return null;
  if (isRoot && node.type === "frame") return "screen";

  if (/\b(divider|separator)\b/i.test(node.name) || node.h <= 2) return "divider";
  if (/\brail\b/i.test(node.name)) return "rail";
  if (/\bprogress\b/i.test(node.name) && node.h <= 16) return "progress";
  if (!drawnBox(node)) return null;
  if (/\b(check ?box|box)\b/i.test(node.name) && node.w <= 28 && node.h <= 28) return "checkbox";

  if (node.h <= MAX_CONTROL_HEIGHT) {
    if (/\b(button|btn)\b/i.test(node.name)) return "button";
    if (/\b(chip|badge|tag)\b/i.test(node.name)) return "chip";
    if (/\b(input|field|search|select|dropdown)\b/i.test(node.name)) return "input";
    if (holdsCenteredLabel(node) || (node.link && node.h <= 48)) return "button";
  }
  if (/\b(card|panel|sheet|dialog|modal)\b/i.test(node.name)) return "card";
  return node.type === "frame" && node.h > MAX_CONTROL_HEIGHT / 2 ? "card" : null;
}

/** Whether a component is drawn in a strong color or as a light, outlined one. */
export function emphasisOf(doc: DesignDoc, node: DesignNode): "filled" | "outlined" {
  const fill = parseHex(resolveColor(doc, node.fill));
  return fill && luminance(fill) < LIGHT_FILL ? "filled" : "outlined";
}
