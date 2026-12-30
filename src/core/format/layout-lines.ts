// The lines about the place and size of a layer: stacks, sizing and other screens.

import { DEVICES, RESIZE_X, RESIZE_Y, type SizingMode, type StackLayout } from "../design/model.ts";
import { numberOf, type PropertyLine, type ReadLine, valueOf, wordsOf } from "./property-line.ts";
import { parseNumber } from "./text.ts";
import { fail, isOneOf, SIZING_MODES, STACK_ALIGNS, STACK_JUSTIFIES } from "./words.ts";

const STACK_NUMBERS: Record<string, "gap" | "pad" | "padTop" | "padRight" | "padBottom" | "padLeft"> = {
  gap: "gap",
  pad: "pad",
  "pad-top": "padTop",
  "pad-right": "padRight",
  "pad-bottom": "padBottom",
  "pad-left": "padLeft",
};

function stackOf(line: PropertyLine): StackLayout {
  const { lineNo } = line;
  const parts = wordsOf(line);
  const dir = parts.shift();
  if (dir !== "row" && dir !== "column") return fail(lineNo, 'stack expects "row" or "column"');
  const given: Partial<StackLayout> = {};
  while (parts.length > 0) {
    const [word, value] = parts.splice(0, 2);
    if (value === undefined) fail(lineNo, `invalid stack property "${word}"`);
    if (Object.hasOwn(STACK_NUMBERS, word)) given[STACK_NUMBERS[word]] = parseNumber(value, lineNo);
    else if (word === "align") {
      if (!isOneOf(STACK_ALIGNS, value)) fail(lineNo, `invalid stack align "${value}" - expected ${STACK_ALIGNS.join(", ")}`);
      given.align = value;
    } else if (word === "justify") {
      if (!isOneOf(STACK_JUSTIFIES, value)) fail(lineNo, `invalid stack justify "${value}" - expected ${STACK_JUSTIFIES.join(", ")}`);
      given.justify = value;
    } else fail(lineNo, `invalid stack property "${word}"`);
  }
  const { gap, pad } = given;
  if (gap === undefined || pad === undefined) return fail(lineNo, "stack expects gap and pad");
  // Always in the same order, since layers are compared by their JSON.
  const others = (["align", "justify", "padTop", "padRight", "padBottom", "padLeft"] as const).filter((key) => given[key] !== undefined);
  return { dir, gap, pad, ...Object.fromEntries(others.map((key) => [key, given[key]])) };
}

const readSizing: ReadLine = (node, line) => {
  const parts = wordsOf(line);
  if (parts.length < 1 || parts.length > 2) fail(line.lineNo, 'sizing expects "fixed|fill|hug [fixed|fill|hug]"');
  for (const part of parts) if (!isOneOf(SIZING_MODES, part)) fail(line.lineNo, `invalid sizing mode "${part}" - expected ${SIZING_MODES.join(", ")}`);
  const [x, y = "fixed"] = parts as SizingMode[];
  if (x === "fixed" && y === "fixed") delete node.sizing;
  else node.sizing = { ...(x !== "fixed" ? { x } : {}), ...(y !== "fixed" ? { y } : {}) };
};

const readWrap: ReadLine = (node, { lineNo }) => {
  if (node.stack?.dir !== "row") fail(lineNo, 'wrap belongs after "stack row"');
  node.stack.wrap = true;
};

const readResize: ReadLine = (node, line) => {
  const [x, y, ...extra] = wordsOf(line);
  if (!y || extra.length > 0) fail(line.lineNo, 'resize expects two rules, e.g. "resize stretch top" or "resize auto bottom"');
  if (x !== "auto" && !isOneOf(RESIZE_X, x)) fail(line.lineNo, `invalid horizontal rule "${x}" - expected auto, ${RESIZE_X.join(", ")}`);
  if (y !== "auto" && !isOneOf(RESIZE_Y, y)) fail(line.lineNo, `invalid vertical rule "${y}" - expected auto, ${RESIZE_Y.join(", ")}`);
  node.resize = { ...(x === "auto" ? {} : { x }), ...(y === "auto" ? {} : { y }) };
};

const readHideOn: ReadLine = (node, line) => {
  node.hideOn = valueOf(line)
    .split(/\s+/)
    .map((word) => (isOneOf(DEVICES, word) ? word : fail(line.lineNo, `invalid screen size "${word}" - expected ${DEVICES.join(", ")}`)));
};

const lengthOf = (line: PropertyLine): number => Math.max(0, numberOf(line));

export const LAYOUT_LINES: Record<string, ReadLine> = {
  stack: (node, line) => void (node.stack = stackOf(line)),
  wrap: readWrap,
  sizing: readSizing,
  "min-w": (node, line) => void (node.minW = lengthOf(line)),
  "max-w": (node, line) => void (node.maxW = lengthOf(line)),
  "min-h": (node, line) => void (node.minH = lengthOf(line)),
  "max-h": (node, line) => void (node.maxH = lengthOf(line)),
  clip: (node) => void (node.clip = true),
  unclip: (node) => void (node.clip = false),
  resize: readResize,
  "hide-on": readHideOn,
  locked: (node) => void (node.locked = true),
  unlocked: (node) => void delete node.locked,
};
