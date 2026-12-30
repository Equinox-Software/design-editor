// Reads values of a capture. The page may be a stranger's, so each one is
// checked and kept within limits.

import type { BoxShadow } from "../../../core/design/model.ts";
import { IMAGE_URL } from "../../../core/design/image-embed.ts";

const MAX_PICTURE = 400_000;

export const numberIn = (value: unknown, min: number, max: number, fallback = 0): number =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

export const textIn = (value: unknown, fallback: string, max = 5000): string => (typeof value === "string" ? value.slice(0, max) : fallback);

export const colorIn = (value: unknown, fallback: string): string => (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback);

export const pictureIn = (value: unknown): string | null => (typeof value === "string" && value.length <= MAX_PICTURE && IMAGE_URL.test(value) ? value : null);

export function shadowIn(value: unknown): BoxShadow | null {
  if (!value || typeof value !== "object") return null;
  const { x, y, blur, spread, color } = value as Partial<Record<keyof BoxShadow, unknown>>;
  if (typeof color !== "string" || !/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(color)) return null;
  return {
    x: numberIn(x, -1000, 1000),
    y: numberIn(y, -1000, 1000),
    blur: numberIn(blur, 0, 1000),
    spread: numberIn(spread, -1000, 1000),
    color: color.toUpperCase(),
  };
}
