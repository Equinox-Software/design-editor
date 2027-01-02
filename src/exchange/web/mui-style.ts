// The `sx` styles of MUI for the places, boxes and texts of a design.

import { type DesignNode, clipsContent, DEVICES, type Device } from "../../core/design/model.ts";
import { DEFAULT_LINE_HEIGHT } from "../../core/design/text-metrics.ts";
import type { Arranged, Flow, Place, Side } from "./arrange.ts";
import { type Colors, type DesignTheme, safeFontFamily } from "./design-theme.ts";
import type { JsValue } from "./js-code.ts";
import type { Layer } from "./layer.ts";
import { muiPath } from "./mui-theme.ts";
import { rounded } from "./names.ts";
import type { TextRole } from "./text-styles.ts";
import { rem } from "./theme-text.ts";

export type Sx = Record<string, JsValue | undefined>;

/** Steps of 8 px, as MUI counts gaps and paddings, or px for odd numbers. */
export const spacing = (px: number): JsValue => (px % 2 === 0 ? px / 8 : `${rounded(px)}px`);
/** Numbers up to 1 are shares of the width in `sx`. */
export const length = (px: number): JsValue => (px === 0 || px > 1 ? rounded(px) : `${rounded(px)}px`);

/** Boxes narrower than this fit on every screen. */
const SMALL = 200;

const FLEX: Record<Side | Flow["justify"], string> = { start: "flex-start", center: "center", end: "flex-end", stretch: "stretch", between: "space-between" };

const HIDDEN_ON: Record<Device, string> = {
  phone: "@media (max-width: 599.95px)",
  tablet: "@media (min-width: 600px) and (max-width: 1023.95px)",
  desktop: "@media (min-width: 1024px)",
};

export interface MuiStyles {
  color(value: string): string;
  place(place: Place, node?: DesignNode): Sx;
  flow(arranged: Arranged): Sx;
  paint(layer: Layer): Sx;
  text(node: DesignNode, role: TextRole | undefined): Sx;
}

export const imagePath = (name: string): string => `/images/${encodeURIComponent(name)}`;

function paddingSx({ top, right, bottom, left }: Flow["pad"]): Sx {
  if (top === bottom && left === right) {
    if (top === left) return top ? { p: spacing(top) } : {};
    return { ...(left ? { px: spacing(left) } : {}), ...(top ? { py: spacing(top) } : {}) };
  }
  return {
    ...(top ? { pt: spacing(top) } : {}),
    ...(right ? { pr: spacing(right) } : {}),
    ...(bottom ? { pb: spacing(bottom) } : {}),
    ...(left ? { pl: spacing(left) } : {}),
  };
}

export function muiStyles(theme: DesignTheme, colors: Colors): MuiStyles {
  const color = (value: string): string => {
    const token = colors.token(value);
    return token ? muiPath(theme, token) : colors.value(value);
  };
  /** Palette paths only work for colors of their own, so shadows get the color itself. */
  const shadow = ({ shadow: box }: DesignNode): Sx =>
    box ? { boxShadow: `${box.x}px ${box.y}px ${box.blur}px ${box.spread}px ${colors.value(box.color)}` } : {};
  return {
    color,
    place: ({ width, maxWidth, height, minHeight, grows, keepsWidth, align, marginTop, marginLeft, marginRight, at }, node) => ({
      ...(at ? { position: "absolute", top: length(at.y), left: length(at.x) } : {}),
      ...(grows ? { flex: 1, minWidth: node?.minW ?? 0 } : {}),
      ...(typeof width === "number" ? { width: length(width), ...(keepsWidth ? { flexShrink: 0 } : at || width < SMALL ? {} : { maxWidth: "100%" }) } : {}),
      ...(maxWidth ? { maxWidth: length(maxWidth) } : {}),
      ...(node?.minW && !grows ? { minWidth: length(node.minW) } : {}),
      ...(node?.maxW ? { maxWidth: length(node.maxW) } : {}),
      ...(height === undefined ? {} : { height: length(height) }),
      ...((minHeight ?? node?.minH) ? { minHeight: length((minHeight ?? node?.minH)!) } : {}),
      ...(node?.maxH ? { maxHeight: length(node.maxH) } : {}),
      ...(align ? { alignSelf: FLEX[align] } : {}),
      ...(marginTop ? { mt: spacing(marginTop) } : {}),
      ...(marginLeft === undefined ? {} : { ml: marginLeft === "auto" ? "auto" : spacing(marginLeft) }),
      ...(marginRight ? { mr: spacing(marginRight) } : {}),
      ...Object.fromEntries(DEVICES.filter((device) => node?.hideOn?.includes(device)).map((device) => [HIDDEN_ON[device], { display: "none" }])),
    }),
    flow: ({ flow, parts, minHeight }) => ({
      ...(parts.some(({ place }) => place.at) ? { position: "relative" } : {}),
      ...(flow.column
        ? {
            display: "grid",
            gridTemplateColumns: `repeat(auto-fill, ${flow.column.grows ? `minmax(${flow.column.width}px, 1fr)` : `${flow.column.width}px`})`,
          }
        : {
            ...(flow.wraps ? { flexWrap: "wrap" } : {}),
            ...(flow.align === "stretch" ? {} : { alignItems: FLEX[flow.align] }),
            ...(flow.justify === "start" ? {} : { justifyContent: FLEX[flow.justify] }),
          }),
      ...(flow.gap && parts.length > 1 ? { gap: spacing(flow.gap) } : {}),
      ...paddingSx(flow.pad),
      ...(minHeight ? { minHeight: length(minHeight) } : {}),
    }),
    paint({ node, w, h, children }) {
      const isRound = node.type === "ellipse" || (node.radius > 0 && node.radius >= Math.min(w, h) / 2);
      return {
        ...(node.fill === "none" ? {} : { bgcolor: color(node.fill) }),
        ...(node.image ? { backgroundImage: `url("${imagePath(node.image)}")`, backgroundSize: node.imageFit ?? "cover", backgroundPosition: "center" } : {}),
        ...(node.border ? { border: node.border.width, borderColor: color(node.border.color) } : {}),
        ...(isRound
          ? { borderRadius: w === h || node.type === "ellipse" ? "50%" : "999px" }
          : node.radius
            ? { borderRadius: `${rounded(node.radius)}px` }
            : {}),
        ...shadow(node),
        ...(node.opacity < 1 ? { opacity: node.opacity } : {}),
        ...(children.length > 0 && node.radius > 0 && clipsContent(node) && children.some((child) => child.x < node.radius / 4 && child.node.fill !== "none")
          ? { overflow: "hidden" }
          : {}),
      };
    },
    text(node, role) {
      const style = theme.textStyles.find((candidate) => candidate.role === role);
      const { fontSize, fontWeight, lineHeight = DEFAULT_LINE_HEIGHT, letterSpacing, fontFamily, opacity } = node;
      return {
        ...(fontSize === style?.size ? {} : { fontSize: rem(fontSize) }),
        ...(fontWeight === style?.weight ? {} : { fontWeight }),
        ...(lineHeight === style?.lineHeight ? {} : { lineHeight: rounded(lineHeight) }),
        ...(letterSpacing ? { letterSpacing: `${rounded(letterSpacing)}px` } : {}),
        ...(fontFamily && safeFontFamily(fontFamily) !== theme.fontFamily ? { fontFamily: safeFontFamily(fontFamily) } : {}),
        ...(opacity < 1 ? { opacity } : {}),
      };
    },
  };
}
