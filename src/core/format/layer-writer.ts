// Writes layers as the lines of a .slate file. Only what differs from a new layer, or from
// the main version of a component, is written.

import { type Override, OVERRIDABLE, overridesOf } from "../components/instances.ts";
import { type DesignNode, type NodeLink, type StackLayout, DEVICES, type NodeType, createNode } from "../design/model.ts";
import { escapeQuoted, formatNumber, stableJson } from "./text.ts";
import { DEFAULT_LINE_HEIGHT } from "../design/text-metrics.ts";
import { partKeys } from "../components/component-properties.ts";

const quoted = (word: string, value: string): string => `${word} "${escapeQuoted(value)}"`;
const numbers = (word: string, ...values: number[]): string => values.reduce((line, value) => `${line} ${formatNumber(value)}`, word);

const linkLines = (link: NodeLink): string[] =>
  [link, ...(link.or ?? [])].map(({ screen, state, when }, index) =>
    [
      quoted(index === 0 ? "link" : "or", screen),
      ...(state === undefined ? [] : [quoted("state", state)]),
      ...(when === undefined ? [] : [quoted("when", when)]),
    ].join(" "),
  );

const limitLine = (word: string, value: number | undefined): string[] => (value === undefined ? [] : [numbers(word, value)]);

/** How each property is written, also when a copy takes it away from what the main version has. */
const LINES: Record<keyof Override, (node: DesignNode) => string | string[]> = {
  text: ({ text }) => quoted("text", text),
  textKey: ({ textKey }) => (textKey ? quoted("key", textKey) : []),
  fill: ({ fill }) => `fill ${fill}`,
  textColor: ({ textColor }) => `color ${textColor}`,
  visible: ({ visible }) => (visible ? "visible" : "hidden"),
  icon: ({ icon }) => (icon ? `icon iconify ${icon.set} ${icon.name}` : []),
  image: ({ image }) => (image === undefined ? "image none" : quoted("image", image)),
  link: ({ link }) => (link ? linkLines(link) : "link none"),
  border: ({ border }) => (border ? `border ${border.color} ${formatNumber(border.width)}` : "border none"),
  radius: ({ radius }) => numbers("radius", radius),
  opacity: ({ opacity }) => numbers("opacity", opacity),
  fontSize: ({ fontSize, fontWeight }) => numbers("size", fontSize, fontWeight),
  fontWeight: ({ fontSize, fontWeight }) => numbers("size", fontSize, fontWeight),
  align: ({ align }) => `align ${align}`,
  fontFamily: ({ fontFamily }) => (fontFamily ? quoted("font-family", fontFamily) : "font-family none"),
  lineHeight: ({ lineHeight = DEFAULT_LINE_HEIGHT }) => numbers("line-height", lineHeight),
  letterSpacing: ({ letterSpacing = 0 }) => numbers("letter-spacing", letterSpacing),
  runs: ({ runs = [] }) => `runs ${stableJson(runs)}`,
  imageFit: ({ imageFit = "contain" }) => `image-fit ${imageFit}`,
  imageFocus: ({ imageFocus }) => numbers("image-focus", imageFocus?.x ?? 0.5, imageFocus?.y ?? 0.5),
  imageCrop: ({ imageCrop: crop }) => (crop ? numbers("image-crop", crop.x, crop.y, crop.w, crop.h) : "image-crop none"),
  sizing: ({ sizing }) => `sizing ${sizing?.x ?? "fixed"} ${sizing?.y ?? "fixed"}`,
  minW: ({ minW }) => limitLine("min-w", minW),
  maxW: ({ maxW }) => limitLine("max-w", maxW),
  minH: ({ minH }) => limitLine("min-h", minH),
  maxH: ({ maxH }) => limitLine("max-h", maxH),
  clip: ({ clip }) => (clip === false ? "unclip" : "clip"),
};

/** The property lines that turn a component's layer into a copy's one. */
function overrideLines(changes: Override, node: DesignNode): string[] {
  // Runs carry the text; the flattened `text` line would only repeat it.
  const isTextInRuns = "runs" in changes && Boolean(node.runs?.length);
  return OVERRIDABLE.filter((key) => key in changes)
    .filter((key) => !(key === "text" && isTextInRuns) && !(key === "fontWeight" && "fontSize" in changes))
    .flatMap((key) => LINES[key](node));
}

/** What is noted on a layer rather than drawn. */
const noteLines = (node?: DesignNode): string[] => [
  ...(node?.task ? [`task "${escapeQuoted(node.task)}"`] : []),
  ...(node?.tracks ?? []).map((ref) => `tracks "${escapeQuoted(ref)}"`),
];

function serializeInstance(node: DesignNode, master: DesignNode, depth: number, lines: string[]): void {
  const inner = "  ".repeat(depth + 1);
  lines.push(headerLine(node, depth), `${inner}instance "${escapeQuoted(node.instance!)}"`);
  if (!node.visible) lines.push(`${inner}hidden`);
  if (node.locked) lines.push(`${inner}locked`);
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

function stackLine({ dir, gap, pad, align = "start", justify = "start", padTop, padRight, padBottom, padLeft }: StackLayout): string {
  let line = `stack ${dir} gap ${formatNumber(gap)} pad ${formatNumber(pad)}`;
  if (align !== "start") line += ` align ${align}`;
  if (justify !== "start") line += ` justify ${justify}`;
  if (padTop !== undefined) line += ` pad-top ${formatNumber(padTop)}`;
  if (padRight !== undefined) line += ` pad-right ${formatNumber(padRight)}`;
  if (padBottom !== undefined) line += ` pad-bottom ${formatNumber(padBottom)}`;
  if (padLeft !== undefined) line += ` pad-left ${formatNumber(padLeft)}`;
  return line;
}

/** Everything about a layer that differs from a new one of its type. */
function propertyLines(node: DesignNode): string[] {
  const defaults = defaultsFor(node.type);
  const lines: string[] = [];
  const push = (line: string): void => void lines.push(line);
  const write = (key: keyof Override): void => {
    const written = LINES[key](node);
    if (typeof written === "string") lines.push(written);
    else lines.push(...written);
  };
  const { sizing, imageFocus, shadow } = node;

  if (node.master) push(quoted("master", node.master));
  if (node.instance) push(quoted("instance", node.instance));
  if (node.source) push(quoted("source", node.source));
  if (node.fill !== defaults.fill) write("fill");
  if (node.radius !== defaults.radius) write("radius");
  if (node.opacity !== defaults.opacity) write("opacity");
  if (node.border) write("border");

  if (node.stack) push(stackLine(node.stack));
  if (node.stack?.wrap && node.stack.dir === "row") push("wrap");
  if ((sizing?.x ?? "fixed") !== "fixed" || (sizing?.y ?? "fixed") !== "fixed") write("sizing");
  if (node.minW !== undefined) write("minW");
  if (node.maxW !== undefined) write("maxW");
  if (node.minH !== undefined) write("minH");
  if (node.maxH !== undefined) write("maxH");
  if (node.clip !== undefined && node.clip !== (node.type === "frame")) write("clip");

  if (node.slot !== undefined) push(quoted("slot", node.slot));
  if (node.properties?.length) push(`properties ${stableJson(node.properties)}`);
  if (node.props && Object.keys(node.props).length > 0) push(`props ${stableJson(node.props)}`);
  placementLines(node).forEach(push);
  if (node.component) push(`component ${node.component}`);
  if (!node.visible) push("hidden");
  if (node.locked) push("locked");

  if (node.fontWeight !== defaults.fontWeight) write("fontSize");
  else if (node.fontSize !== defaults.fontSize) push(numbers("size", node.fontSize));
  if (node.textColor !== defaults.textColor) write("textColor");
  if (node.align !== defaults.align) write("align");
  if (node.fontFamily) write("fontFamily");
  if (node.lineHeight !== undefined && node.lineHeight !== DEFAULT_LINE_HEIGHT) write("lineHeight");
  if (node.letterSpacing) write("letterSpacing");
  if (node.runs?.length) write("runs");
  // The parser takes the text of a text layer from its name, that of every other type from the model.
  if (node.text !== (node.type === "text" ? node.name : defaults.text)) write("text");
  if (node.textKey) write("textKey");
  if (node.icon) write("icon");

  if (node.image !== undefined) write("image");
  if (node.imageFit && node.imageFit !== "contain") write("imageFit");
  if (imageFocus && (imageFocus.x !== 0.5 || imageFocus.y !== 0.5)) write("imageFocus");
  if (node.imageCrop) write("imageCrop");
  if (shadow) push(numbers(`shadow ${shadow.color}`, shadow.x, shadow.y, shadow.blur, shadow.spread));

  if (node.selector) push(quoted("selector", node.selector));
  if (node.liveUrl) push(quoted("live-url", node.liveUrl));
  if (node.formSchema !== undefined) push(`jf-schema ${JSON.stringify(node.formSchema)}`);
  if (node.jsonforms) push(`jf ${JSON.stringify(node.jsonforms)}`);
  if (node.screen?.id !== undefined) push(quoted("screen", node.screen.id));
  if (node.screen?.state !== undefined) push(quoted("state", node.screen.state));
  if (node.screen?.start) push("start");
  if (node.link) write("link");
  noteLines(node).forEach(push);
  return lines;
}

/** Adds the lines of a layer and everything in it. */
export function serializeNode(node: DesignNode, depth: number, lines: string[], masters: ReadonlyMap<string, DesignNode>): void {
  const master = node.instance ? masters.get(node.instance) : undefined;
  if (master) {
    serializeInstance(node, master, depth, lines);
    return;
  }
  const inner = "  ".repeat(depth + 1);
  lines.push(headerLine(node, depth));
  for (const line of propertyLines(node)) lines.push(inner + line);
  for (const child of node.children) serializeNode(child, depth + 1, lines, masters);
  lines.push(`${"  ".repeat(depth)}}`);
}
