// What drawing a layer as SVG needs beside the layer.

import type { Look } from "../../core/components/looks.ts";
import type { DesignDoc } from "../../core/design/model.ts";
import type { TextWidth } from "../../core/design/text-metrics.ts";
import { resolveColor } from "../../core/design/tokens.ts";
import type { LayoutEntry } from "../../core/geometry/layout.ts";
import { escapeXml } from "./xml.ts";

export interface RenderContext {
  doc: DesignDoc;
  layout: Map<string, LayoutEntry>;
  defs: string[];
  look: Look;
  textWidth: TextWidth;
}

/** Adds a definition and returns the reference to it. */
export function define(ctx: RenderContext, kind: string, markup: (id: string) => string): string {
  const id = `${kind}-${ctx.defs.length}`;
  ctx.defs.push(markup(id));
  return `url(#${id})`;
}

/** A color of the design as the value of an attribute. */
export const colorOf = (ctx: RenderContext, value: string): string => escapeXml(resolveColor(ctx.doc, value));
