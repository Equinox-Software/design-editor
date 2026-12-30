// Tools that turn a design into something else: pictures, texts and a report of its problems.

import { designChecks } from "../src/core/checks/checks.ts";
import type { DesignDoc } from "../src/core/design/model.ts";
import { renderMockImage } from "../src/exchange/image/export-image.ts";
import { renderScreenPng } from "../src/exchange/raster/raster.ts";
import { loadIcons } from "../workspace/icons.ts";
import { expandHome } from "../workspace/paths.ts";
import { boolArg, numberArg, optionalText } from "./args.ts";
import { loadDesign } from "./design-source.ts";
import { type Args, DESIGN_INPUT, type Tool, type ToolOutput } from "./tool.ts";
import { formatChecks } from "../src/core/checks/findings.ts";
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
  description:
    "Export screens as an SVG image: every state of a screen is drawn next to each other with a title per state, or pass `state` for one. Returns SVG text you can save as .svg or rasterize to PNG. Use it to show a mock in docs or a PR, or to check how the states look side by side.",
  inputSchema: {
    type: "object",
    properties: {
      ...DESIGN_INPUT,
      screen: { type: "string", description: "Screen id (from flow_overview); every screen when omitted." },
      state: { type: "string", description: "Only this state of the screen." },
      titles: { type: "boolean", description: "Caption each frame (default true)." },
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

export const checksRun: Tool = {
  name: "checks_run",
  description:
    "Run the editor's design checks on the design (contrast, cut-off text, small targets, viewport layouts, missing tokens, flow and library issues) and report errors and warnings. Return text or a JSON array.",
  inputSchema: {
    type: "object",
    properties: {
      ...DESIGN_INPUT,
      format: { type: "string", enum: ["text", "json"], description: "Report format (default text)." },
    },
  },
  run: async (args) => formatChecks(designChecks(await loadDesign(args)), { json: args.format === "json", ids: true }),
};

export const pngExport: Tool = {
  name: "render_png",
  description:
    "Render a screen, a state or the whole design to a PNG image (returned as MCP image content and optionally saved with `out`). Uses the same mock sheet layout as mock_export; defaults to no title and no padding.",
  inputSchema: {
    type: "object",
    properties: {
      ...DESIGN_INPUT,
      screen: { type: "string", description: "Screen id; every screen when omitted." },
      state: { type: "string", description: "Only this state of the screen." },
      scale: { type: "number", description: "Integer scale 1-4 (default 1)." },
      titles: { type: "boolean", description: "Caption each frame (default false)." },
      padding: { type: "number", description: "Outer padding in px (default 0)." },
      gap: { type: "number", description: "Gap between frames in px." },
      background: { type: "string", description: "Canvas background color." },
      out: { type: "string", description: "Optional file path to write the PNG to as well." },
    },
  },
  run: renderPng,
};

export const i18nExport: Tool = {
  name: "i18n_export",
  description:
    "Export the texts of the design in one language, by message key, as messages.json for React or messages.properties for Java/Tabris. Returns the file content.",
  inputSchema: {
    type: "object",
    properties: {
      ...DESIGN_INPUT,
      format: { type: "string", enum: ["json", "properties"], description: "Output format (default json)." },
      language: { type: "string", description: "Language such as de; the one the design is written in when left out." },
    },
  },
  run: async (args) => exportI18n(await loadDesign(args), String(args.format ?? "json"), optionalText(args.language)),
};
