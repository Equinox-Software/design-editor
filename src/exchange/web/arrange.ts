// Turns the places of layers into rows and columns, the way a person would build them. Stacks say themselves how they
// flow. In a free frame, a gap that goes from side to side divides it into rows or columns, and each of them again.

import type { StackLayout } from "../../core/design/model.ts";
import { estimateLines, estimateTextWidth } from "../../core/design/text-metrics.ts";
import { type Bounds, bottom, boundsOf, overlaps, right } from "../../core/geometry/box.ts";
import { hugHeight, sizeMode, stackPadding, type Padding } from "../../core/geometry/sizing.ts";
import type { Layer } from "./layer.ts";
import { textOf } from "./placed-node.ts";
import { takesWidth } from "./widget.ts";

export type Side = "start" | "center" | "end" | "stretch";

/** How a part sits in what is around it. Sizes are in px. */
export interface Place {
  width?: number | "fill";
  maxWidth?: number;
  height?: number;
  minHeight?: number;
  /** Takes the room the others leave. */
  grows?: boolean;
  /** Stays as wide when there is less room. */
  keepsWidth?: boolean;
  /** Is as high as the row it stands in. */
  fillsHeight?: boolean;
  /** Across the flow, when it differs from the other parts. */
  align?: Side;
  marginTop?: number;
  marginLeft?: number | "auto";
  marginRight?: number;
  /** Position on top of the others. */
  at?: { x: number; y: number };
}

export interface Flow {
  /** "layers" puts each part at its own position. */
  dir: "row" | "column" | "layers";
  gap: number;
  pad: Padding;
  align: Side;
  justify: "start" | "center" | "end" | "between";
  wraps: boolean;
  /** A wrapping row whose parts all have this width makes a grid. */
  column?: { width: number; grows: boolean };
}

export interface Arranged {
  flow: Flow;
  parts: Part[];
  /** Height of the box when its content alone would not give it. */
  minHeight?: number;
}
export type Part = { place: Place } & ({ layer: Layer; group?: undefined } | { group: Arranged; layer?: undefined });

/** Differences this small are taken for carelessness, not for a decision. */
const TOLERANCE = 2;
const LEVEL = 4;
/** Largest distance to the edge of a box that still is its padding. */
const MAX_PADDING = 64;
/** Largest gap a part at the far end keeps to the ones before it, when there is less room. */
const MAX_GAP = 16;
/** Parts this wide keep a margin on both sides instead of standing in the middle. */
const INSET_WIDTH = 0.7;
/** Gaps that differ less than this share are meant to be even. */
const EVEN = 0.1;
/** Parts this wide compared to the widest one share the room with it. */
const SAME_WIDTH = 0.8;

const NO_PADDING: Padding = { top: 0, right: 0, bottom: 0, left: 0 };
const flowOf = (dir: Flow["dir"], more: Partial<Flow> = {}): Flow => ({
  dir,
  gap: 0,
  pad: NO_PADDING,
  align: "stretch",
  justify: "start",
  wraps: false,
  ...more,
});

const isText = ({ node }: Layer): boolean => node.type === "text";
const hasOwnSize = ({ node, widget }: Layer): boolean => node.type === "text" || node.type === "icon" || (widget !== null && !takesWidth(widget));
/** A box others lie in or beside, which can be stretched. */
const isContainer = ({ children, widget }: Layer): boolean => widget === null && children.length > 0;
export const isMultiline = ({ node, w }: Layer): boolean => estimateLines(node, w + 1) > 1;

/** Where a layer can be seen: the box of a text is often much wider than its words. */
function seenBounds(layer: Layer): Bounds {
  if (!isText(layer) || isMultiline(layer)) return layer;
  const { node, x, y, w, h } = layer;
  const inkWidth = Math.min(w, Math.ceil(estimateTextWidth(textOf(layer), node.fontSize, node.fontWeight, node.letterSpacing ?? 0)));
  const free = w - inkWidth;
  return { x: x + (node.align === "center" ? free / 2 : node.align === "right" ? free : 0), y, w: inkWidth, h };
}

/** Divides layers where nothing crosses from one side to the other. Within a group they keep their order from back to front. */
function divided(layers: Layer[], axis: "x" | "y"): Layer[][] {
  const spans = layers
    .map((layer) => ({ layer, seen: seenBounds(layer) }))
    .map(({ layer, seen }) => ({ layer, start: seen[axis], end: axis === "x" ? right(seen) : bottom(seen) }))
    .sort((a, b) => a.start - b.start);
  const groups: Layer[][] = [];
  let end = -Infinity;
  for (const span of spans) {
    if (groups.length === 0 || span.start >= end - TOLERANCE) groups.push([span.layer]);
    else groups.at(-1)!.push(span.layer);
    end = Math.max(end, span.end);
  }
  return groups.map((group) => layers.filter((layer) => group.includes(layer)));
}

const isNear = (a: number, b: number): boolean => Math.abs(a - b) <= TOLERANCE;
const isCentered = (inner: number, innerSize: number, outer: number, outerSize: number): boolean =>
  Math.abs(inner + innerSize / 2 - outer - outerSize / 2) <= LEVEL;

/** One side for all parts where they agree, so that only the others have to say it. "any" suits every side in `free`. */
function sharedSide(wanted: ReadonlyArray<Side | "any">, free: readonly Side[], anyMeans: Side): { align: Side; own: Array<Side | undefined> } {
  const definite = wanted.filter((side) => side !== "any");
  const counts = new Map<Side, number>();
  for (const side of definite) counts.set(side, (counts.get(side) ?? 0) + 1);
  const align = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "stretch";
  return { align, own: wanted.map((side) => (side === "any" ? (free.includes(align) ? undefined : anyMeans) : side === align ? undefined : side)) };
}

const gapsBetween = (starts: number[], ends: number[]): number[] => starts.slice(1).map((start, at) => Math.max(0, Math.round(start - ends[at])));

function columnOf(groups: Layer[][], region: Bounds): Arranged {
  const seen = groups.map((group) => boundsOf(group.map(seenBounds))!);
  const gaps = gapsBetween(
    seen.map(({ y }) => y),
    seen.map(bottom),
  );
  const gap = gaps.length > 0 ? Math.min(...gaps) : 0;
  const wanted: Array<Side | "any"> = [];
  const parts = groups.map((group, at): Part => {
    const box = seen[at];
    const layer = group.length === 1 ? group[0] : null;
    const isWide = box.w >= region.w - 2 * TOLERANCE;
    const isEven = !isWide && !isNear(box.x, region.x) && isCentered(box.x, box.w, region.x, region.w);
    const isInset = isEven && box.w >= region.w * INSET_WIDTH && !(layer && (isText(layer) || hasFixedWidth(layer)));
    const isMiddle = isEven && !isInset;
    const isAtEnd =
      !isWide &&
      !isMiddle &&
      !isNear(box.x, region.x) &&
      isNear(right(box), right(region)) &&
      (layer !== null || group.every(isText) || box.x - region.x > MAX_PADDING);
    const inset = Math.round(box.x - region.x);
    const start = isMiddle || isAtEnd || inset <= TOLERANCE ? 0 : inset;
    const inner = layer ? null : cut(group, isMiddle || isAtEnd ? box : { ...box, x: region.x + start, w: isInset ? box.w : region.w - start });
    const isPile = inner?.flow.dir === "layers";
    const isLoose = layer ? isText(layer) : !isPile;
    const hasMiddleText = layer !== null && isText(layer) && layer.node.align === "center" && isWide;
    wanted.push(
      isMiddle || hasMiddleText ? "center" : isAtEnd ? "end" : isLoose ? "any" : (isWide || isInset) && !(layer && hasFixedWidth(layer)) ? "stretch" : "start",
    );
    const place: Place = {
      ...(at > 0 && gaps[at - 1] > gap ? { marginTop: gaps[at - 1] - gap } : {}),
      ...(!isMiddle && !isAtEnd && inset > TOLERANCE ? { marginLeft: inset } : {}),
      ...(isInset ? { marginRight: inset } : {}),
      ...(layer ? sizeOf(layer, isWide || isInset) : isPile ? { width: isWide || isInset ? "fill" : Math.round(box.w) } : {}),
    };
    return inner ? { place, group: inner } : { place, layer: group[0] };
  });
  const { align, own } = sharedSide(wanted, ["stretch", "start"], "start");
  return { flow: flowOf("column", { gap, align }), parts: withSides(parts, own) };
}

const hasFixedWidth = ({ node, widget }: Layer): boolean =>
  node.type === "icon" || node.type === "ellipse" || ["avatar", "badge", "choice"].includes(widget?.kind ?? "");
const withSides = (parts: Part[], own: Array<Side | undefined>): Part[] =>
  parts.map((part, at) => (own[at] ? { ...part, place: { ...part.place, align: own[at] } } : part));

/** Its size in a flow; what a component or a text needs by itself is left to it. */
function sizeOf(layer: Layer, isWide: boolean): Place {
  if (isText(layer)) return isMultiline(layer) && !isWide ? { maxWidth: Math.round(layer.w) } : {};
  if (hasOwnSize(layer)) return isWide && layer.widget?.kind === "button" ? { width: "fill" } : {};
  return { width: isWide && !hasFixedWidth(layer) ? "fill" : Math.round(layer.w), ...leafHeight(layer) };
}

/** Only boxes without content need a height; the others get it from what is in them. */
const leafHeight = (layer: Layer): Place => (layer.widget || isContainer(layer) ? {} : { height: Math.round(layer.h) });

function growingParts(groups: Layer[][], boxes: Bounds[], region: Bounds): boolean[] {
  const canGrow = groups.map((group) => group.length > 1 || !hasOwnSize(group[0]));
  const widest = Math.max(0, ...boxes.filter((_, at) => canGrow[at]).map(({ w }) => w));
  const isWide = boxes.map(({ w }, at) => canGrow[at] && w >= widest * SAME_WIDTH);
  const reaches = right(boxes.at(-1)!) >= right(region) - TOLERANCE;
  const isWorthIt = isWide.filter(Boolean).length > 1 || widest > region.w / 2;
  return isWide.map((wide) => wide && reaches && isWorthIt);
}

/** Centered texts that share a row evenly, as in a navigation. */
function sharesRow(groups: Layer[][], region: Bounds): boolean {
  const texts = groups.flat();
  const width = texts[0].w;
  return (
    texts.length === groups.length &&
    texts.every((text) => isText(text) && text.node.align === "center" && isNear(text.w, width)) &&
    isNear(width * texts.length, region.w)
  );
}

function rowOf(groups: Layer[][], region: Bounds): Arranged {
  if (sharesRow(groups, region)) {
    return { flow: flowOf("row", { align: "center" }), parts: groups.map(([layer]) => ({ layer, place: { grows: true } })) };
  }
  const seen = groups.map((group) => boundsOf(group.map(seenBounds))!);
  const drawn = groups.map((group) => boundsOf(group)!);
  const line = boundsOf(seen)!;
  const grows = growingParts(groups, drawn, region);
  const gaps = gapsBetween(
    seen.map(({ x }) => x),
    seen.map(right),
  );
  const isAtEnd = right(drawn.at(-1)!) >= right(region) - MAX_GAP && !grows.includes(true);
  const smallest = Math.min(...gaps);
  const isEven = gaps.length > 1 && Math.max(...gaps) - smallest <= smallest * EVEN;
  const pushed = isAtEnd && !isEven ? gaps.findLastIndex((gap) => gap > Math.max(MAX_GAP, gaps.length > 1 ? smallest * 2 : 0)) + 1 : 0;
  const others = gaps.filter((_, at) => at + 1 !== pushed);
  const gap = Math.min(...(others.length > 0 ? others : [MAX_GAP, smallest]));
  const wanted: Array<Side | "any"> = [];
  const parts = groups.map((group, at): Part => {
    const box = seen[at];
    const layer = group.length === 1 ? group[0] : null;
    const isFull = box.h >= line.h - TOLERANCE;
    const isMiddle = isCentered(box.y, box.h, line.y, line.h);
    const side = isFull ? (layer && isContainer(layer) ? "stretch" : "any") : isMiddle ? "center" : isNear(bottom(box), bottom(line)) ? "end" : "start";
    wanted.push(side);
    const inner = layer ? null : cut(group, drawn[at]);
    const down = side === "start" ? Math.round(box.y - line.y) : 0;
    const isAfterGrowing = grows.indexOf(true) >= 0 && grows.indexOf(true) < at;
    const extra = at > 0 && !isAfterGrowing && !isEven ? gaps[at - 1] - gap : 0;
    const place: Place = {
      ...(down > TOLERANCE ? { marginTop: down } : {}),
      ...(at > 0 && at === pushed ? { marginLeft: "auto" } : extra > 0 ? { marginLeft: extra } : {}),
      ...(layer ? sizeOf(layer, false) : inner?.flow.dir === "layers" ? { width: Math.round(drawn[at].w) } : {}),
      ...(grows[at] ? { width: undefined, grows: true } : layer && hasOwnSize(layer) ? {} : { keepsWidth: true }),
      ...(side === "stretch" ? { fillsHeight: true } : {}),
    };
    return inner ? { place, group: inner } : { place, layer: group[0] };
  });
  const { align, own } = sharedSide(wanted, ["stretch", "start", "center", "end"], "start");
  const hasOnlyAny = wanted.every((side) => side === "any");
  return { flow: flowOf("row", { gap, align: hasOnlyAny ? "center" : align }), parts: withSides(parts, own) };
}

const onTop = (layer: Layer, origin: { x: number; y: number }): Part => ({
  layer,
  place: {
    at: { x: Math.round(layer.x - origin.x), y: Math.round(layer.y - origin.y) },
    ...(isText(layer) ? (isMultiline(layer) || layer.node.align !== "left" ? { width: Math.round(layer.w) } : {}) : sizeOf(layer, false)),
  },
});

function cut(layers: Layer[], region: Bounds): Arranged {
  const lines = divided(layers, "y");
  if (lines.length > 1 || layers.length === 1) return columnOf(lines, region);
  const columns = divided(layers, "x");
  if (columns.length > 1) return rowOf(columns, region);
  return { flow: flowOf("layers"), parts: layers.map((layer) => onTop(layer, region)), minHeight: Math.round(region.h) };
}

/** Shapes that make a picture together, where only their exact places make sense. */
const isDrawing = (layers: Layer[]): boolean =>
  layers.length > 1 &&
  layers.some(({ node }) => node.type === "ellipse") &&
  layers.every((layer) => !layer.widget && !isText(layer) && layer.node.type !== "icon" && !isContainer(layer));

/** The edges that matter for the padding: a text that is not on the left counts with its whole box. */
const edgesOf = (layer: Layer): Bounds => (isText(layer) && layer.node.align !== "left" ? layer : seenBounds(layer));

const FLOATING: ReadonlySet<string | null> = new Set(["dialog", "snackbar", "fab"]);

function isFloating(layer: Layer, around: Layer): boolean {
  const isOutside = layer.x < -TOLERANCE || layer.y < -TOLERANCE || right(layer) > around.w + TOLERANCE || bottom(layer) > around.h + TOLERANCE;
  return isOutside || (FLOATING.has(layer.component) && around.children.some((other) => other !== layer && overlaps(other, layer)));
}

/** The distance to the far edge, or the near one's when the content ends early. */
const farPadding = (far: number, near: number): number => (far <= Math.max(near, MAX_PADDING) ? Math.max(0, far) : near);

function fromPlaces(box: Layer): Arranged {
  const floating = box.children.filter((layer) => isFloating(layer, box));
  const flowing = box.children.filter((layer) => !floating.includes(layer));
  const onTopParts = floating.map((layer) => onTop(layer, { x: 0, y: 0 }));
  if (flowing.length === 0 || isDrawing(box.children))
    return { flow: flowOf("layers"), parts: box.children.map((layer) => onTop(layer, { x: 0, y: 0 })), minHeight: Math.round(box.h) };
  const seen = boundsOf(flowing.map(seenBounds))!;
  const drawn = boundsOf(flowing)!;
  const isAlone = flowing.length === 1;
  if (
    isAlone &&
    !isNear(seen.x, 0) &&
    isCentered(seen.x, seen.w, 0, box.w) &&
    isCentered(seen.y, seen.h, 0, box.h) &&
    !(isContainer(box) && seen.w > box.w - 2 * MAX_PADDING)
  ) {
    const [layer] = flowing;
    const flow = flowOf("column", { align: "center", justify: "center" });
    return { flow, parts: [{ layer, place: sizeOf(layer, false) }, ...onTopParts], minHeight: Math.round(box.h) };
  }
  const { x, y } = boundsOf(flowing.map(edgesOf))!;
  const left = Math.max(0, x);
  const top = Math.max(0, y);
  // The box of a text says little about where its content ends.
  const endsWithText = flowing.every((layer) => right(layer) < right(drawn) - TOLERANCE || (isText(layer) && layer.node.align === "left"));
  const below = box.h - bottom(drawn);
  const pad: Padding = {
    top: Math.round(top),
    right: Math.round(endsWithText ? Math.max(0, Math.min(box.w - right(drawn), left)) : farPadding(box.w - right(drawn), left)),
    bottom: Math.round(farPadding(below, top)),
    left: Math.round(left),
  };
  const region = { x: left, y: top, w: box.w - left - pad.right, h: box.h - top - pad.bottom };
  const { flow, parts, minHeight } = cut(flowing, region);
  if (flow.dir === "layers") {
    return { flow, parts: [...flowing, ...floating].map((layer) => onTop(layer, { x: 0, y: 0 })), minHeight: Math.round(box.h) };
  }
  const isTaller = below > pad.bottom + TOLERANCE;
  return { flow: { ...flow, pad }, parts: [...parts, ...onTopParts], ...(isTaller ? { minHeight: Math.round(box.h) } : minHeight ? { minHeight } : {}) };
}

/** The width shared by all parts of a wrapping row, which makes it a grid. */
function gridColumn({ children }: Layer, { wrap, dir }: StackLayout): Flow["column"] {
  const [first] = children;
  if (!wrap || dir !== "row" || children.length < 2) return undefined;
  const isSame = children.every((child) => !hasOwnSize(child) && child.node.w === first.node.w && sizeMode(child.node, "x") === sizeMode(first.node, "x"));
  return isSame && sizeMode(first.node, "x") !== "hug" ? { width: Math.round(first.node.w), grows: sizeMode(first.node, "x") === "fill" } : undefined;
}

function fromStack(box: Layer, stack: StackLayout): Arranged {
  const isColumn = stack.dir === "column";
  const pad = stackPadding(stack);
  const inner = box.w - pad.left - pad.right;
  const column = gridColumn(box, stack);
  const align = stack.align ?? "start";
  const wanted: Side[] = [];
  const parts = box.children.map((layer): Part => {
    const { node, w, h } = layer;
    const [x, y] = [sizeMode(node, "x"), sizeMode(node, "y")];
    const isWide = isColumn && x !== "hug" && w >= inner - TOLERANCE;
    wanted.push(
      (isColumn ? isWide && !hasFixedWidth(layer) : y === "fill" || (align === "stretch" && y !== "hug")) ? "stretch" : align === "stretch" ? "start" : align,
    );
    const grows = isColumn ? y === "fill" : x === "fill";
    const keepsWidth = x === "fixed" && !isWide && !column && (isText(layer) ? !isColumn || node.align !== "left" || isMultiline(layer) : !hasOwnSize(layer));
    const width = isWide ? "fill" : keepsWidth ? Math.round(w) : undefined;
    const needsHeight = y === "fixed" && !grows && !isText(layer) && !hasOwnSize(layer);
    return {
      layer,
      place: {
        ...(width === undefined ? {} : { width }),
        ...(!isColumn && keepsWidth ? { keepsWidth } : {}),
        ...(needsHeight ? leafHeight({ ...layer, h }) : {}),
        ...(grows && !column ? { grows } : {}),
      },
    };
  });
  const sides = sharedSide(wanted, [], align);
  const natural = hugHeight(box.node, box.w);
  return {
    flow: {
      dir: stack.dir,
      gap: stack.gap,
      pad,
      align: sides.align,
      justify: stack.justify ?? "start",
      wraps: stack.wrap === true && !isColumn,
      ...(column ? { column } : {}),
    },
    parts: withSides(parts, sides.own),
    ...(sizeMode(box.node, "y") !== "hug" && box.h > natural + TOLERANCE ? { minHeight: Math.round(box.h) } : {}),
  };
}

export function arrange(box: Layer): Arranged {
  if (box.children.length === 0) return { flow: flowOf("column"), parts: [] };
  return box.node.stack ? fromStack(box, box.node.stack) : fromPlaces(box);
}
