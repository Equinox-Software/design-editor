// Colors derived from others.

import type { RenderContext } from "../context.ts";
import type { BoxStyle } from "../style/box-style.ts";
import { resolveThemeColor } from "../theme.ts";

export function backgroundTint(color: string, amount: number): string {
  const hex = color.match(/^#([0-9a-f]{6})$/i);
  if (!hex) return color;
  const channels = [0, 2, 4].map((offset) => Number.parseInt(hex[1].slice(offset, offset + 2), 16));
  const blended = channels.map((channel) => Math.round(channel + (255 - channel) * (1 - amount)));
  return `#${blended
    .map((channel) => channel.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
}

export function classColorIntent(style: BoxStyle, ctx: RenderContext): string | undefined {
  for (const token of style.classes) {
    const match = token.match(/^(?:btn|alert|badge|bg|text|border)-(primary|secondary|accent|neutral|info|success|warning|error|danger)$/);
    if (match) return resolveThemeColor(match[1], ctx);
    if (token === "btn-ghost") return undefined;
  }
  return undefined;
}
