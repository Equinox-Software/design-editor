// The theme of a design for MUI, and how the code of a screen names its colors.

import { colorWithRole, type DesignTheme } from "./design-theme.ts";
import { type JsValue, jsCode } from "./js-code.ts";
import { rounded } from "./names.ts";
import type { ColorRole, ThemeColor } from "./theme-colors.ts";
import { commentText, rem } from "./theme-text.ts";

/** The colors MUI has a palette entry with `main` and `contrastText` for. */
const MUI_FAMILIES = ["primary", "secondary", "error", "warning", "info", "success"] as const;
export type MuiColor = (typeof MUI_FAMILIES)[number];

const PLACES: Partial<Record<ColorRole, string>> = {
  background: "background.default",
  surface: "background.paper",
  text: "text.primary",
  muted: "text.secondary",
  line: "divider",
};

/** Where the palette holds a color, for `sx`: "primary.main", or "tokens.sun" for one MUI has no place for. */
export function muiPath(theme: DesignTheme, { role, property }: ThemeColor): string {
  const own = `tokens.${property}`;
  if (!role) return own;
  const family = MUI_FAMILIES.find((name) => role === name || role === `on-${name}`);
  if (!family) return PLACES[role] ?? own;
  if (role === family) return `${family}.main`;
  return colorWithRole(theme, family) ? `${family}.contrastText` : own;
}

export const muiFamily = (role: ColorRole | undefined): MuiColor | null => MUI_FAMILIES.find((name) => name === role) ?? null;

function paletteOf(theme: DesignTheme): Record<string, JsValue> {
  const palette: Record<string, Record<string, JsValue> | string> = { mode: theme.mode };
  const order = [...MUI_FAMILIES, "background", "text", "divider", "tokens"];
  const places = theme.colors
    .map((color) => ({ color, path: muiPath(theme, color).split(".") }))
    .sort((a, b) => order.indexOf(a.path[0]) - order.indexOf(b.path[0]) || Number(b.path[1] === "main") - Number(a.path[1] === "main"));
  for (const {
    color: { value },
    path: [group, name],
  } of places) {
    if (name === undefined) palette[group] = value;
    else palette[group] = { ...(typeof palette[group] === "object" ? palette[group] : {}), [name]: value };
  }
  return palette;
}

function typographyOf({ fontFamily, textStyles, buttonWeight }: DesignTheme): Record<string, JsValue> {
  return {
    ...(fontFamily ? { fontFamily } : {}),
    ...Object.fromEntries(
      textStyles.map(({ role, size, weight, lineHeight }) => [role, { fontSize: rem(size), fontWeight: weight, lineHeight: rounded(lineHeight) }]),
    ),
    button: { ...(buttonWeight === null ? {} : { fontWeight: buttonWeight }), textTransform: "none" },
  };
}

/** Corners that MUI rounds the same everywhere unless a component says otherwise. */
export const muiRadius = ({ radius }: DesignTheme): number | undefined => radius.field ?? radius.box;

const AUGMENTATION = `declare module "@mui/material/styles" {
  interface Palette {
    tokens: Record<string, string>;
  }
  interface PaletteOptions {
    tokens?: Record<string, string>;
  }
}`;

export function muiTheme(theme: DesignTheme): string {
  const corner = muiRadius(theme);
  const { box } = theme.radius;
  const palette = paletteOf(theme);
  const options: JsValue = {
    palette,
    typography: typographyOf(theme),
    ...(corner === undefined ? {} : { shape: { borderRadius: corner } }),
    ...(box === undefined || box === corner ? {} : { components: { MuiCard: { styleOverrides: { root: { borderRadius: box } } } } }),
  };
  const sections = [
    'import { createTheme } from "@mui/material/styles";',
    ...(palette.tokens === undefined ? [] : [AUGMENTATION]),
    `/** ${commentText(theme.name)}: colors, typography and corners of the design. */\nexport const theme = createTheme(${jsCode(options, "", 35)});`,
  ];
  return `${sections.join("\n\n")}\n`;
}
