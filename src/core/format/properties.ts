// Reads the lines that describe one layer.

import {
  type BoxShadow,
  type ComponentProperty,
  createNode,
  type DesignNode,
  DEVICES,
  type JsonFormsElement,
  RESIZE_X,
  RESIZE_Y,
  type SizingMode,
  type StackAlign,
  type StackJustify,
  type TextRun,
} from "../model.ts";
import { isMuiVariant, MUI_VARIANTS, muiIcon } from "../mui-icons.ts";
import { parseNumber, readQuoted, readTarget, readWholeQuoted } from "./text.ts";
import { fail, IMAGE_FITS, isNodeType, isOneOf, SIZING_MODES, STACK_ALIGNS, STACK_JUSTIFIES } from "./words.ts";

export function parseNodeHeader(header: string, lineNo: number): DesignNode {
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
}

/** What copies of components set on their parts, applied once all main versions are known. */
export type PartLines = Map<DesignNode, Array<{ key: string; line: string; lineNo: number }>>;

export function parseProperty(node: DesignNode, line: string, lineNo: number, partLines: PartLines): void {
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
        dir,
        gap,
        pad,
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
        if (item.options !== undefined && (!Array.isArray(item.options) || !item.options.every((option) => typeof option === "string")))
          fail(lineNo, "property options must be a list of strings");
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
        if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean")
          fail(lineNo, `prop "${name}" must be a string, number or boolean`);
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
    case "locked":
      node.locked = true;
      return;
    case "unlocked":
      delete node.locked;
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
      const shadow: BoxShadow = {
        color,
        x: parseNumber(x, lineNo),
        y: parseNumber(y, lineNo),
        blur: parseNumber(blur, lineNo),
        spread: spread === undefined ? 0 : parseNumber(spread, lineNo),
      };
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
      node.text = readWholeQuoted(rest, lineNo);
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
      return fail(lineNo, 'icon expects "icon iconify <set> <name>" or "icon mui Home [variant]"');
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
}
