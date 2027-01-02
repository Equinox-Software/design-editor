// The theme of a design for any app: CSS custom properties and JSON.

import { rounded } from "./names.ts";
import type { DesignTheme } from "./design-theme.ts";

export const rem = (px: number): string => `${Math.round((px / 16) * 10_000) / 10_000}rem`;
export const commentText = (text: string): string => text.replace(/\s+/g, " ").replaceAll("*/", "* /");

/** Lines of CSS declarations in groups, with an empty line between them. */
export function cssBlock(selector: string, groups: string[][]): string {
  const body = groups
    .filter((lines) => lines.length > 0)
    .map((lines) => lines.map((line) => `  ${line}`).join("\n"))
    .join("\n\n");
  return `${selector} {\n${body}\n}`;
}

export function cssTheme(theme: DesignTheme): string {
  const { colors, fontFamily, radius } = theme;
  const keyOf = new Map(colors.map(({ token, key }) => [token, key]));
  const block = cssBlock(":root", [
    [`color-scheme: ${theme.mode};`],
    colors.map(({ key, value, source }) => `--color-${key}: ${source === undefined ? value : `var(--color-${keyOf.get(source)})`};`),
    [
      ...(fontFamily ? [`--font-family: ${fontFamily};`] : []),
      ...theme.textStyles.flatMap(({ role, size, weight, lineHeight }) => [
        `--text-${role}: ${rem(size)};`,
        `--text-${role}-weight: ${weight};`,
        `--text-${role}-line-height: ${rounded(lineHeight)};`,
      ]),
    ],
    Object.entries(radius).map(([kind, px]) => `--radius-${kind}: ${rem(px)};`),
  ]);
  return `/* ${commentText(theme.name)}: colors, typography and corners of the design */\n${block}\n`;
}

/** Sizes are in px, colors as in the design with references resolved. */
export function jsonTheme({ name, mode, colors, fontFamily, textStyles, radius }: DesignTheme): string {
  const theme = {
    name,
    mode,
    colors: Object.fromEntries(colors.map(({ token, value }) => [token, value])),
    typography: {
      ...(fontFamily ? { fontFamily } : {}),
      ...Object.fromEntries(
        textStyles.map(({ role, size, weight, lineHeight }) => [role, { fontSize: size, fontWeight: weight, lineHeight: rounded(lineHeight) }]),
      ),
    },
    radius,
  };
  return `${JSON.stringify(theme, null, 2)}\n`;
}
