// Which screens an exported picture shows, and where each goes on it.

import type { Look } from "../../core/components/looks.ts";
import { type TextWidth, estimateTextWidth } from "../../core/design/text-metrics.ts";
import { type LayoutEntry, computeLayout } from "../../core/geometry/layout.ts";
import type { DesignDoc } from "../../core/design/model.ts";
import { readFlow } from "../../core/flow/flow.ts";

export interface MockFrameRef {
  /** Root frame to draw - a screen or one state of it. */
  frameId: string;
  /** Caption above the frame. Sheets with several frames should title each. */
  title?: string;
}

export interface MockImageOptions {
  /** Space between frames (default 32). */
  gap?: number;
  /** Outer padding (default 24). */
  padding?: number;
  /** Canvas background (default a light neutral). */
  background?: string;
  /** Caption color (default near-black). */
  titleColor?: string;
  /** Caption size in px (default 13). */
  titleFontSize?: number;
  /** Space between a caption and its frame (default 8). */
  titleGap?: number;
  /** UI library whose component look the layers are drawn in. */
  look?: Look;
  /** Measures text; estimated where there is no browser to ask. */
  textWidth?: TextWidth;
  /** The design's resolved layout, when it is known already. */
  layout?: Map<string, LayoutEntry>;
  /** Numbered marks at points of the canvas. */
  pins?: MockPin[];
}

export interface MockPin {
  x: number;
  y: number;
  label: string;
  isMuted?: boolean;
}

export interface MockSheetColumn {
  entry: LayoutEntry;
  title?: string;
  titleHeight: number;
  width: number;
}

export interface MockSheetLayout {
  layout: Map<string, LayoutEntry>;
  columns: MockSheetColumn[];
  width: number;
  height: number;
  padding: number;
  gap: number;
  background: string;
  titleColor: string;
  titleFontSize: number;
  titleGap: number;
}

/** Shared sheet geometry for SVG and PNG exports: frames side by side, each under its title. */
export function mockSheetLayout(doc: DesignDoc, frames: MockFrameRef[], options: MockImageOptions = {}): MockSheetLayout {
  const gap = options.gap ?? 32;
  const padding = options.padding ?? 24;
  const background = options.background ?? "#F4F5F7";
  const titleColor = options.titleColor ?? "#1A1C22";
  const titleFontSize = options.titleFontSize ?? 13;
  const titleGap = options.titleGap ?? 8;
  const layout = options.layout ?? computeLayout(doc);
  const columns = frames.flatMap((ref) => {
    const entry = layout.get(ref.frameId);
    if (!entry || entry.node.type !== "frame") return [];
    const titleHeight = ref.title ? titleFontSize + titleGap : 0;
    const width = Math.max(entry.w, ref.title ? estimateTextWidth(ref.title, titleFontSize, 600) : 0);
    return [{ entry, title: ref.title, titleHeight, width }];
  });
  const contentWidth = columns.reduce((sum, column) => sum + column.width, 0) + gap * Math.max(0, columns.length - 1);
  const contentHeight = columns.reduce((max, column) => Math.max(max, column.titleHeight + column.entry.h), 0);
  return {
    layout,
    columns,
    width: Math.max(1, padding * 2 + contentWidth),
    height: Math.max(1, padding * 2 + contentHeight),
    padding,
    gap,
    background,
    titleColor,
    titleFontSize,
    titleGap,
  };
}

export interface MockScreenOptions {
  screen?: string;
  state?: string;
  titles?: boolean;
}

/** Picks the frames of a screen or state for a mock export, with readable errors. */
export function mockFramesFor(doc: DesignDoc, options: MockScreenOptions = {}, defaultTitles = true): MockFrameRef[] {
  const report = readFlow(doc);
  const screens = options.screen ? report.screens.filter((screen) => screen.id === options.screen) : report.screens;
  if (screens.length === 0) {
    throw new Error(`no screen "${options.screen}" (have: ${report.screens.map((screen) => screen.id).join(", ") || "none"})`);
  }
  const titles = options.titles ?? defaultTitles;
  const frames = screens.flatMap((screen) =>
    screen.states
      .filter((state) => !options.state || state.name === options.state)
      .flatMap((state) =>
        state.frameIds.map((frameId, index) => ({
          frameId,
          title: !titles
            ? undefined
            : `${screens.length > 1 || screen.states.length > 1 ? `${screen.id} · ` : ""}${state.name}${state.frameIds.length > 1 ? ` ${index + 1}` : ""}`,
        })),
      ),
  );
  if (frames.length === 0) {
    throw new Error(`screen "${screens[0].id}" has no state "${options.state}" (have: ${screens[0].states.map((state) => state.name).join(", ")})`);
  }
  return frames;
}
