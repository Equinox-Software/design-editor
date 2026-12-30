// The words of .slate files: layer types, properties and their values.

import { COMPONENTS } from "../components/components.ts";
import { DEVICES, type ImageFit, type NodeType, RESIZE_X, RESIZE_Y, type SizingMode, type StackAlign, type StackJustify } from "../design/model.ts";

export const NODE_TYPES: readonly NodeType[] = ["frame", "rect", "ellipse", "text", "icon", "image"];
export const SIZING_MODES: readonly SizingMode[] = ["fixed", "fill", "hug"];
export const STACK_ALIGNS: readonly StackAlign[] = ["start", "center", "end", "stretch"];
export const STACK_JUSTIFIES: readonly StackJustify[] = ["start", "center", "end", "between"];
export const IMAGE_FITS: readonly ImageFit[] = ["contain", "cover", "fill"];

/** Signs, digits, an optional fraction and an optional exponent. */
export const NUMERIC = /^[+-]?(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?$/;

export function isNodeType(word: string): word is NodeType {
  return (NODE_TYPES as readonly string[]).includes(word);
}

/** Every property a layer can have, for the code editor. */
export const SLATE_PROPERTIES: Record<string, { hint: string; values?: readonly string[] }> = {
  fill: { hint: "color or @token" },
  radius: { hint: "corner radius" },
  opacity: { hint: "0 to 1" },
  border: { hint: "color width, or none", values: ["none"] },
  stack: {
    hint: "row or column, gap, pad",
    values: [
      "row",
      "column",
      "gap",
      "pad",
      "pad-top",
      "pad-right",
      "pad-bottom",
      "pad-left",
      "align",
      "justify",
      ...new Set([...STACK_ALIGNS, ...STACK_JUSTIFIES]),
    ],
  },
  wrap: { hint: "lets a row wrap" },
  sizing: { hint: "fixed, fill or hug, across and down", values: SIZING_MODES },
  "min-w": { hint: "smallest width" },
  "max-w": { hint: "largest width" },
  "min-h": { hint: "smallest height" },
  "max-h": { hint: "largest height" },
  clip: { hint: "cuts off what sticks out" },
  unclip: { hint: "shows what sticks out" },
  shadow: { hint: "color x y blur spread, or none", values: ["none"] },
  resize: { hint: "how it follows its frame", values: ["auto", ...new Set([...RESIZE_X, ...RESIZE_Y])] },
  "hide-on": { hint: "screen sizes without it", values: DEVICES },
  component: { hint: "what it is", values: COMPONENTS },
  hidden: { hint: "not shown" },
  visible: { hint: "shown" },
  locked: { hint: "cannot be picked or changed on the canvas" },
  unlocked: { hint: "can be edited again" },
  image: { hint: '"picture"' },
  "image-fit": { hint: "how it fills the layer", values: IMAGE_FITS },
  "image-focus": { hint: "x y from 0 to 1" },
  "image-crop": { hint: "x y w h from 0 to 1, or none", values: ["none"] },
  task: { hint: '"for a coding agent"' },
  tracks: { hint: '"SHOP-12", a story it covers' },
  source: { hint: '"file it is drawn from"' },
  selector: { hint: '"CSS selector" it was captured from' },
  "live-url": { hint: '"address" it was captured from' },
  master: { hint: '"name" of a reusable component' },
  properties: { hint: "JSON list of what copies can change" },
  props: { hint: "JSON of what this copy changes" },
  slot: { hint: '"name" of a place for content' },
  instance: { hint: '"name" of the component it copies' },
  set: { hint: '"part" and what differs in this copy' },
  size: { hint: "font size and weight" },
  color: { hint: "text color or @token" },
  "font-family": { hint: '"font", or none', values: ["none"] },
  "line-height": { hint: "times the font size" },
  "letter-spacing": { hint: "pixels between letters" },
  align: { hint: "left, center or right", values: ["left", "center", "right"] },
  text: { hint: '"content"' },
  key: { hint: '"key" of the text in the message files' },
  runs: { hint: "JSON list of formatted pieces of text" },
  icon: { hint: "iconify set name", values: ["iconify", "mui"] },
  link: { hint: '"Screen" it leads to, state "…", when "…"' },
  or: { hint: '"Screen" it leads to otherwise, state "…", when "…"' },
  screen: { hint: '"name" of the screen' },
  state: { hint: '"name" of the state' },
  start: { hint: "the first screen" },
  jf: { hint: "JSONForms element" },
  "jf-schema": { hint: "JSON schema of the form" },
};

/** What a copy of a component says about itself; everything else of it is set with `set`. */
export const COPY_WORDS: ReadonlySet<string> = new Set([
  "instance",
  "hidden",
  "visible",
  "locked",
  "unlocked",
  "resize",
  "hide-on",
  "props",
  "screen",
  "state",
  "start",
  "link",
  "or",
  "task",
  "tracks",
]);

/** What a copy can set on its parts. */
export const PART_WORDS: ReadonlySet<string> = new Set([
  "text",
  "key",
  "fill",
  "color",
  "visible",
  "hidden",
  "icon",
  "image",
  "link",
  "or",
  "border",
  "radius",
  "opacity",
  "size",
  "align",
  "font-family",
  "line-height",
  "letter-spacing",
  "runs",
  "image-fit",
  "image-focus",
  "image-crop",
  "sizing",
  "min-w",
  "max-w",
  "min-h",
  "max-h",
  "clip",
  "unclip",
  "task",
  "tracks",
]);

export function isOneOf<T extends string>(values: readonly T[], word: string): word is T {
  return (values as readonly string[]).includes(word);
}

/** Throws a consistently formatted parse error. */
export function fail(lineNo: number, message: string): never {
  throw new Error(`line ${lineNo}: ${message}`);
}
