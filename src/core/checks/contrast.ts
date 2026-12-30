// Which colors can be read on which, and the closest ones that can.
// Pure data, no DOM.

import { channels, luminance, mix, parseHex } from "../product/theme.ts";

/** A text or icon and the color behind it, as the design writes them: a hex color or an "@token". */
export interface ColorPair {
  color: string;
  backdrop: string;
  /** The least contrast it needs. */
  needed: number;
}

/** Colors this close look like the same color to most people. */
const CLOSE = 0.16;
/** A token may change this much and still be the color it was meant to be. */
const SAME_TOKEN = 0.25;
const SHADE_STEPS = 50;

/** Contrast ratio of two opaque hex colors, or null when one is not a plain hex color. */
export function contrastRatio(a: string, b: string): number | null {
  const [first, second] = [parseHex(a), parseHex(b)];
  if (!first || !second) return null;
  const [light, dark] = [luminance(first), luminance(second)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** How far apart two hex colors are: 0 for the same, 1 for black and white. */
export function colorDistance(a: string, b: string): number {
  const [first, second] = [channels(a), channels(b)];
  return Math.hypot(...first.map((value, index) => value - second[index])) / Math.hypot(255, 255, 255);
}

/** The shades of a color, from the closest to black and white. */
function* shadesOf(color: string): Generator<string> {
  for (let step = 1; step <= SHADE_STEPS; step += 1) for (const end of ["#000000", "#ffffff"]) yield mix(color, end, step / SHADE_STEPS);
}

/** The shade closest to a color that can be read on the backdrop. */
export function readableShade(color: string, backdrop: string, needed: number): string {
  for (const shade of shadesOf(color)) if ((contrastRatio(shade, backdrop) ?? 0) >= needed) return shade;
  return (contrastRatio("#000000", backdrop) ?? 0) >= (contrastRatio("#ffffff", backdrop) ?? 0) ? "#000000" : "#ffffff";
}

/**
 * Colors to use instead, the best first: the closest shade, and the closest
 * token that can be read. A token wins when nobody would see the difference.
 */
export function readableColors(color: string, backdrop: string, needed: number, tokens: Readonly<Record<string, string>>): string[] {
  const shade = readableShade(color, backdrop, needed);
  const [closest] = Object.entries(tokens)
    .filter(([, value]) => (contrastRatio(value, backdrop) ?? 0) >= needed)
    .map(([name, value]) => ({ name, away: colorDistance(color, value) }))
    .sort((a, b) => a.away - b.away);
  if (!closest) return [shade];
  return closest.away - colorDistance(color, shade) <= CLOSE ? [`@${closest.name}`, shade] : [shade, `@${closest.name}`];
}

/** The shade of a token that makes the most pairs readable without making another one unreadable. */
export function readableToken(
  token: string,
  pairs: readonly ColorPair[],
  resolve: (value: string) => string,
): { color: string; fixed: ReadonlySet<ColorPair> } | null {
  const reference = `@${token}`;
  const affected = pairs.filter((pair) => (pair.color === reference) !== (pair.backdrop === reference));
  const passes = (pair: ColorPair, shade?: string): boolean => {
    const valueOf = (value: string): string => (shade && value === reference ? shade : resolve(value));
    const ratio = contrastRatio(valueOf(pair.color), valueOf(pair.backdrop));
    return ratio === null || ratio >= pair.needed;
  };
  const failing = affected.filter((pair) => !passes(pair));
  if (failing.length === 0 || !parseHex(resolve(reference))) return null;
  const passing = affected.filter((pair) => passes(pair));
  let best: { color: string; fixed: ReadonlySet<ColorPair> } | null = null;
  for (const color of shadesOf(resolve(reference))) {
    if (colorDistance(resolve(reference), color) > SAME_TOKEN) continue;
    const fixed = failing.filter((pair) => passes(pair, color));
    if (fixed.length <= (best?.fixed.size ?? 0) || !passing.every((pair) => passes(pair, color))) continue;
    best = { color, fixed: new Set(fixed) };
    if (fixed.length === failing.length) break;
  }
  return best;
}
