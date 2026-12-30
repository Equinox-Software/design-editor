// How the children of a stack share a new width, before their own content follows.

import { sum } from "../../shared/numbers.ts";
import type { DesignNode } from "../design/model.ts";
import { canStretch, isBox, STRETCH_SHARE } from "./resize-rules.ts";
import { wrapLines } from "./row-wrapping.ts";
import { hugWidth, sizeMode, stackPadding } from "./sizing.ts";

/** Share of a row's width its children must fill before they flex. */
const FILLED_ROW_SHARE = 0.9;
const MIN_ROW_BOX = 120;
const MIN_ROW_TEXT = 48;

/** A stack that gets another width; `before` and `after` are what is inside its padding. */
interface Resized {
  parent: DesignNode;
  /** Width of the whole stack from now on. */
  w: number;
  before: number;
  after: number;
}

type Widths = Map<DesignNode, number>;

export interface SharedWidth {
  widths: Widths;
  /** Whether the row needs several lines now. */
  wrap: boolean;
}

const hugged = (child: DesignNode, { after }: Resized): number => Math.min(after, Math.max(1, hugWidth(child)));

/** The width a child keeps, as far as it fits. */
const capped = (child: DesignNode, { before, after }: Resized): number => (canStretch(child) && child.w <= before ? Math.min(child.w, after) : child.w);

function columnWidth(child: DesignNode, resized: Resized): number {
  const { parent, w, before, after } = resized;
  const mode = sizeMode(child, "x");
  if (mode === "fill") return after;
  if (mode === "hug") return hugged(child, resized);
  if (parent.stack!.align === "stretch") return after;
  if (child.sizing?.x === "fixed") return child.w;
  const stretches = child.resize?.x ? child.resize.x === "stretch" : canStretch(child) && child.w >= before * STRETCH_SHARE;
  return stretches ? Math.max(1, child.w + w - parent.w) : capped(child, resized);
}

function wrappedWidth(child: DesignNode, resized: Resized): number {
  if (sizeMode(child, "x") === "hug") return hugged(child, resized);
  return child.sizing?.x === "fixed" ? child.w : capped(child, resized);
}

/** A row whose children say how they are sized. */
function sizedRow(resized: Resized): Widths {
  const { parent, after } = resized;
  const visible = parent.children.filter((child) => child.visible);
  const fills = visible.filter((child) => sizeMode(child, "x") === "fill");
  const widths: Widths = new Map(visible.map((child) => [child, sizeMode(child, "x") === "hug" ? hugged(child, resized) : child.w]));
  const fixed = sum(visible.filter((child) => !fills.includes(child)).map((child) => widths.get(child)!));
  const share = Math.max(1, (after - parent.stack!.gap * Math.max(0, visible.length - 1) - fixed) / Math.max(1, fills.length));
  for (const child of fills) widths.set(child, share);
  return widths;
}

/** A row without sizes of its own: what fills it flexes, until that gets too narrow and it wraps. */
function flexedRow(resized: Resized): SharedWidth {
  const { parent, w, before, after } = resized;
  const { gap } = parent.stack!;
  const visible = parent.children.filter((child) => child.visible);
  const used = sum(visible.map((child) => child.w)) + gap * Math.max(0, visible.length - 1);
  const chosen = visible.filter((child) => child.resize?.x === "stretch");
  const flexible = chosen.length > 0 ? chosen : visible.filter((child) => canStretch(child) && !child.resize?.x);
  const flexibleWidth = sum(flexible.map((child) => child.w));
  const isFilled = chosen.length > 0 || used >= before * FILLED_ROW_SHARE;
  const change = isFilled ? w - parent.w : Math.min(0, after - used);
  const share = (child: DesignNode): number => child.w + (change * child.w) / flexibleWidth;
  const minimum = (child: DesignNode): number => Math.min(child.w, isBox(child) ? MIN_ROW_BOX : MIN_ROW_TEXT);
  if (flexible.every((child) => share(child) >= minimum(child)) && (flexible.length > 0 || change === 0))
    return { widths: new Map(flexible.map((child) => [child, share(child)])), wrap: false };

  const widths: Widths = new Map(visible.map((child) => [child, capped(child, resized)]));
  if (isFilled) growLines(visible, widths, after, gap);
  return { widths, wrap: true };
}

/** Lets the boxes of each line take the room that is left on it. */
function growLines(children: DesignNode[], widths: Widths, inner: number, gap: number): void {
  const sized = children.map((child) => ({ ...child, w: widths.get(child)! }));
  for (const line of wrapLines(sized, inner, gap)) {
    const growing = line.filter(isBox);
    const free = inner - sum(line.map((child) => child.w)) - gap * (line.length - 1);
    const total = sum(growing.map((child) => child.w));
    for (const copy of growing) widths.set(children[sized.indexOf(copy)], copy.w + (free * copy.w) / total);
  }
}

/** The width each child of a stack gets when the stack becomes `w` wide; children that are not named keep theirs. */
export function shareWidth(parent: DesignNode, w: number): SharedWidth {
  const { dir, wrap = false } = parent.stack!;
  const pad = stackPadding(parent.stack!);
  const resized: Resized = { parent, w, before: parent.w - pad.left - pad.right, after: Math.max(1, w - pad.left - pad.right) };
  if (dir === "column") return { widths: new Map(parent.children.map((child) => [child, columnWidth(child, resized)])), wrap };
  if (wrap) return { widths: new Map(parent.children.map((child) => [child, wrappedWidth(child, resized)])), wrap };
  const isExplicit = parent.children.some((child) => child.sizing?.x || child.sizing?.y);
  return isExplicit ? { widths: sizedRow(resized), wrap } : flexedRow(resized);
}
