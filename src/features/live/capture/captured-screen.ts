// Builds a screen from a captured page.

import { createNode, type DesignDoc, type DesignNode } from "../../../core/design/model.ts";
import { estimateTextWidth } from "../../../core/design/text-metrics.ts";
import type { CapturedLayer, PageCapture } from "../../../shared/live-protocol.ts";
import { MAX_HEIGHT, MAX_LAYERS } from "../page/capture/limits.ts";
import { colorIn, numberIn, pictureIn, shadowIn, textIn } from "./checked-values.ts";

export interface CapturedScreen {
  screen: DesignNode;
  /** Pictures its layers use, by name. */
  images: Record<string, string>;
}

type UntrustedLayer = Partial<CapturedLayer>;
type LayerBase = Partial<DesignNode> & Pick<DesignNode, "x" | "y" | "w" | "h">;

const FARTHEST = 20_000;

const roundedTo = (value: number, digits: number): number => Math.round(value * 10 ** digits) / 10 ** digits;

/** What every kind of layer has. */
function baseOf(layer: UntrustedLayer): LayerBase {
  const selector = textIn(layer.selector, "", 300).trim();
  const shadow = shadowIn(layer.shadow);
  return {
    x: Math.round(numberIn(layer.x, -FARTHEST, FARTHEST)),
    y: Math.round(numberIn(layer.y, -FARTHEST, FARTHEST)),
    w: Math.max(1, Math.round(numberIn(layer.w, 0, FARTHEST))),
    h: Math.max(1, Math.round(numberIn(layer.h, 0, FARTHEST))),
    name: textIn(layer.name, "", 60) || "Layer",
    opacity: numberIn(layer.opacity, 0, 1, 1),
    ...(selector ? { selector } : {}),
    ...(shadow ? { shadow } : {}),
  };
}

function buildText(layer: UntrustedLayer, base: LayerBase): DesignNode {
  const text = textIn(layer.text, "");
  const align = layer.align === "center" || layer.align === "right" ? layer.align : "left";
  const fontSize = Math.round(numberIn(layer.fontSize, 1, 400, 16));
  const fontWeight = numberIn(layer.fontWeight, 100, 900, 400);
  const letterSpacing = numberIn(layer.letterSpacing, -20, 100);
  const lineHeight = numberIn(layer.lineHeight, 0, 10);
  // Fonts differ a little between the page and the canvas; a line must not wrap because of it.
  const isLine = base.h < fontSize * 2;
  const extra = isLine ? Math.ceil(Math.max(base.w * 0.08, estimateTextWidth(text, fontSize, fontWeight, letterSpacing) - base.w)) + 2 : 0;
  const before = { left: 0, center: Math.floor(extra / 2), right: extra }[align];
  return createNode("text", {
    ...base,
    x: base.x - before,
    w: base.w + extra,
    text,
    fontSize,
    fontWeight,
    ...(lineHeight ? { lineHeight: roundedTo(lineHeight, 2) } : {}),
    ...(letterSpacing ? { letterSpacing: roundedTo(letterSpacing, 2) } : {}),
    textColor: colorIn(layer.color, "#1A1C22"),
    align,
  });
}

const borderOf = ({ border }: UntrustedLayer): DesignNode["border"] =>
  border && typeof border === "object" ? { color: colorIn(border.color, "#C4C4C4"), width: Math.max(1, Math.round(numberIn(border.width, 0, 100, 1))) } : null;

/** Collects pictures under names the design does not use for others. */
function createImageNames(doc: DesignDoc): { images: Record<string, string>; nameFor(url: string): string } {
  const images: Record<string, string> = {};
  const names = new Map<string, string>();
  return {
    images,
    nameFor(url) {
      let name = names.get(url);
      for (let index = names.size + 1; !name || (images[name] ?? doc.images?.[name] ?? url) !== url; index += 1) name = `capture-${index}`;
      names.set(url, name);
      images[name] = url;
      return name;
    },
  };
}

/** Builds a screen from a capture; `null` when the message is not one. */
export function screenFromCapture(data: unknown, doc: DesignDoc): CapturedScreen | null {
  const capture = data as Partial<PageCapture> | null;
  if (!capture || typeof capture !== "object" || !Array.isArray(capture.layers)) return null;
  const { images, nameFor } = createImageNames(doc);
  let count = 0;

  const build = (raw: unknown): DesignNode[] => {
    const layer = raw as UntrustedLayer | null;
    if (!layer || typeof layer !== "object" || (count += 1) > MAX_LAYERS * 2) return [];
    const base = baseOf(layer);
    if (layer.kind === "text") return [buildText(layer, base)];
    const children = Array.isArray(layer.children) ? layer.children.flatMap(build) : [];
    const look = { ...base, fill: colorIn(layer.fill, "none"), radius: Math.round(numberIn(layer.radius, 0, 2000)), border: borderOf(layer) };
    const url = layer.kind === "image" ? pictureIn(layer.url) : null;
    if (url) return [createNode("rect", { ...look, image: nameFor(url) })];
    return [createNode(children.length > 0 ? "frame" : "rect", { ...look, children })];
  };

  const liveUrl = textIn(capture.url, "", 500).trim();
  const screen = createNode("frame", {
    name: textIn(capture.title, "", 60).trim() || "Captured page",
    w: Math.round(numberIn(capture.width, 100, 10000, 1280)),
    h: Math.round(numberIn(capture.height, 100, MAX_HEIGHT, 800)),
    fill: colorIn(capture.background, "#FFFFFF"),
    radius: 0,
    selector: "body",
    ...(liveUrl ? { liveUrl } : {}),
    children: capture.layers.flatMap(build),
  });
  return { screen, images };
}
