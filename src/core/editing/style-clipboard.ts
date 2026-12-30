// Copying the look of a layer and pasting it onto others, leaving text and
// positions untouched. Pure data, no DOM.

import type { Border, BoxShadow, DesignNode } from "../design/model.ts";

export interface TextStyle {
  fontSize?: number;
  fontWeight?: number;
  textColor?: string;
  align?: DesignNode["align"];
  fontFamily?: string;
  lineHeight?: number;
  letterSpacing?: number;
}

export interface NodeStyle {
  fill?: string;
  radius?: number;
  opacity?: number;
  border?: Border | null;
  shadow?: BoxShadow | null;
  text?: TextStyle;
}

/** Captures the visual style of a layer. Shape and text fields travel separately. */
export function copyStyle(node: DesignNode): NodeStyle {
  const style: NodeStyle = {
    radius: node.radius,
    opacity: node.opacity,
    border: node.border ? { ...node.border } : null,
    shadow: node.shadow ? { ...node.shadow } : null,
  };
  if (node.fill !== "none") style.fill = node.fill;
  if (node.type === "text" || node.type === "icon") {
    style.text = { textColor: node.textColor };
    if (node.type === "text") {
      Object.assign(style.text, {
        fontSize: node.fontSize,
        fontWeight: node.fontWeight,
        align: node.align,
        ...(node.fontFamily ? { fontFamily: node.fontFamily } : {}),
        ...(node.lineHeight !== undefined ? { lineHeight: node.lineHeight } : {}),
        ...(node.letterSpacing !== undefined ? { letterSpacing: node.letterSpacing } : {}),
      });
    }
  }
  return style;
}

/** Puts a copied style on a layer; text styles only apply to text (color also to icons). */
export function pasteStyle(node: DesignNode, style: NodeStyle): void {
  if (style.fill !== undefined) node.fill = style.fill;
  if (style.radius !== undefined) node.radius = style.radius;
  if (style.opacity !== undefined) node.opacity = style.opacity;
  if ("border" in style) node.border = style.border ? { ...style.border } : null;
  if ("shadow" in style) {
    if (style.shadow) node.shadow = { ...style.shadow };
    else delete node.shadow;
  }
  if (!style.text) return;
  if (node.type === "icon" && style.text.textColor) node.textColor = style.text.textColor;
  if (node.type !== "text") return;
  if (style.text.fontSize !== undefined) node.fontSize = style.text.fontSize;
  if (style.text.fontWeight !== undefined) node.fontWeight = style.text.fontWeight;
  if (style.text.textColor) node.textColor = style.text.textColor;
  if (style.text.align) node.align = style.text.align;
  if (style.text.fontFamily !== undefined) node.fontFamily = style.text.fontFamily;
  if (style.text.lineHeight !== undefined) node.lineHeight = style.text.lineHeight;
  if (style.text.letterSpacing !== undefined) node.letterSpacing = style.text.letterSpacing;
}
