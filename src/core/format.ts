// Human-readable ".slate" text format for the design editor.
//
// The format is line based and brace structured: a node opens a block with
// `type "name" x y w h {` and closes it with a lone `}`. Indentation is not
// significant when parsing; the serializer always writes two spaces per depth.

import { createNode, DEVICES, IMAGE_URL, newCommentId, nextId, walkNodes, RESIZE_X, RESIZE_Y, type BoxShadow, type Comment, type ComponentProperty, type DesignDoc, type DesignNode, type IconRef, type ImageFit, type JsonFormsElement, type LibraryData, type NodeLink, type NodeType, type SizingMode, type StackAlign, type StackJustify, type Story, type TextRun } from "./model.ts";
import { COMPONENTS } from "./components.ts";
import { LANGUAGE } from "./i18n.ts";
import { isMuiVariant, MUI_VARIANTS, muiIcon } from "./mui-icons.ts";
import { linkInstance, mastersOf, OVERRIDABLE, overridesOf, partKeys, rebuildInstance, type Override } from "./instances.ts";

const NODE_TYPES: readonly NodeType[] = ["frame", "rect", "ellipse", "text", "icon", "image"];
const SIZING_MODES: readonly SizingMode[] = ["fixed", "fill", "hug"];
const STACK_ALIGNS: readonly StackAlign[] = ["start", "center", "end", "stretch"];
const STACK_JUSTIFIES: readonly StackJustify[] = ["start", "center", "end", "between"];
const IMAGE_FITS: readonly ImageFit[] = ["contain", "cover", "fill"];

/** Signs, digits, an optional fraction and an optional exponent. */
const NUMERIC = /^[+-]?(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?$/;

function isNodeType(word: string): word is NodeType {
  return (NODE_TYPES as readonly string[]).includes(word);
}

/** Every property a layer can have, for the code editor. */
export const SLATE_PROPERTIES: Record<string, { hint: string; values?: readonly string[] }> = {
  fill: { hint: "color or @token" },
  radius: { hint: "corner radius" },
  opacity: { hint: "0 to 1" },
  border: { hint: "color width, or none", values: ["none"] },
  stack: { hint: "row or column, gap, pad", values: ["row", "column", "gap", "pad", "pad-top", "pad-right", "pad-bottom", "pad-left", "align", "justify", ...new Set([...STACK_ALIGNS, ...STACK_JUSTIFIES])] },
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

function isOneOf<T extends string>(values: readonly T[], word: string): word is T {
  return (values as readonly string[]).includes(word);
}

/** Throws a consistently formatted parse error. */
function fail(lineNo: number, message: string): never {
  throw new Error(`line ${lineNo}: ${message}`);
}

/**
 * Reads a quoted string starting at `start` (which must be a `"`).
 * Supports the escapes `\"` and `\\`; any other backslash is kept verbatim.
 */
function readQuoted(source: string, start: number, lineNo: number): { value: string; end: number } {
  if (source[start] !== '"') fail(lineNo, "expected a quoted string");
  let value = "";
  let index = start + 1;
  while (index < source.length) {
    const char = source[index];
    if (char === "\\") {
      const next = source[index + 1];
      if (next === '"' || next === "\\") {
        value += next;
        index += 2;
        continue;
      }
      if (next === "n") {
        value += "\n";
        index += 2;
        continue;
      }
      value += char;
      index += 1;
      continue;
    }
    if (char === '"') return { value, end: index + 1 };
    value += char;
    index += 1;
  }
  return fail(lineNo, "unterminated quoted string");
}

/** Reads `"Main" key "value" key "value"`; null when something else is in there. */
function readFields<K extends string>(source: string, keys: readonly K[], lineNo: number): { main: string; fields: Partial<Record<K, string>> } | null {
  const main = readQuoted(source, 0, lineNo);
  const fields: Partial<Record<K, string>> = {};
  let rest = source.slice(main.end).trim();
  while (rest !== "") {
    const key = keys.find((word) => rest.startsWith(`${word} `));
    if (!key || key in fields) return null;
    rest = rest.slice(key.length).trim();
    const value = readQuoted(rest, 0, lineNo);
    fields[key] = value.value;
    rest = rest.slice(value.end).trim();
  }
  return { main: main.value, fields };
}

function readTarget(source: string, lineNo: number, word: "link" | "or"): Omit<NodeLink, "or"> {
  const read = readFields(source, ["state", "when"], lineNo);
  if (!read) fail(lineNo, `${word} expects ${word} "Screen" or ${word} "Screen" state "loading" when "the network is slow"`);
  return { screen: read.main, ...read.fields };
}

/** What a line of a story can start with. */
export const STORY_WORDS: Record<string, { hint: string }> = {
  tracks: { hint: '"SHOP-12", what it stands for' },
  as: { hint: '"returning customer"' },
  want: { hint: '"to pay with a saved card"' },
  so: { hint: '"checkout takes seconds"' },
  step: { hint: '"Cart" state "empty" do "…" expect "…"' },
};

/** Reads one line inside of a `story` block. */
function readStoryLine(story: Story, line: string, lineNo: number): void {
  const word = line.split(/\s+/, 1)[0];
  const rest = line.slice(word.length).trim();
  if (word === "as" || word === "want" || word === "so") story[word] = readQuoted(rest, 0, lineNo).value;
  else if (word === "tracks") story.tracks = [...(story.tracks ?? []), readQuoted(rest, 0, lineNo).value];
  else if (word === "step") {
    const read = readFields(rest, ["state", "do", "expect"], lineNo);
    if (!read) fail(lineNo, 'step expects step "Screen" state "error" do "Press Retry" expect "a message says why"');
    const { state, do: action, expect } = read.fields;
    story.steps.push({ screen: read.main, ...(state === undefined ? {} : { state }), ...(action === undefined ? {} : { action }), ...(expect === undefined ? {} : { expect }) });
  } else fail(lineNo, `unexpected "${word}" in a story - expected tracks, as, want, so or step`);
}

const storyLines = (story: Story): string[] => {
  const line = (word: string, value: string | undefined): string[] => (value === undefined ? [] : [`${word} "${escapeQuoted(value)}"`]);
  return [
    ...(story.tracks ?? []).flatMap((ref) => line("tracks", ref)),
    ...line("as", story.as),
    ...line("want", story.want),
    ...line("so", story.so),
    ...story.steps.map((step) => [...line("step", step.screen), ...line("state", step.state), ...line("do", step.action), ...line("expect", step.expect)].join(" ")),
  ];
};

/** Inverse of `readQuoted` for serialization. */
function escapeQuoted(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, "\\n");
}

function parseNumber(token: string, lineNo: number): number {
  if (!NUMERIC.test(token)) fail(lineNo, `invalid number "${token}"`);
  return Number(token);
}

/** Deterministic number output: no trailing zeros, no negative zero. */
function formatNumber(value: number): string {
  return Object.is(value, -0) ? "0" : String(value);
}

/** Copies JSON with object keys sorted, so metadata serializes deterministically. */
function sortJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortJson);
  if (value !== null && typeof value === "object") {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) sorted[key] = sortJson((value as Record<string, unknown>)[key]);
    return sorted;
  }
  return value;
}

function stableJson(value: unknown): string {
  return JSON.stringify(sortJson(value));
}

/**
 * Tracks brace depth across one line of JSON, ignoring braces inside strings.
 * Used to find where a `jf-data { ... }` block ends.
 */
function braceDepth(line: string, depth: number): number {
  let inString = false;
  let escaped = false;
  for (const char of line) {
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") depth += 1;
    else if (char === "}") depth -= 1;
  }
  return depth;
}

/** Parses a whole .slate document. Throws on malformed input, naming the line. */
export function parseDesign(source: string, options: { library?: LibraryData } = {}): DesignDoc {
  const lines = source.split(/\r?\n/);
  const doc: DesignDoc = { name: "Untitled", tokens: {}, root: [] };
  if (options.library) doc.library = options.library;
  // Nodes whose block is still open, innermost last, plus the line each opened on.
  const stack: DesignNode[] = [];
  const openLines: number[] = [];
  /** What copies of components set on their parts, applied once all main versions are known. */
  const partLines = new Map<DesignNode, Array<{ key: string; line: string; lineNo: number }>>();

  const parseNodeHeader = (header: string, lineNo: number): DesignNode => {
    const space = header.search(/\s/);
    const typeWord = space < 0 ? header : header.slice(0, space);
    if (!isNodeType(typeWord)) fail(lineNo, `unknown node type "${typeWord}"`);
    const rest = space < 0 ? "" : header.slice(space + 1).trim();
    if (!rest.startsWith('"')) fail(lineNo, `expected a quoted name after "${typeWord}"`);
    const name = readQuoted(rest, 0, lineNo);
    const tail = rest.slice(name.end).trim();
    const coords = tail === "" ? [] : tail.split(/\s+/);
    if (coords.length !== 0 && coords.length !== 4) {
      fail(lineNo, `expected 0 or 4 numbers for x y w h, got ${coords.length}`);
    }
    const [x, y, w, h] = coords.map((coord) => parseNumber(coord, lineNo));
    const node = createNode(typeWord, {
      name: name.value,
      ...(coords.length === 4 ? { x, y, w, h } : {}),
    });
    // For text layers the quoted string is both the layer name and the content.
    if (typeWord === "text") node.text = name.value;
    return node;
  };

  const parseProperty = (node: DesignNode, line: string, lineNo: number): void => {
    const space = line.search(/\s/);
    const key = space < 0 ? line : line.slice(0, space);
    const rest = space < 0 ? "" : line.slice(space + 1).trim();
    const requireValue = (): string => {
      if (rest === "") fail(lineNo, `expected a value after "${key}"`);
      return rest;
    };

    switch (key) {
      case "fill":
        node.fill = requireValue();
        return;
      case "radius":
        node.radius = parseNumber(requireValue(), lineNo);
        return;
      case "opacity":
        node.opacity = parseNumber(requireValue(), lineNo);
        return;
      case "border": {
        if (rest === "none") {
          node.border = null;
          return;
        }
        const parts = rest.split(/\s+/).filter(Boolean);
        if (parts.length !== 2) fail(lineNo, 'border expects a color and a width, e.g. "border #00000022 1"');
        node.border = { color: parts[0], width: parseNumber(parts[1], lineNo) };
        return;
      }
      case "stack": {
        const parts = rest.split(/\s+/).filter(Boolean);
        const dir = parts.shift();
        if (dir !== "row" && dir !== "column") fail(lineNo, 'stack expects "row" or "column"');
        let gap: number | null = null;
        let pad: number | null = null;
        let align: StackAlign | undefined;
        let justify: StackJustify | undefined;
        let padTop: number | undefined;
        let padRight: number | undefined;
        let padBottom: number | undefined;
        let padLeft: number | undefined;
        while (parts.length > 0) {
          const prop = parts.shift();
          const value = parts.shift();
          if (!prop || value === undefined) fail(lineNo, `invalid stack property "${prop ?? ""}"`);
          if (prop === "gap") gap = parseNumber(value, lineNo);
          else if (prop === "pad") pad = parseNumber(value, lineNo);
          else if (prop === "align") {
            if (!isOneOf(STACK_ALIGNS, value)) fail(lineNo, `invalid stack align "${value}" - expected ${STACK_ALIGNS.join(", ")}`);
            align = value;
          } else if (prop === "justify") {
            if (!isOneOf(STACK_JUSTIFIES, value)) fail(lineNo, `invalid stack justify "${value}" - expected ${STACK_JUSTIFIES.join(", ")}`);
            justify = value;
          } else if (prop === "pad-top") padTop = parseNumber(value, lineNo);
          else if (prop === "pad-right") padRight = parseNumber(value, lineNo);
          else if (prop === "pad-bottom") padBottom = parseNumber(value, lineNo);
          else if (prop === "pad-left") padLeft = parseNumber(value, lineNo);
          else fail(lineNo, `invalid stack property "${prop}"`);
        }
        if (gap === null || pad === null) fail(lineNo, "stack expects gap and pad");
        node.stack = {
          dir, gap, pad,
          ...(align ? { align } : {}),
          ...(justify ? { justify } : {}),
          ...(padTop !== undefined ? { padTop } : {}),
          ...(padRight !== undefined ? { padRight } : {}),
          ...(padBottom !== undefined ? { padBottom } : {}),
          ...(padLeft !== undefined ? { padLeft } : {}),
        };
        return;
      }
      case "sizing": {
        const parts = rest.split(/\s+/).filter(Boolean);
        if (parts.length < 1 || parts.length > 2) fail(lineNo, 'sizing expects "fixed|fill|hug [fixed|fill|hug]"');
        for (const part of parts) if (!isOneOf(SIZING_MODES, part)) fail(lineNo, `invalid sizing mode "${part}" - expected ${SIZING_MODES.join(", ")}`);
        const x = parts[0] as SizingMode;
        const y = (parts[1] ?? "fixed") as SizingMode;
        if (x === "fixed" && y === "fixed") delete node.sizing;
        else node.sizing = { ...(x !== "fixed" ? { x } : {}), ...(y !== "fixed" ? { y } : {}) };
        return;
      }
      case "min-w":
        node.minW = Math.max(0, parseNumber(requireValue(), lineNo));
        return;
      case "max-w":
        node.maxW = Math.max(0, parseNumber(requireValue(), lineNo));
        return;
      case "min-h":
        node.minH = Math.max(0, parseNumber(requireValue(), lineNo));
        return;
      case "max-h":
        node.maxH = Math.max(0, parseNumber(requireValue(), lineNo));
        return;
      case "clip":
        node.clip = true;
        return;
      case "unclip":
        node.clip = false;
        return;
      case "font-family": {
        if (rest === "none") delete node.fontFamily;
        else if (rest === "") fail(lineNo, 'expected a value after "font-family"');
        else node.fontFamily = rest.startsWith('"') ? readQuoted(rest, 0, lineNo).value : rest;
        return;
      }
      case "line-height": {
        const value = parseNumber(requireValue(), lineNo);
        if (!(value > 0)) fail(lineNo, "line-height must be positive");
        node.lineHeight = value;
        return;
      }
      case "letter-spacing":
        node.letterSpacing = parseNumber(requireValue(), lineNo);
        return;
      case "runs": {
        let parsed: unknown;
        try {
          parsed = JSON.parse(rest);
        } catch {
          fail(lineNo, "runs expects a JSON array of text runs");
        }
        if (!Array.isArray(parsed)) fail(lineNo, "runs expects a JSON array of text runs");
        const runs: TextRun[] = [];
        for (const entry of parsed) {
          if (entry === null || typeof entry !== "object" || typeof (entry as { text?: unknown }).text !== "string") {
            fail(lineNo, "each run needs a text string");
          }
          const run = entry as TextRun;
          runs.push({
            text: run.text,
            ...(run.bold === true ? { bold: true } : {}),
            ...(typeof run.color === "string" ? { color: run.color } : {}),
            ...(typeof run.link === "string" ? { link: run.link } : {}),
            ...(typeof run.fontFamily === "string" ? { fontFamily: run.fontFamily } : {}),
          });
        }
        if (runs.length === 0) delete node.runs;
        else {
          node.runs = runs;
          node.text = runs.map((run) => run.text).join("");
        }
        return;
      }
      case "image-fit": {
        if (!isOneOf(IMAGE_FITS, rest)) fail(lineNo, `invalid image fit "${rest}" - expected ${IMAGE_FITS.join(", ")}`);
        if (rest === "contain") delete node.imageFit;
        else node.imageFit = rest;
        return;
      }
      case "image-focus": {
        const parts = rest.split(/\s+/).filter(Boolean);
        if (parts.length !== 2) fail(lineNo, "image-focus expects x y in 0..1");
        const x = parseNumber(parts[0], lineNo);
        const y = parseNumber(parts[1], lineNo);
        if (x < 0 || x > 1 || y < 0 || y > 1) fail(lineNo, "image-focus values must be between 0 and 1");
        if (x === 0.5 && y === 0.5) delete node.imageFocus;
        else node.imageFocus = { x, y };
        return;
      }
      case "image-crop": {
        if (rest === "none") {
          delete node.imageCrop;
          return;
        }
        const parts = rest.split(/\s+/).filter(Boolean);
        if (parts.length !== 4) fail(lineNo, "image-crop expects x y w h in 0..1, or none");
        const [x, y, w, h] = parts.map((part) => parseNumber(part, lineNo));
        if (x < 0 || y < 0 || w <= 0 || h <= 0 || x + w > 1.0001 || y + h > 1.0001) fail(lineNo, "image-crop must stay inside the image (0..1)");
        node.imageCrop = { x, y, w, h };
        return;
      }
      case "properties": {
        let parsed: unknown;
        try {
          parsed = JSON.parse(rest);
        } catch {
          fail(lineNo, "properties expects a JSON array");
        }
        if (!Array.isArray(parsed)) fail(lineNo, "properties expects a JSON array");
        const properties: ComponentProperty[] = [];
        for (const entry of parsed) {
          if (entry === null || typeof entry !== "object") fail(lineNo, "each component property must be an object");
          const item = entry as Partial<ComponentProperty>;
          if (typeof item.name !== "string" || !item.name) fail(lineNo, "a component property needs a name");
          if (!["text", "image", "color", "boolean", "size"].includes(String(item.type))) fail(lineNo, `unknown component property type "${String(item.type)}"`);
          if (item.options !== undefined && (!Array.isArray(item.options) || !item.options.every((option) => typeof option === "string"))) fail(lineNo, "property options must be a list of strings");
          properties.push({
            name: item.name,
            type: item.type as ComponentProperty["type"],
            ...(typeof item.part === "string" ? { part: item.part } : {}),
            ...(typeof item.field === "string" ? { field: item.field } : {}),
            ...(typeof item.default === "string" || typeof item.default === "number" || typeof item.default === "boolean" ? { default: item.default } : {}),
            ...(Array.isArray(item.options) ? { options: item.options } : {}),
            ...(item.values && typeof item.values === "object" && !Array.isArray(item.values) ? { values: item.values } : {}),
          });
        }
        if (properties.length === 0) delete node.properties;
        else node.properties = properties;
        return;
      }
      case "props": {
        let parsed: unknown;
        try {
          parsed = JSON.parse(rest);
        } catch {
          fail(lineNo, "props expects a JSON object");
        }
        if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) fail(lineNo, "props expects a JSON object");
        const props: Record<string, string | number | boolean> = {};
        for (const [name, value] of Object.entries(parsed as Record<string, unknown>)) {
          if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") fail(lineNo, `prop "${name}" must be a string, number or boolean`);
          props[name] = value;
        }
        if (Object.keys(props).length === 0) delete node.props;
        else node.props = props;
        return;
      }
      case "slot":
        node.slot = readQuoted(rest, 0, lineNo).value;
        return;
      case "wrap":
        if (node.stack?.dir !== "row") fail(lineNo, 'wrap belongs after "stack row"');
        node.stack.wrap = true;
        return;
      case "resize": {
        const [x, y, ...extra] = rest.split(/\s+/).filter(Boolean);
        if (!y || extra.length > 0) fail(lineNo, 'resize expects two rules, e.g. "resize stretch top" or "resize auto bottom"');
        if (x !== "auto" && !isOneOf(RESIZE_X, x)) fail(lineNo, `invalid horizontal rule "${x}" - expected auto, ${RESIZE_X.join(", ")}`);
        if (y !== "auto" && !isOneOf(RESIZE_Y, y)) fail(lineNo, `invalid vertical rule "${y}" - expected auto, ${RESIZE_Y.join(", ")}`);
        node.resize = { ...(x === "auto" ? {} : { x }), ...(y === "auto" ? {} : { y }) };
        return;
      }
      case "hide-on":
        node.hideOn = requireValue()
          .split(/\s+/)
          .map((word) => (isOneOf(DEVICES, word) ? word : fail(lineNo, `invalid screen size "${word}" - expected ${DEVICES.join(", ")}`)));
        return;
      case "component":
        node.component = requireValue();
        return;
      case "hidden":
        node.visible = false;
        return;
      case "visible":
        node.visible = true;
        return;
      case "image":
        if (rest === "none") delete node.image;
        else node.image = readQuoted(rest, 0, lineNo).value;
        return;
      case "task":
        node.task = readQuoted(rest, 0, lineNo).value;
        return;
      case "tracks":
        node.tracks = [...(node.tracks ?? []), readQuoted(rest, 0, lineNo).value];
        return;
      case "source":
        node.source = readQuoted(rest, 0, lineNo).value;
        return;
      case "selector":
        node.selector = readQuoted(rest, 0, lineNo).value;
        return;
      case "live-url":
        node.liveUrl = readQuoted(rest, 0, lineNo).value;
        return;
      case "shadow": {
        if (rest === "none") {
          delete node.shadow;
          return;
        }
        const [color, x, y, blur, spread, ...extra] = rest.split(/\s+/).filter(Boolean);
        if (!color || !x || !y || !blur || extra.length > 0) fail(lineNo, 'shadow expects "<color> <x> <y> <blur> [spread]"');
        const shadow: BoxShadow = { color, x: parseNumber(x, lineNo), y: parseNumber(y, lineNo), blur: parseNumber(blur, lineNo), spread: spread === undefined ? 0 : parseNumber(spread, lineNo) };
        node.shadow = shadow;
        return;
      }
      case "master":
        node.master = readQuoted(rest, 0, lineNo).value;
        return;
      case "instance":
        node.instance = readQuoted(rest, 0, lineNo).value;
        return;
      case "set": {
        const key = readQuoted(rest, 0, lineNo);
        partLines.set(node, [...(partLines.get(node) ?? []), { key: key.value, line: rest.slice(key.end).trim(), lineNo }]);
        return;
      }
      case "jf-schema":
        try {
          node.formSchema = JSON.parse(rest);
        } catch {
          fail(lineNo, "jf-schema expects valid JSON");
        }
        return;
      case "size": {
        const parts = rest.split(/\s+/).filter(Boolean);
        if (parts.length === 0 || parts.length > 2) {
          fail(lineNo, 'size expects a font size and an optional font weight, e.g. "size 16 600"');
        }
        node.fontSize = parseNumber(parts[0], lineNo);
        if (parts[1] !== undefined) node.fontWeight = parseNumber(parts[1], lineNo);
        return;
      }
      case "color":
        node.textColor = requireValue();
        return;
      case "align": {
        const value = requireValue();
        if (value !== "left" && value !== "center" && value !== "right") {
          fail(lineNo, `invalid align "${value}"`);
        }
        node.align = value;
        return;
      }
      case "text":
        node.text = readQuoted(rest, 0, lineNo).value;
        return;
      case "icon": {
        // icon iconify mdi home  or, by MUI name,  icon mui Home [filled]
        const parts = rest.split(/\s+/).filter(Boolean);
        if (parts[0] === "mui" && parts[1] && parts.length <= 3) {
          const variant = parts[2];
          if (variant !== undefined && !isMuiVariant(variant)) {
            fail(lineNo, `unknown MUI icon variant "${variant}" - expected ${MUI_VARIANTS.join(", ")}`);
          }
          node.icon = muiIcon(parts[1], variant);
          return;
        }
        if (parts[0] === "iconify" && parts[1] && parts[2] && parts.length === 3) {
          node.icon = { set: parts[1], name: parts[2] };
          return;
        }
        fail(lineNo, 'icon expects "icon iconify <set> <name>" or "icon mui Home [variant]"');
      }
      case "jf": {
        let parsed: unknown;
        try {
          parsed = JSON.parse(rest);
        } catch {
          fail(lineNo, 'jf expects JSON, e.g. jf {"type":"Control","scope":"#/properties/query"}');
        }
        if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed) || typeof (parsed as { type?: unknown }).type !== "string") {
          fail(lineNo, 'jf expects a JSON object with a string "type"');
        }
        node.jsonforms = parsed as JsonFormsElement;
        return;
      }
      case "link": {
        if (rest === "none") {
          delete node.link;
          return;
        }
        node.link = readTarget(rest, lineNo, "link");
        return;
      }
      case "or":
        if (!node.link) fail(lineNo, 'or belongs after "link"');
        node.link = { ...node.link, or: [...(node.link.or ?? []), readTarget(rest, lineNo, "or")] };
        return;
      case "key":
        node.textKey = readQuoted(rest, 0, lineNo).value;
        return;
      case "screen":
        node.screen = { ...node.screen, id: readQuoted(rest, 0, lineNo).value };
        return;
      case "state":
        node.screen = { ...node.screen, state: readQuoted(rest, 0, lineNo).value };
        return;
      case "start":
        node.screen = { ...node.screen, start: true };
        return;
      default:
        // Unknown properties are ignored for forward compatibility.
        return;
    }
  };

  for (let index = 0; index < lines.length; index += 1) {
    const lineNo = index + 1;
    const line = lines[index].trim();
    if (line === "" || line.startsWith("#")) continue;

    if (line === "}") {
      if (stack.length === 0) fail(lineNo, 'unexpected "}"');
      stack.pop();
      openLines.pop();
      continue;
    }

    const current = stack[stack.length - 1] ?? null;

    if (current === null && line.startsWith("jf-messages ")) {
      try {
        doc.jsonforms = { ...doc.jsonforms, messages: JSON.parse(line.slice("jf-messages ".length)) as Record<string, string> };
      } catch {
        fail(lineNo, "jf-messages expects valid JSON");
      }
      continue;
    }

    if (current === null && line.startsWith("language ")) {
      const language = line.slice("language ".length).trim();
      if (!LANGUAGE.test(language)) fail(lineNo, "language expects a language such as de or de_AT");
      doc.i18n = { language, texts: doc.i18n?.texts ?? {} };
      continue;
    }

    if (current === null && line.startsWith("translations ")) {
      const language = /^translations (\S+) \{$/.exec(line)?.[1];
      if (!language || !LANGUAGE.test(language)) fail(lineNo, "translations expects a language, e.g. translations de {");
      const texts: Record<string, string> = {};
      for (index += 1; lines[index]?.trim() !== "}"; index += 1) {
        if (index >= lines.length) fail(lineNo, 'unclosed translations - missing "}"');
        const entry = lines[index].trim();
        if (entry === "" || entry.startsWith("#")) continue;
        const key = readQuoted(entry, 0, index + 1);
        texts[key.value] = readQuoted(entry.slice(key.end).trim(), 0, index + 1).value;
      }
      doc.i18n = { language: doc.i18n?.language ?? "en", texts: { ...doc.i18n?.texts, [language]: texts } };
      continue;
    }

    if (current === null && line.startsWith("image-data ")) {
      const rest = line.slice("image-data ".length).trim();
      const name = readQuoted(rest, 0, lineNo);
      const url = rest.slice(name.end).trim();
      if (!IMAGE_URL.test(url)) fail(lineNo, 'image-data expects a name and a picture, e.g. image-data "logo.png" data:image/png;base64,...');
      doc.images = { ...doc.images, [name.value]: url };
      continue;
    }

    // Document-level JSONForms data schema, inline or as a multi-line JSON block.
    if (current === null && (line === "jf-data" || line.startsWith("jf-data "))) {
      const rest = line.slice("jf-data".length).trim();
      if (rest === "{") {
        // The value runs until a lone `}` at the block's own depth, which is
        // the delimiter - braces inside the JSON keep the depth above one.
        const raw: string[] = [];
        let depth = 1;
        let end = index;
        let closed = false;
        while (end + 1 < lines.length) {
          end += 1;
          const chunk = lines[end];
          if (chunk.trim() === "}" && depth === 1) {
            closed = true;
            break;
          }
          raw.push(chunk);
          depth = braceDepth(chunk, depth);
        }
        if (!closed) fail(lineNo, 'unclosed jf-data block - missing "}"');
        try {
          doc.jsonforms = { ...doc.jsonforms, dataSchema: JSON.parse(raw.join("\n")) };
        } catch {
          fail(lineNo, "jf-data block is not valid JSON");
        }
        index = end;
        continue;
      }
      if (rest === "") fail(lineNo, "jf-data expects a JSON value");
      try {
        doc.jsonforms = { ...doc.jsonforms, dataSchema: JSON.parse(rest) };
      } catch {
        fail(lineNo, "jf-data expects valid JSON");
      }
      continue;
    }

    if (current === null && (line === "comment" || line.startsWith("comment "))) {
      if (!line.endsWith("{")) fail(lineNo, 'expected "{" at the end of the comment header');
      const header = line.slice("comment".length, -1).trim();
      const first = header.match(/^(\S+)\s+(\S+)(?:\s+([\s\S]*))?$/);
      if (!first) fail(lineNo, "comment expects a position, e.g. comment 120 80 {");
      const comment: Comment = {
        id: newCommentId(),
        x: parseNumber(first[1], lineNo),
        y: parseNumber(first[2], lineNo),
        text: "",
        author: "You",
        resolved: false,
      };
      let rest = first[3] ?? "";
      while (rest !== "") {
        if (rest === "resolved") {
          comment.resolved = true;
          rest = "";
          continue;
        }
        if (rest === "author" || rest.startsWith("author ")) {
          const author = readQuoted(rest.slice("author".length).trim(), 0, lineNo);
          comment.author = author.value;
          rest = rest.slice("author ".length + author.end).trim();
          continue;
        }
        fail(lineNo, `unexpected "${rest}" in the comment header`);
      }

      // The body is raw Markdown; a lone `}` at column 0 closes it. Fenced
      // code is skipped while looking for the closer, so diagrams with braces
      // stay intact.
      const body: string[] = [];
      let fence: string | null = null;
      let end = index;
      let closed = false;
      while (end + 1 < lines.length) {
        end += 1;
        const raw = lines[end];
        const trimmed = raw.trim();
        const marker = trimmed.match(/^(`{3,}|~{3,})(.*)$/);
        if (marker) {
          if (fence === null) fence = marker[1][0];
          else if (fence === marker[1][0] && marker[2].trim() === "") fence = null;
        }
        if (fence === null && raw === "}") {
          closed = true;
          break;
        }
        body.push(raw.startsWith("  ") ? raw.slice(2) : raw);
      }
      if (!closed) fail(lineNo, 'unclosed comment block - missing "}"');
      while (body.length > 0 && body[body.length - 1].trim() === "") body.pop();
      while (body.length > 0 && body[0].trim() === "") body.shift();
      comment.text = body.join("\n");
      (doc.comments ??= []).push(comment);
      index = end;
      continue;
    }

    if (current === null && line.startsWith("story ")) {
      if (!line.endsWith("{")) fail(lineNo, 'expected "{" at the end of the story header');
      const story: Story = { id: nextId(), name: readQuoted(line.slice("story".length, -1).trim(), 0, lineNo).value, steps: [] };
      for (index += 1; index < lines.length && lines[index].trim() !== "}"; index += 1) {
        const inner = lines[index].trim();
        if (inner !== "") readStoryLine(story, inner, index + 1);
      }
      if (index >= lines.length) fail(lineNo, 'unclosed story block - missing "}"');
      (doc.stories ??= []).push(story);
      continue;
    }

    if (line.endsWith("{")) {
      const node = parseNodeHeader(line.slice(0, -1).trim(), lineNo);
      if (current) current.children.push(node);
      else doc.root.push(node);
      stack.push(node);
      openLines.push(lineNo);
      continue;
    }

    const head = line.split(/\s+/, 1)[0];
    // `text` and `icon` are both node types and property keywords, so inside a
    // block a `text "..."` or `icon mui ...` line without a brace is a property,
    // not a broken header.
    if (isNodeType(head) && (current === null || (head !== "text" && head !== "icon" && head !== "image"))) {
      fail(lineNo, `expected "{" at the end of the "${head}" header`);
    }

    if (current) {
      parseProperty(current, line, lineNo);
      continue;
    }

    if (line === "name" || line.startsWith("name ")) {
      doc.name = readQuoted(line.slice("name".length).trim(), 0, lineNo).value;
      continue;
    }

    if (line === "use" || line.startsWith("use ")) {
      const spec = readQuoted(line.slice("use".length).trim(), 0, lineNo).value.trim();
      if (!spec) fail(lineNo, "use expects a relative file path");
      if (!doc.uses?.includes(spec)) (doc.uses ??= []).push(spec);
      continue;
    }

    if (line === "token" || line.startsWith("token ")) {
      const rest = line.slice("token".length).trim();
      const space = rest.search(/\s/);
      if (space < 0) fail(lineNo, "expected a token name and a value");
      doc.tokens[rest.slice(0, space)] = rest.slice(space + 1).trim();
      continue;
    }

    if (line === "guide" || line.startsWith("guide ")) {
      const parts = line.slice("guide".length).trim().split(/\s+/).filter(Boolean);
      if (parts.length !== 2 || (parts[0] !== "x" && parts[0] !== "y")) fail(lineNo, 'guide expects x|y and a position, e.g. "guide x 240"');
      (doc.guides ??= []).push({ id: `g${doc.guides?.length ?? 0}`, axis: parts[0], at: parseNumber(parts[1], lineNo) });
      continue;
    }

    fail(lineNo, `unexpected line "${line}"`);
  }

  if (openLines.length > 0) fail(openLines[openLines.length - 1], 'unclosed block - missing "}"');
  fillInstances(doc, partLines, parseProperty);
  return doc;
}

/** Draws the copies of components, which the file only describes by their differences. */
function fillInstances(doc: DesignDoc, partLines: Map<DesignNode, Array<{ key: string; line: string; lineNo: number }>>, parseProperty: (node: DesignNode, line: string, lineNo: number) => void): void {
  const masters = mastersOf(doc);
  if (masters.size === 0) return;
  const done = new Set<DesignNode>();
  const fill = (node: DesignNode): void => {
    if (done.has(node)) return;
    done.add(node);
    const master = masters.get(node.instance ?? "");
    if (!master) {
      node.children.forEach(fill);
      return;
    }
    fill(master);
    if (node.children.length > 0) linkInstance(master, node);
    else {
      const { w, h } = node;
      rebuildInstance(master, node, new Map(), { w: master.w, h: master.h });
      const keys = new Map([...partKeys(master)].map(([key, part]) => [key, part.id]));
      const parts = new Map<string, DesignNode>([["", node]]);
      const visit = (nodes: DesignNode[]): void => {
        for (const child of nodes) {
          parts.set(child.part!, child);
          visit(child.children);
        }
      };
      visit(node.children);
      for (const { key, line, lineNo } of partLines.get(node) ?? []) {
        const target = parts.get(key === "" ? "" : (keys.get(key) ?? "?"));
        if (target) parseProperty(target, line, lineNo);
      }
      if (w !== master.w || h !== master.h) rebuildInstance(master, node, overridesOf(master, node), { w, h });
    }
  };
  doc.root.forEach(fill);
}

/** The property lines that turn a component's layer into a copy's one. */
function overrideLines(changes: Override, node: DesignNode): string[] {
  const lines: string[] = [];
  for (const key of OVERRIDABLE) {
    if (!(key in changes)) continue;
    // Runs carry the text; the flattened `text` line would only repeat it.
    if (key === "text" && "runs" in changes && node.runs && node.runs.length > 0) continue;
    if (key === "text") lines.push(`text "${escapeQuoted(node.text)}"`);
    else if (key === "textKey") lines.push(...(node.textKey ? [`key "${escapeQuoted(node.textKey)}"`] : []));
    else if (key === "fill") lines.push(`fill ${node.fill}`);
    else if (key === "textColor") lines.push(`color ${node.textColor}`);
    else if (key === "visible") lines.push(node.visible ? "visible" : "hidden");
    else if (key === "icon" && node.icon) lines.push(iconLine(node.icon));
    else if (key === "image") lines.push(node.image === undefined ? "image none" : `image "${escapeQuoted(node.image)}"`);
    else if (key === "link") lines.push(...(node.link ? linkLines(node.link) : ["link none"]));
    else if (key === "border") lines.push(node.border ? `border ${node.border.color} ${formatNumber(node.border.width)}` : "border none");
    else if (key === "radius" || key === "opacity") lines.push(`${key} ${formatNumber(node[key])}`);
    else if (key === "fontSize" || (key === "fontWeight" && !("fontSize" in changes))) lines.push(`size ${formatNumber(node.fontSize)} ${formatNumber(node.fontWeight)}`);
    else if (key === "align") lines.push(`align ${node.align}`);
    else if (key === "fontFamily") lines.push(node.fontFamily ? `font-family "${escapeQuoted(node.fontFamily)}"` : "font-family none");
    else if (key === "lineHeight") lines.push(`line-height ${formatNumber(node.lineHeight ?? 1.3)}`);
    else if (key === "letterSpacing") lines.push(`letter-spacing ${formatNumber(node.letterSpacing ?? 0)}`);
    else if (key === "runs") lines.push(`runs ${stableJson(node.runs ?? [])}`);
    else if (key === "imageFit") lines.push(`image-fit ${node.imageFit ?? "contain"}`);
    else if (key === "imageFocus") lines.push(`image-focus ${formatNumber(node.imageFocus?.x ?? 0.5)} ${formatNumber(node.imageFocus?.y ?? 0.5)}`);
    else if (key === "imageCrop") lines.push(node.imageCrop ? `image-crop ${formatNumber(node.imageCrop.x)} ${formatNumber(node.imageCrop.y)} ${formatNumber(node.imageCrop.w)} ${formatNumber(node.imageCrop.h)}` : "image-crop none");
    else if (key === "sizing") lines.push(`sizing ${node.sizing?.x ?? "fixed"} ${node.sizing?.y ?? "fixed"}`);
    else if (key === "minW" || key === "maxW" || key === "minH" || key === "maxH") {
      const current = node[key];
      if (current !== undefined) lines.push(`${key === "minW" ? "min-w" : key === "maxW" ? "max-w" : key === "minH" ? "min-h" : "max-h"} ${formatNumber(current)}`);
    } else if (key === "clip") lines.push(node.clip === false ? "unclip" : "clip");
  }
  return lines;
}

const iconLine = (icon: IconRef): string => `icon iconify ${icon.set} ${icon.name}`;
const linkLines = (link: NodeLink): string[] =>
  [link, ...(link.or ?? [])].map(({ screen, state, when }, index) => `${index === 0 ? "link" : "or"} "${escapeQuoted(screen)}"${state === undefined ? "" : ` state "${escapeQuoted(state)}"`}${when === undefined ? "" : ` when "${escapeQuoted(when)}"`}`);

/** What is noted on a layer rather than drawn. */
const noteLines = (node?: DesignNode): string[] => [...(node?.task ? [`task "${escapeQuoted(node.task)}"`] : []), ...(node?.tracks ?? []).map((ref) => `tracks "${escapeQuoted(ref)}"`)];

function serializeInstance(node: DesignNode, master: DesignNode, depth: number, lines: string[]): void {
  const inner = "  ".repeat(depth + 1);
  lines.push(headerLine(node, depth), `${inner}instance "${escapeQuoted(node.instance!)}"`);
  if (!node.visible) lines.push(`${inner}hidden`);
  lines.push(...placementLines(node).map((line) => inner + line));
  if (node.props && Object.keys(node.props).length > 0) lines.push(`${inner}props ${stableJson(node.props)}`);
  if (node.link) lines.push(...linkLines(node.link).map((line) => inner + line));
  lines.push(...noteLines(node).map((line) => inner + line));
  const overrides = overridesOf(master, node);
  const parts = new Map<string, DesignNode>();
  const visit = (nodes: DesignNode[]): void => {
    for (const child of nodes) {
      if (child.part) parts.set(child.part, child);
      visit(child.children);
    }
  };
  visit(node.children);
  const own = overrides.get(master.id);
  if (own) for (const line of overrideLines(own, node)) lines.push(`${inner}set "" ${line}`);
  for (const [key, part] of partKeys(master)) {
    const changes = overrides.get(part.id);
    if (changes) for (const line of overrideLines(changes, parts.get(part.id)!)) lines.push(`${inner}set "${escapeQuoted(key)}" ${line}`);
    for (const line of noteLines(parts.get(part.id))) lines.push(`${inner}set "${escapeQuoted(key)}" ${line}`);
  }
  lines.push(`${"  ".repeat(depth)}}`);
}

const headerLine = (node: DesignNode, depth: number): string =>
  `${"  ".repeat(depth)}${node.type} "${escapeQuoted(node.name)}" ${formatNumber(node.x)} ${formatNumber(node.y)} ${formatNumber(node.w)} ${formatNumber(node.h)} {`;

function placementLines(node: DesignNode): string[] {
  const lines: string[] = [];
  if (node.resize?.x || node.resize?.y) lines.push(`resize ${node.resize.x ?? "auto"} ${node.resize.y ?? "auto"}`);
  if (node.hideOn?.length) lines.push(`hide-on ${DEVICES.filter((device) => node.hideOn!.includes(device)).join(" ")}`);
  return lines;
}

// createNode defaults per type, computed once so serialization has no side effects
// beyond the first call per type (nextId is a plain counter).
const DEFAULT_NODES = new Map<NodeType, DesignNode>();

function defaultsFor(type: NodeType): DesignNode {
  let defaults = DEFAULT_NODES.get(type);
  if (!defaults) {
    defaults = createNode(type);
    DEFAULT_NODES.set(type, defaults);
  }
  return defaults;
}

function serializeNode(node: DesignNode, depth: number, lines: string[], masters: Map<string, DesignNode>): void {
  const master = node.instance ? masters.get(node.instance) : undefined;
  if (master) {
    serializeInstance(node, master, depth, lines);
    return;
  }
  const indent = "  ".repeat(depth);
  const inner = "  ".repeat(depth + 1);
  lines.push(headerLine(node, depth));

  const defaults = defaultsFor(node.type);
  const push = (line: string): void => {
    lines.push(`${inner}${line}`);
  };

  if (node.master) push(`master "${escapeQuoted(node.master)}"`);
  if (node.instance) push(`instance "${escapeQuoted(node.instance)}"`);
  if (node.source) push(`source "${escapeQuoted(node.source)}"`);
  if (node.fill !== defaults.fill) push(`fill ${node.fill}`);
  if (node.radius !== defaults.radius) push(`radius ${formatNumber(node.radius)}`);
  if (node.opacity !== defaults.opacity) push(`opacity ${formatNumber(node.opacity)}`);
  if (node.border) push(`border ${node.border.color} ${formatNumber(node.border.width)}`);
  if (node.stack) {
    let line = `stack ${node.stack.dir} gap ${formatNumber(node.stack.gap)} pad ${formatNumber(node.stack.pad)}`;
    if (node.stack.align && node.stack.align !== "start") line += ` align ${node.stack.align}`;
    if (node.stack.justify && node.stack.justify !== "start") line += ` justify ${node.stack.justify}`;
    if (node.stack.padTop !== undefined) line += ` pad-top ${formatNumber(node.stack.padTop)}`;
    if (node.stack.padRight !== undefined) line += ` pad-right ${formatNumber(node.stack.padRight)}`;
    if (node.stack.padBottom !== undefined) line += ` pad-bottom ${formatNumber(node.stack.padBottom)}`;
    if (node.stack.padLeft !== undefined) line += ` pad-left ${formatNumber(node.stack.padLeft)}`;
    push(line);
  }
  if (node.stack?.wrap && node.stack.dir === "row") push("wrap");
  if (node.sizing && ((node.sizing.x && node.sizing.x !== "fixed") || (node.sizing.y && node.sizing.y !== "fixed"))) {
    push(`sizing ${node.sizing.x ?? "fixed"} ${node.sizing.y ?? "fixed"}`);
  }
  if (node.minW !== undefined) push(`min-w ${formatNumber(node.minW)}`);
  if (node.maxW !== undefined) push(`max-w ${formatNumber(node.maxW)}`);
  if (node.minH !== undefined) push(`min-h ${formatNumber(node.minH)}`);
  if (node.maxH !== undefined) push(`max-h ${formatNumber(node.maxH)}`);
  if (node.clip !== undefined && node.clip !== (node.type === "frame")) push(node.clip ? "clip" : "unclip");
  if (node.slot !== undefined) push(`slot "${escapeQuoted(node.slot)}"`);
  if (node.properties && node.properties.length > 0) push(`properties ${stableJson(node.properties)}`);
  if (node.props && Object.keys(node.props).length > 0) push(`props ${stableJson(node.props)}`);
  placementLines(node).forEach(push);
  if (node.component) push(`component ${node.component}`);
  if (!node.visible) push("hidden");
  if (node.fontSize !== defaults.fontSize || node.fontWeight !== defaults.fontWeight) {
    const weight = node.fontWeight !== defaults.fontWeight ? ` ${formatNumber(node.fontWeight)}` : "";
    push(`size ${formatNumber(node.fontSize)}${weight}`);
  }
  if (node.textColor !== defaults.textColor) push(`color ${node.textColor}`);
  if (node.align !== defaults.align) push(`align ${node.align}`);
  if (node.fontFamily) push(`font-family "${escapeQuoted(node.fontFamily)}"`);
  if (node.lineHeight !== undefined && node.lineHeight !== 1.3) push(`line-height ${formatNumber(node.lineHeight)}`);
  if (node.letterSpacing !== undefined && node.letterSpacing !== 0) push(`letter-spacing ${formatNumber(node.letterSpacing)}`);
  if (node.runs && node.runs.length > 0) push(`runs ${stableJson(node.runs)}`);
  // A text node's content defaults to its name (the parser sets both from the
  // header), every other type defaults to the model's empty text.
  const baselineText = node.type === "text" ? node.name : defaults.text;
  if (node.text !== baselineText) push(`text "${escapeQuoted(node.text)}"`);
  if (node.textKey) push(`key "${escapeQuoted(node.textKey)}"`);
  if (node.icon) push(iconLine(node.icon));
  if (node.image !== undefined) push(`image "${escapeQuoted(node.image)}"`);
  if (node.imageFit && node.imageFit !== "contain") push(`image-fit ${node.imageFit}`);
  if (node.imageFocus && (node.imageFocus.x !== 0.5 || node.imageFocus.y !== 0.5)) push(`image-focus ${formatNumber(node.imageFocus.x)} ${formatNumber(node.imageFocus.y)}`);
  if (node.imageCrop) push(`image-crop ${formatNumber(node.imageCrop.x)} ${formatNumber(node.imageCrop.y)} ${formatNumber(node.imageCrop.w)} ${formatNumber(node.imageCrop.h)}`);
  if (node.shadow) push(`shadow ${node.shadow.color} ${formatNumber(node.shadow.x)} ${formatNumber(node.shadow.y)} ${formatNumber(node.shadow.blur)} ${formatNumber(node.shadow.spread)}`);
  if (node.selector) push(`selector "${escapeQuoted(node.selector)}"`);
  if (node.liveUrl) push(`live-url "${escapeQuoted(node.liveUrl)}"`);
  if (node.formSchema !== undefined) push(`jf-schema ${stableJson(node.formSchema)}`);
  if (node.jsonforms) push(`jf ${stableJson(node.jsonforms)}`);
  if (node.screen) {
    if (node.screen.id !== undefined) push(`screen "${escapeQuoted(node.screen.id)}"`);
    if (node.screen.state !== undefined) push(`state "${escapeQuoted(node.screen.state)}"`);
    if (node.screen.start) push("start");
  }
  if (node.link) linkLines(node.link).forEach(push);
  noteLines(node).forEach(push);

  for (const child of node.children) serializeNode(child, depth + 1, lines, masters);
  lines.push(`${indent}}`);
}

/** Serializes a document deterministically: name, sorted tokens, then the node tree. */
export function serializeDesign(doc: DesignDoc): string {
  const lines: string[] = [`name "${escapeQuoted(doc.name)}"`];

  if (doc.uses?.length) {
    lines.push("");
    for (const use of doc.uses) lines.push(`use "${escapeQuoted(use)}"`);
  }

  const tokenNames = Object.keys(doc.tokens).sort();
  if (tokenNames.length > 0) {
    lines.push("");
    for (const tokenName of tokenNames) lines.push(`token ${tokenName} ${doc.tokens[tokenName]}`);
  }
  if (doc.guides?.length) {
    lines.push("");
    for (const guide of doc.guides) lines.push(`guide ${guide.axis} ${formatNumber(guide.at)}`);
  }

  if (doc.jsonforms?.dataSchema !== undefined) {
    lines.push("");
    lines.push("jf-data {");
    for (const line of JSON.stringify(sortJson(doc.jsonforms.dataSchema), null, 2).split("\n")) lines.push(`  ${line}`);
    lines.push("}");
  }

  if (doc.jsonforms?.messages && Object.keys(doc.jsonforms.messages).length > 0) lines.push("", `jf-messages ${stableJson(doc.jsonforms.messages)}`);

  if (doc.i18n) {
    lines.push("", `language ${doc.i18n.language}`);
    for (const [language, texts] of Object.entries(doc.i18n.texts).sort(([a], [b]) => a.localeCompare(b))) {
      lines.push("", `translations ${language} {`, ...Object.keys(texts).sort().map((key) => `  "${escapeQuoted(key)}" "${escapeQuoted(texts[key])}"`), "}");
    }
  }

  const used = new Set<string>();
  walkNodes(doc.root, (node) => {
    if (node.image !== undefined) used.add(node.image);
    for (const property of node.properties ?? []) {
      if (property.type === "image" && typeof property.default === "string") used.add(property.default);
    }
    for (const value of Object.values(node.props ?? {})) {
      if (typeof value === "string" && doc.images?.[value] !== undefined) used.add(value);
    }
  });
  const images = Object.keys(doc.images ?? {}).filter((name) => used.has(name)).sort();
  if (images.length > 0) lines.push("", ...images.map((name) => `image-data "${escapeQuoted(name)}" ${doc.images![name]}`));

  const comments = doc.comments ?? [];
  if (comments.length > 0) {
    lines.push("");
    comments.forEach((comment, index) => {
      if (index > 0) lines.push("");
      const meta: string[] = [];
      if (comment.author !== "You") meta.push(`author "${escapeQuoted(comment.author)}"`);
      if (comment.resolved) meta.push("resolved");
      lines.push(`comment ${formatNumber(comment.x)} ${formatNumber(comment.y)}${meta.length > 0 ? ` ${meta.join(" ")}` : ""} {`);
      for (const bodyLine of comment.text.split("\n")) lines.push(bodyLine === "" ? "" : `  ${bodyLine}`);
      lines.push("}");
    });
  }

  for (const story of doc.stories ?? []) lines.push("", `story "${escapeQuoted(story.name)}" {`, ...storyLines(story).map((line) => `  ${line}`), "}");

  if (doc.root.length > 0) {
    lines.push("");
    const masters = mastersOf(doc);
    for (const node of doc.root) serializeNode(node, 0, lines, masters);
  }

  return `${lines.join("\n")}\n`;
}
