// `slate render`: draws a design as PNG or SVG.

import { writeFile } from "node:fs/promises";
import type { DesignDoc } from "../src/core/design/model.ts";
import { renderMockImage } from "../src/exchange/image/export-image.ts";
import { renderScreenPng } from "../src/exchange/raster/raster.ts";
import { loadIcons } from "../workspace/icons.ts";
import { type Command, loadDesign, pathIn } from "./command.ts";
import { type Options, parseOptions } from "./options.ts";
import { mockFramesFor } from "../src/exchange/image/mock-sheet.ts";

interface Drawing {
  screen?: string;
  state?: string;
  titles: boolean;
  scale: number;
  padding: number;
  gap?: number;
  background?: string;
}

function drawingOf({ values, flags }: Options): Drawing {
  const scale = Number(values.get("scale") ?? "1");
  const padding = Number(values.get("padding") ?? "0");
  const gap = values.has("gap") ? Number(values.get("gap")) : undefined;
  const background = values.get("background");
  if (!Number.isFinite(scale) || scale < 1) throw new Error("--scale must be a positive number");
  if (!Number.isFinite(padding) || padding < 0) throw new Error("--padding must be at least 0");
  if (gap !== undefined && (!Number.isFinite(gap) || gap < 0)) throw new Error("--gap must be at least 0");
  return {
    screen: values.get("screen"),
    state: values.get("state"),
    titles: flags.has("titles"),
    scale,
    padding,
    ...(gap === undefined ? {} : { gap }),
    ...(background ? { background } : {}),
  };
}

/** The picture, and what the terminal says about it. */
function draw(doc: DesignDoc, drawing: Drawing, isSvg: boolean): { data: string | Uint8Array; facts: string } {
  if (isSvg) {
    const { scale: _scale, screen, state, titles, ...sheet } = drawing;
    const { svg, width, height } = renderMockImage(doc, mockFramesFor(doc, { screen, state, titles }, false), sheet);
    return { data: svg, facts: `${width}×${height} px` };
  }
  const { png, width, height, frameCount } = renderScreenPng(doc, drawing);
  return { data: png, facts: `${width}×${height} px · ${frameCount} frame(s)` };
}

const slug = (text: string): string => text.replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "") || "design";

export const render: Command = {
  usage: `  slate render <file.slate> [--screen NAME] [--state NAME] [--scale 2] [--padding N] [--gap N]
               [--titles] [--background #fff] [--svg] [--out FILE|-]`,
  async run(args, shell) {
    const options = parseOptions(args);
    if (options.files.length === 0) throw new Error("render needs a .slate file");
    const doc = await loadDesign(shell, options.files[0]);
    const drawing = drawingOf(options);
    const { screen, state } = drawing;
    const isSvg = options.flags.has("svg");
    const missing = await loadIcons(doc);
    if (missing.length > 0) await shell.warn(`${isSvg ? "Left out" : "Drew placeholders for"} icons that do not come with Slate: ${missing.join(", ")}\n`);
    const { data, facts } = draw(doc, drawing, isSvg);
    const name = screen ? `${doc.name}-${screen}${state ? `-${state}` : ""}` : doc.name;
    const output = options.values.get("out") ?? `${slug(name)}.${isSvg ? "svg" : "png"}`;
    if (output === "-") await shell.print(data);
    else {
      await writeFile(pathIn(shell, output), data);
      const target = [screen ? `screen "${screen}"` : "all screens", state ? `state "${state}"` : ""].filter(Boolean).join(" · ");
      await shell.print(`Rendered ${target} · ${facts} → ${output}\n`);
    }
    return 0;
  },
};
