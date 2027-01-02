// A design as code for the web: its theme for CSS, MUI and daisyUI, and its screens built with them.

import type { DesignDoc, DesignNode } from "../../core/design/model.ts";
import { findNode } from "../../core/design/tree.ts";
import { screenIdOf, screenStateOf } from "../../core/flow/screens.ts";
import { daisyScreens } from "./daisyui-screen.ts";
import { daisyTheme } from "./daisyui-theme.ts";
import { type DesignTheme, readTheme } from "./design-theme.ts";
import { muiScreens } from "./mui-screen.ts";
import { muiTheme } from "./mui-theme.ts";
import { kebabCase } from "./names.ts";
import { cssTheme, jsonTheme } from "./theme-text.ts";

/** What to write: one layer, the screens with a name (in one state), or all screens. A theme is always that of the whole design. */
export interface Selection {
  layer?: string;
  screen?: string;
  state?: string;
}

export interface ExportedCode {
  /** A name for the file, such as "shop-flow.theme.ts". */
  fileName: string;
  text: string;
}

interface Format {
  ending: string;
  /** Themes need no screens. */
  isTheme: boolean;
  write(doc: DesignDoc, theme: DesignTheme, nodes: DesignNode[]): string;
}

const FORMATS = {
  css: { ending: ".css", isTheme: true, write: (_doc, theme) => cssTheme(theme) },
  json: { ending: ".tokens.json", isTheme: true, write: (_doc, theme) => jsonTheme(theme) },
  "mui-theme": { ending: ".theme.ts", isTheme: true, write: (_doc, theme) => muiTheme(theme) },
  "daisyui-theme": { ending: ".theme.css", isTheme: true, write: (_doc, theme) => daisyTheme(theme) },
  react: { ending: ".tsx", isTheme: false, write: muiScreens },
  daisyui: { ending: ".html", isTheme: false, write: daisyScreens },
} satisfies Record<string, Format>;

export type CodeFormat = keyof typeof FORMATS;
export const CODE_FORMATS = Object.keys(FORMATS) as CodeFormat[];
export const isCodeFormat = (value: unknown): value is CodeFormat => CODE_FORMATS.some((format) => format === value);

/** The layers a format writes for a selection; none for a theme. */
export function selectedLayers(doc: DesignDoc, format: CodeFormat, { layer, screen, state }: Selection): DesignNode[] {
  if (FORMATS[format].isTheme) return [];
  if (layer !== undefined) {
    const node = findNode(doc.root, layer);
    if (!node) throw new Error(`no layer with id ${layer}`);
    return [node];
  }
  const frames = doc.root.filter((node) => node.type === "frame" && node.visible);
  const found = frames.filter((frame) => (screen === undefined || screenIdOf(frame) === screen) && (state === undefined || screenStateOf(frame) === state));
  if (found.length > 0) return found;
  const names = [...new Set(frames.map(screenIdOf))].join(", ");
  const wanted = [screen === undefined ? "" : ` "${screen}"`, state === undefined ? "" : ` in state "${state}"`].join("");
  throw new Error(names ? `no screen${wanted}; there are ${names}` : "the design has no screens");
}

/** The same design and selection give the same text. */
export function exportCode(doc: DesignDoc, format: CodeFormat, selection: Selection = {}): ExportedCode {
  const { ending, write }: Format = FORMATS[format];
  const nodes = selectedLayers(doc, format, selection);
  const name = nodes.length === 1 ? nodes[0].name : doc.name;
  return { fileName: `${kebabCase(name) || "design"}${ending}`, text: write(doc, readTheme(doc), nodes) };
}
