// The typography of a design: its texts, sorted into the styles a theme knows.

import type { DesignNode } from "../../core/design/model.ts";
import { DEFAULT_LINE_HEIGHT } from "../../core/design/text-metrics.ts";

export type TextRole = "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "subtitle1" | "subtitle2" | "body1" | "body2" | "caption";

export interface TextStyle {
  role: TextRole;
  size: number;
  weight: number;
  lineHeight: number;
}

type UsedStyle = Omit<TextStyle, "role"> & { count: number };

const HEADINGS: TextRole[] = ["h1", "h2", "h3", "h4", "h5", "h6"];
const MEDIUM = 500;
const BOLD = 600;

/** The styles in use, the most frequent first. */
function usedStyles(texts: readonly DesignNode[]): UsedStyle[] {
  const used = new Map<string, UsedStyle>();
  for (const { fontSize: size, fontWeight: weight, lineHeight = DEFAULT_LINE_HEIGHT } of texts) {
    const key = `${size} ${weight}`;
    const style = used.get(key);
    if (style) style.count += 1;
    else used.set(key, { size, weight, lineHeight, count: 1 });
  }
  return [...used.values()].sort((a, b) => b.count - a.count || b.size - a.size || a.weight - b.weight);
}

export function textStyles(texts: readonly DesignNode[]): TextStyle[] {
  const used = usedStyles(texts);
  const body = used.find(({ size, weight }) => weight < BOLD && size >= 13 && size <= 18) ?? used.find(({ weight }) => weight < BOLD) ?? used[0];
  if (!body) return [];
  const styles = new Map<TextRole, UsedStyle>([["body1", body]]);
  const isHeading = ({ size, weight }: UsedStyle): boolean => size >= body.size * 1.2 || (size > body.size && weight >= BOLD);
  used
    .filter(isHeading)
    .sort((a, b) => b.size - a.size || b.weight - a.weight)
    .slice(0, HEADINGS.length)
    .forEach((style, at) => styles.set(HEADINGS[at], style));
  const others = used.filter((style) => style !== body && !isHeading(style));
  const smaller = others.filter(({ size, weight }) => weight < MEDIUM && size < body.size);
  const add = (role: TextRole, style: UsedStyle | undefined): void => void (style && styles.set(role, style));
  add(
    "subtitle1",
    others.find(({ size, weight }) => weight >= MEDIUM && size >= body.size),
  );
  add(
    "subtitle2",
    others.find(({ size, weight }) => weight >= MEDIUM && size < body.size),
  );
  const [body2, caption] = smaller.slice(0, 2).sort((a, b) => b.size - a.size);
  add("body2", body2);
  add("caption", caption);
  const order: TextRole[] = [...HEADINGS, "subtitle1", "subtitle2", "body1", "body2", "caption"];
  return order.flatMap((role) => {
    const style = styles.get(role);
    return style ? [{ role, size: style.size, weight: style.weight, lineHeight: style.lineHeight }] : [];
  });
}

/** The style a text uses: the same one, else one of its size that is about as bold, else that of plain text. */
export function styleFor(styles: readonly TextStyle[], { fontSize, fontWeight }: DesignNode): TextRole {
  const similar = styles.filter(({ size, weight }) => size === fontSize && weight >= BOLD === fontWeight >= BOLD);
  return (similar.find(({ weight }) => weight === fontWeight) ?? similar[0])?.role ?? "body1";
}
