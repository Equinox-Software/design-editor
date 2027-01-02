// Tools that turn a design into something else: pictures and texts.

import type { DesignDoc } from "../src/core/design/model.ts";
import { renderMockImage } from "../src/exchange/image/export-image.ts";
import { renderScreenPng } from "../src/exchange/raster/raster.ts";
import { loadIcons } from "../workspace/icons.ts";
import { expandHome } from "../workspace/paths.ts";
import { boolArg, numberArg, optionalText } from "./args.ts";
import { loadDesign } from "./design-source.ts";
import { type Args, DESIGN_INPUT, type Tool, type ToolOutput } from "./tool.ts";
import { exportI18n } from "../src/core/texts/message-files.ts";
import { mockFramesFor } from "../src/exchange/image/mock-sheet.ts";
import { base64Png } from "../src/exchange/raster/png.ts";

/**
 * SVG of the screens: all states side by side with their titles, or one state.
 */
export function exportMockImage(doc: DesignDoc, options: { screen?: string; state?: string; titles?: boolean } = {}): string {
  const frames = mockFramesFor(doc, options);
  return renderMockImage(doc, frames).svg;
}

async function renderPng(args: Args): Promise<ToolOutput> {
  const doc = await loadDesign(args);
  await loadIcons(doc);
  const result = renderScreenPng(doc, {
    screen: args.screen === undefined || args.screen === "" ? undefined : String(args.screen),
    state: args.state === undefined || args.state === "" ? undefined : String(args.state),
    scale: numberArg(args.scale, 1),
    titles: boolArg(args.titles, false),
    padding: numberArg(args.padding, 0),
    gap: numberArg(args.gap, undefined),
    background: args.background === undefined ? undefined : String(args.background),
  });
  const out = typeof args.out === "string" && args.out.trim() ? expandHome(args.out.trim()) : null;
  if (out) await Bun.write(out, result.png);
  const target = [args.screen ? `screen "${String(args.screen)}"` : "all screens", args.state ? `state "${String(args.state)}"` : ""]
    .filter(Boolean)
    .join(" · ");
  const text = `rendered ${target} · ${result.width}×${result.height} px · ${result.frameCount} frame(s)${out ? ` · ${out}` : ""}`;
  return { text, image: { data: base64Png(result.png), mimeType: "image/png" } };
}

export const mockExport: Tool = {
  name: "mock_export",
  description: "Screens as one SVG, the states of a screen side by side.",
  shorter: "Pass `screen` or `state`, look at render_png, or write a file with `slate render <file> --svg --out <file>`.",
  isWhole: true,
  inputSchema: {
    type: "object",
    properties: {
      ...DESIGN_INPUT,
      screen: { type: "string", description: "Screen id; every screen when left out." },
      state: { type: "string", description: "Only this state of the screen." },
      titles: { type: "boolean", description: "Default true." },
    },
  },
  run: async (args) => {
    const doc = await loadDesign(args);
    await loadIcons(doc);
    return exportMockImage(doc, {
      screen: optionalText(args.screen),
      state: optionalText(args.state),
      titles: args.titles === undefined ? undefined : boolArg(args.titles),
    });
  },
};

export const pngExport: Tool = {
  name: "render_png",
  description: "Screens as a PNG image, to look at the result.",
  inputSchema: {
    type: "object",
    properties: {
      ...DESIGN_INPUT,
      screen: { type: "string", description: "Screen id; every screen when left out." },
      state: { type: "string", description: "Only this state of the screen." },
      scale: { type: "number", description: "1 to 4 (default 1)." },
      titles: { type: "boolean" },
      padding: { type: "number" },
      gap: { type: "number" },
      background: { type: "string" },
      out: { type: "string", description: "Path of a file to write it to as well." },
    },
  },
  run: renderPng,
};

export const i18nExport: Tool = {
  name: "i18n_export",
  description: "The texts in one language by key, as messages.json (React) or messages.properties (Java/Tabris).",
  shorter: "Write files with `slate convert <file> --to react --out <folder>`.",
  isWhole: true,
  inputSchema: {
    type: "object",
    properties: {
      ...DESIGN_INPUT,
      format: { type: "string", enum: ["json", "properties"] },
      language: { type: "string", description: "Such as de; the one of the design when left out." },
    },
  },
  run: async (args) => exportI18n(await loadDesign(args), String(args.format ?? "json"), optionalText(args.language)),
};
