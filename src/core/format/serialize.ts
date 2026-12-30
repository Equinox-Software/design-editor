// Writes a design as .slate text, always in the same way, so versions differ only in what was changed.

import { DEFAULT_LINE_HEIGHT } from "../design/text-metrics.ts";
import { mastersOf, OVERRIDABLE, type Override, overridesOf } from "../components/instances.ts";
import { createNode, type DesignDoc, type DesignNode, DEVICES, type IconRef, type NodeLink, type NodeType, OWN_AUTHOR } from "../design/model.ts";
import { escapeQuoted, formatNumber, requirementLine, stableJson, storyLines } from "./text.ts";
import { walkNodes } from "../design/tree.ts";
import { partKeys } from "../components/component-properties.ts";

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
    else if (key === "fontSize" || (key === "fontWeight" && !("fontSize" in changes)))
      lines.push(`size ${formatNumber(node.fontSize)} ${formatNumber(node.fontWeight)}`);
    else if (key === "align") lines.push(`align ${node.align}`);
    else if (key === "fontFamily") lines.push(node.fontFamily ? `font-family "${escapeQuoted(node.fontFamily)}"` : "font-family none");
    else if (key === "lineHeight") lines.push(`line-height ${formatNumber(node.lineHeight ?? DEFAULT_LINE_HEIGHT)}`);
    else if (key === "letterSpacing") lines.push(`letter-spacing ${formatNumber(node.letterSpacing ?? 0)}`);
    else if (key === "runs") lines.push(`runs ${stableJson(node.runs ?? [])}`);
    else if (key === "imageFit") lines.push(`image-fit ${node.imageFit ?? "contain"}`);
    else if (key === "imageFocus") lines.push(`image-focus ${formatNumber(node.imageFocus?.x ?? 0.5)} ${formatNumber(node.imageFocus?.y ?? 0.5)}`);
    else if (key === "imageCrop")
      lines.push(
        node.imageCrop
          ? `image-crop ${formatNumber(node.imageCrop.x)} ${formatNumber(node.imageCrop.y)} ${formatNumber(node.imageCrop.w)} ${formatNumber(node.imageCrop.h)}`
          : "image-crop none",
      );
    else if (key === "sizing") lines.push(`sizing ${node.sizing?.x ?? "fixed"} ${node.sizing?.y ?? "fixed"}`);
    else if (key === "minW" || key === "maxW" || key === "minH" || key === "maxH") {
      const current = node[key];
      if (current !== undefined)
        lines.push(`${key === "minW" ? "min-w" : key === "maxW" ? "max-w" : key === "minH" ? "min-h" : "max-h"} ${formatNumber(current)}`);
    } else if (key === "clip") lines.push(node.clip === false ? "unclip" : "clip");
  }
  return lines;
}

const iconLine = (icon: IconRef): string => `icon iconify ${icon.set} ${icon.name}`;
const linkLines = (link: NodeLink): string[] =>
  [link, ...(link.or ?? [])].map(
    ({ screen, state, when }, index) =>
      `${index === 0 ? "link" : "or"} "${escapeQuoted(screen)}"${state === undefined ? "" : ` state "${escapeQuoted(state)}"`}${when === undefined ? "" : ` when "${escapeQuoted(when)}"`}`,
  );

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
  if (node.locked) push("locked");
  if (node.fontSize !== defaults.fontSize || node.fontWeight !== defaults.fontWeight) {
    const weight = node.fontWeight !== defaults.fontWeight ? ` ${formatNumber(node.fontWeight)}` : "";
    push(`size ${formatNumber(node.fontSize)}${weight}`);
  }
  if (node.textColor !== defaults.textColor) push(`color ${node.textColor}`);
  if (node.align !== defaults.align) push(`align ${node.align}`);
  if (node.fontFamily) push(`font-family "${escapeQuoted(node.fontFamily)}"`);
  if (node.lineHeight !== undefined && node.lineHeight !== DEFAULT_LINE_HEIGHT) push(`line-height ${formatNumber(node.lineHeight)}`);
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
  if (node.imageFocus && (node.imageFocus.x !== 0.5 || node.imageFocus.y !== 0.5))
    push(`image-focus ${formatNumber(node.imageFocus.x)} ${formatNumber(node.imageFocus.y)}`);
  if (node.imageCrop)
    push(`image-crop ${formatNumber(node.imageCrop.x)} ${formatNumber(node.imageCrop.y)} ${formatNumber(node.imageCrop.w)} ${formatNumber(node.imageCrop.h)}`);
  if (node.shadow)
    push(
      `shadow ${node.shadow.color} ${formatNumber(node.shadow.x)} ${formatNumber(node.shadow.y)} ${formatNumber(node.shadow.blur)} ${formatNumber(node.shadow.spread)}`,
    );
  if (node.selector) push(`selector "${escapeQuoted(node.selector)}"`);
  if (node.liveUrl) push(`live-url "${escapeQuoted(node.liveUrl)}"`);
  if (node.formSchema !== undefined) push(`jf-schema ${JSON.stringify(node.formSchema)}`);
  if (node.jsonforms) push(`jf ${JSON.stringify(node.jsonforms)}`);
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
    for (const line of JSON.stringify(doc.jsonforms.dataSchema, null, 2).split("\n")) lines.push(`  ${line}`);
    lines.push("}");
  }

  if (doc.jsonforms?.module) lines.push("", `jf-module ${JSON.stringify(doc.jsonforms.module)}`);

  if (doc.jsonforms?.messages && Object.keys(doc.jsonforms.messages).length > 0) lines.push("", `jf-messages ${stableJson(doc.jsonforms.messages)}`);

  if (doc.i18n) {
    lines.push("", `language ${doc.i18n.language}`);
    for (const [language, texts] of Object.entries(doc.i18n.texts).sort(([a], [b]) => a.localeCompare(b))) {
      lines.push(
        "",
        `translations ${language} {`,
        ...Object.keys(texts)
          .sort()
          .map((key) => `  "${escapeQuoted(key)}" "${escapeQuoted(texts[key])}"`),
        "}",
      );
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
  const images = Object.keys(doc.images ?? {})
    .filter((name) => used.has(name))
    .sort();
  if (images.length > 0) lines.push("", ...images.map((name) => `image-data "${escapeQuoted(name)}" ${doc.images![name]}`));

  const comments = doc.comments ?? [];
  if (comments.length > 0) {
    lines.push("");
    comments.forEach((comment, index) => {
      if (index > 0) lines.push("");
      const meta: string[] = [];
      if (comment.author !== OWN_AUTHOR) meta.push(`author "${escapeQuoted(comment.author)}"`);
      if (comment.resolved) meta.push("resolved");
      lines.push(`comment ${formatNumber(comment.x)} ${formatNumber(comment.y)}${meta.length > 0 ? ` ${meta.join(" ")}` : ""} {`);
      for (const bodyLine of comment.text.split("\n")) if (comment.text !== "") lines.push(bodyLine === "" ? "" : `  ${bodyLine}`);
      for (const reply of comment.replies ?? []) {
        if (comment.text !== "" && comment.replies?.[0] === reply) lines.push("");
        lines.push(`  reply "${escapeQuoted(reply.author)}" {`);
        for (const replyLine of reply.text.split("\n")) if (reply.text !== "") lines.push(replyLine === "" ? "" : `    ${replyLine}`);
        lines.push("  }");
      }
      lines.push("}");
    });
  }

  if (doc.requirements?.length) lines.push("", ...doc.requirements.map(requirementLine));

  for (const story of doc.stories ?? []) lines.push("", `story "${escapeQuoted(story.name)}" {`, ...storyLines(story).map((line) => `  ${line}`), "}");

  if (doc.root.length > 0) {
    lines.push("");
    const masters = mastersOf(doc);
    for (const node of doc.root) serializeNode(node, 0, lines, masters);
  }

  return `${lines.join("\n")}\n`;
}
