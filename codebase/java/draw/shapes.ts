// The texts, icons and pictures that pages are drawn with.

import { createNode, type DesignNode } from "../../../src/core/design/model.ts";
import { muiIcon } from "../../../src/core/icons/mui-icons.ts";
import { humanize } from "../../../src/core/jsonforms/schema.ts";
import { PHONE, type Picture, type ScreenSize } from "../widgets.ts";
import type { Box } from "./measure.ts";

export const COLORS = {
  accent: "#039BE5",
  ink: "#000000",
  barInk: "#1C1C1C",
  muted: "#757575",
  line: "#C6C6C6",
  outline: "#8C8C8C",
  image: "#E4E8EC",
  page: "#FFFFFF",
  shade: "#8C8C8C",
};

/** A picture of the codebase, stored in the design under its name. */
export interface StoredPicture {
  name: string;
}

/** What a page needs to know about the app around it. */
export interface AppLook {
  /** Screen of a page class. */
  pages: Map<string, string>;
  /** Colors of the native theme. */
  bar: string;
  button: string;
  /** The app adds entries to the menu of every page. */
  hasMenu: boolean;
  screen: ScreenSize;
  picture(picture: Picture): StoredPicture | null;
}

export const DEFAULT_LOOK = { bar: "#C6C6C6", button: "#646464", hasMenu: false, screen: PHONE };

export const round = (value: number): number => Math.round(value);

export function text(value: string, box: Box, style: Partial<DesignNode>): DesignNode {
  return createNode("text", {
    name: value || "Text",
    text: value,
    x: round(box.x),
    y: round(box.y),
    w: round(box.w),
    h: round(box.h),
    fill: "none",
    radius: 0,
    ...style,
  });
}

export function icon(name: string, box: Box, textColor: string): DesignNode {
  return createNode("icon", { name: humanize(name), x: round(box.x), y: round(box.y), w: box.w, h: box.h, icon: muiIcon(name), textColor });
}

/** The real picture where the code names one, else a gray box in its place. */
export function picture(name: string, box: Box, source: Picture | null, look: AppLook): DesignNode {
  const stored = source && look.picture(source);
  if (stored) return createNode("rect", { name, x: box.x, y: box.y, w: box.w, h: box.h, fill: "none", radius: 0, image: stored.name });
  const size = Math.min(48, box.w * 0.4, box.h * 0.4);
  const children = size < 16 ? [] : [icon("Image", { x: (box.w - size) / 2, y: (box.h - size) / 2, w: round(size), h: round(size) }, "#A9B3BD")];
  return createNode(children.length > 0 ? "frame" : "rect", {
    name,
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    fill: COLORS.image,
    radius: Math.min(4, box.h / 4),
    children,
  });
}
