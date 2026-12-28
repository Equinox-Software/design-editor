// Human-readable ".slate" text format for the design editor.
//
// The format is line based and brace structured: a node opens a block with
// `type "name" x y w h {` and closes it with a lone `}`. Indentation is not
// significant when parsing; the serializer always writes two spaces per depth.

import { createNode, DEVICES, IMAGE_URL, newCommentId, walkNodes, RESIZE_X, RESIZE_Y, type BoxShadow, type Comment, type DesignDoc, type DesignNode, type IconRef, type JsonFormsElement, type LibraryData, type NodeLink, type NodeType } from "./model.ts";
import { isMuiVariant } from "./icons.ts";
import { linkInstance, mastersOf, OVERRIDABLE, overridesOf, partKeys, rebuildInstance, type Override } from "./instances.ts";

const NODE_TYPES: readonly NodeType[] = ["frame", "rect", "ellipse", "text", "icon", "image"];

/** Signs, digits, an optional fraction and an optional exponent. */
const NUMERIC = /^[+-]?(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?$/;

function isNodeType(word: string): word is NodeType {
  return (NODE_TYPES as readonly string[]).includes(word);
}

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
        while (parts.length > 0) {
          const prop = parts.shift();
          const value = parts.shift();
          if ((prop !== "gap" && prop !== "pad") || value === undefined) {
            fail(lineNo, `invalid stack property "${prop ?? ""}"`);
          }
          const parsed = parseNumber(value, lineNo);
          if (prop === "gap") gap = parsed;
          else pad = parsed;
        }
        if (gap === null || pad === null) fail(lineNo, "stack expects gap and pad");
        node.stack = { dir, gap, pad };
        return;
      }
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
        // icon mui Home [filled]  or  icon iconify mdi home
        const parts = rest.split(/\s+/).filter(Boolean);
        if (parts[0] === "mui" && parts[1] && parts.length <= 3) {
          const variant = parts[2];
          if (variant !== undefined && !isMuiVariant(variant)) {
            fail(lineNo, `unknown MUI icon variant "${variant}" - expected ${["filled", "outlined", "rounded", "sharp", "twoTone"].join(", ")}`);
          }
          node.icon = { library: "mui", name: parts[1], ...(variant ? { variant } : {}) };
          return;
        }
        if (parts[0] === "iconify" && parts[1] && parts[2] && parts.length === 3) {
          node.icon = { library: "iconify", set: parts[1], name: parts[2] };
          return;
        }
        fail(lineNo, 'icon expects "icon mui Home [variant]" or "icon iconify <set> <name>"');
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
        // link "Screen" or link "Screen" state "loading"
        if (rest === "none") {
          delete node.link;
          return;
        }
        const target = readQuoted(rest, 0, lineNo);
        const tail = rest.slice(target.end).trim();
        if (tail === "") {
          node.link = { screen: target.value };
          return;
        }
        const stateRest = tail.startsWith("state ") ? tail.slice("state ".length).trim() : "";
        if (stateRest === "") fail(lineNo, 'link expects link "Screen" or link "Screen" state "loading"');
        node.link = { screen: target.value, state: readQuoted(stateRest, 0, lineNo).value };
        return;
      }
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
    if (key === "text") lines.push(`text "${escapeQuoted(node.text)}"`);
    else if (key === "fill") lines.push(`fill ${node.fill}`);
    else if (key === "textColor") lines.push(`color ${node.textColor}`);
    else if (key === "visible") lines.push(node.visible ? "visible" : "hidden");
    else if (key === "icon" && node.icon) lines.push(iconLine(node.icon));
    else if (key === "image") lines.push(node.image === undefined ? "image none" : `image "${escapeQuoted(node.image)}"`);
    else if (key === "link") lines.push(node.link ? linkLine(node.link) : "link none");
    else if (key === "border") lines.push(node.border ? `border ${node.border.color} ${formatNumber(node.border.width)}` : "border none");
    else if (key === "radius" || key === "opacity") lines.push(`${key} ${formatNumber(node[key])}`);
    else if (key === "fontSize" || (key === "fontWeight" && !("fontSize" in changes))) lines.push(`size ${formatNumber(node.fontSize)} ${formatNumber(node.fontWeight)}`);
    else if (key === "align") lines.push(`align ${node.align}`);
  }
  return lines;
}

const iconLine = (icon: IconRef): string => (icon.library === "mui" ? `icon mui ${icon.name}${icon.variant ? ` ${icon.variant}` : ""}` : `icon iconify ${icon.set} ${icon.name}`);
const linkLine = (link: NodeLink): string => `link "${escapeQuoted(link.screen)}"${link.state !== undefined ? ` state "${escapeQuoted(link.state)}"` : ""}`;

function serializeInstance(node: DesignNode, master: DesignNode, depth: number, lines: string[]): void {
  const inner = "  ".repeat(depth + 1);
  lines.push(headerLine(node, depth), `${inner}instance "${escapeQuoted(node.instance!)}"`);
  if (!node.visible) lines.push(`${inner}hidden`);
  lines.push(...placementLines(node).map((line) => inner + line));
  if (node.link) lines.push(inner + linkLine(node.link));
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
    push(`stack ${node.stack.dir} gap ${formatNumber(node.stack.gap)} pad ${formatNumber(node.stack.pad)}`);
  }
  if (node.stack?.wrap && node.stack.dir === "row") push("wrap");
  placementLines(node).forEach(push);
  if (node.component) push(`component ${node.component}`);
  if (!node.visible) push("hidden");
  if (node.fontSize !== defaults.fontSize || node.fontWeight !== defaults.fontWeight) {
    const weight = node.fontWeight !== defaults.fontWeight ? ` ${formatNumber(node.fontWeight)}` : "";
    push(`size ${formatNumber(node.fontSize)}${weight}`);
  }
  if (node.textColor !== defaults.textColor) push(`color ${node.textColor}`);
  if (node.align !== defaults.align) push(`align ${node.align}`);
  // A text node's content defaults to its name (the parser sets both from the
  // header), every other type defaults to the model's empty text.
  const baselineText = node.type === "text" ? node.name : defaults.text;
  if (node.text !== baselineText) push(`text "${escapeQuoted(node.text)}"`);
  if (node.icon) push(iconLine(node.icon));
  if (node.image !== undefined) push(`image "${escapeQuoted(node.image)}"`);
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
  if (node.link) push(linkLine(node.link));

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

  if (doc.jsonforms?.dataSchema !== undefined) {
    lines.push("");
    lines.push("jf-data {");
    for (const line of JSON.stringify(sortJson(doc.jsonforms.dataSchema), null, 2).split("\n")) lines.push(`  ${line}`);
    lines.push("}");
  }

  if (doc.jsonforms?.messages && Object.keys(doc.jsonforms.messages).length > 0) lines.push("", `jf-messages ${stableJson(doc.jsonforms.messages)}`);

  const used = new Set<string>();
  walkNodes(doc.root, (node) => void (node.image !== undefined && used.add(node.image)));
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

  if (doc.root.length > 0) {
    lines.push("");
    const masters = mastersOf(doc);
    for (const node of doc.root) serializeNode(node, 0, lines, masters);
  }

  return `${lines.join("\n")}\n`;
}
