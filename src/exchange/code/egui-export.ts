// Writes a design as egui code: a small Rust module with one function per screen.

import { type DesignNode, textOfNode, type DesignDoc, createNode } from "../../core/design/model.ts";
import { rustString, snakeCase } from "./rust-text.ts";
import { DEFAULT_LINE_HEIGHT } from "../../core/design/text-metrics.ts";
import { resolveColor } from "../../core/design/tokens.ts";

/** "#rgb", "#rrggbb" (or "#rrggbbaa") as an RGB triple. */
export function hexColor(value: string): [number, number, number] | null {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value.trim());
  if (!match) return null;
  const hex = match[1].length === 3 ? [...match[1]].map((char) => char + char).join("") : match[1];
  return [Number.parseInt(hex.slice(0, 2), 16), Number.parseInt(hex.slice(2, 4), 16), Number.parseInt(hex.slice(4, 6), 16)];
}

const INDENT = "    ";

function textWidget(node: DesignNode): string {
  const text = rustString(textOfNode(node) || node.name);
  const notes: string[] = [];
  if (node.fontFamily) notes.push(`font ${node.fontFamily}`);
  if (node.lineHeight !== undefined && node.lineHeight !== DEFAULT_LINE_HEIGHT) notes.push(`line-height ${node.lineHeight}`);
  if (node.letterSpacing) notes.push(`letter-spacing ${node.letterSpacing}px`);
  if (node.runs && node.runs.length > 1) notes.push("runs");
  const suffix = notes.length > 0 ? ` // ${notes.join(", ")}` : "";
  if (node.fontSize >= 20) return `ui.heading(${text});${suffix}`;
  if (node.fontSize <= 12) return `ui.label(egui::RichText::new(${text}).small());${suffix}`;
  if (node.fontWeight >= 600) return `ui.label(egui::RichText::new(${text}).strong());${suffix}`;
  return `ui.label(${text});${suffix}`;
}

/** The label of a rectangle that stands for a button, or null when it is not one. */
function buttonLabel(node: DesignNode): string | null {
  const texts = node.children.filter((child) => child.type === "text" && child.visible);
  if (texts.length > 0)
    return (
      texts
        .map((child) => textOfNode(child))
        .join(" ")
        .trim() || node.name
    );
  if (node.link) return node.name;
  return null;
}

/** The call that opens the container a frame stands for. */
function openingOf({ name, stack }: DesignNode): string {
  if (/scroll/i.test(name)) return "egui::ScrollArea::vertical().show(ui, |ui| {";
  if (!stack) return "ui.group(|ui| {";
  const { dir, align = "start", justify = "start" } = stack;
  if (align === "start" && justify === "start") return dir === "row" ? "ui.horizontal(|ui| {" : "ui.vertical(|ui| {";
  const across = `egui::Align::${align === "center" ? "Center" : align === "start" ? "Min" : "Max"}`;
  return `ui.with_layout(egui::Layout::${dir === "row" ? "left_to_right" : "top_down"}(${across}), |ui| {`;
}

/** What a stack does that egui has no call for. */
function stackNotes({ stack }: DesignNode): string[] {
  if (!stack) return [];
  const { align = "start", justify = "start" } = stack;
  const isUneven = [stack.padTop, stack.padRight, stack.padBottom, stack.padLeft].some((pad) => pad !== undefined);
  return [...(align !== "start" ? [`align ${align}`] : []), ...(justify !== "start" ? [`justify ${justify}`] : []), ...(isUneven ? ["uneven padding"] : [])];
}

const block = (opening: string, inside: string[], closing: string): string[] => [opening, ...inside.map((line) => INDENT + line), closing];

function frameLines(node: DesignNode): string[] {
  const notes = stackNotes(node);
  return block(openingOf(node), [...(notes.length > 0 ? [`// stack: ${notes.join(", ")}`] : []), ...childLines(node)], "});");
}

function textLines(node: DesignNode): string[] {
  if (!node.link) return [textWidget(node)];
  const { screen, state } = node.link;
  const text = rustString(textOfNode(node) || node.name);
  return block(`if ui.link(${text}).clicked() {`, [`// TODO: navigate to ${screen}${state ? ` (${state})` : ""}`], "}");
}

function rectLines(node: DesignNode): string[] {
  const label = buttonLabel(node);
  if (label !== null)
    return block(`if ui.button(${rustString(label)}).clicked() {`, [`// TODO: handle the click${node.link ? ` (goes to ${node.link.screen})` : ""}`], "}");
  return node.children.length > 0 ? block("ui.group(|ui| {", childLines(node), "});") : ["ui.separator();"];
}

const iconLines = ({ name }: DesignNode): string[] => [`// icon: ${name}`, `ui.label(${rustString(name)});`];

const LINES: Record<DesignNode["type"], (node: DesignNode) => string[]> = {
  frame: frameLines,
  text: textLines,
  rect: rectLines,
  ellipse: () => ["ui.spinner();"],
  icon: iconLines,
  image: iconLines,
};

function childLines(parent: DesignNode): string[] {
  const gap = parent.stack?.gap ?? 0;
  const children = parent.children.filter((child) => child.visible);
  return children.flatMap((child, index) => [
    ...LINES[child.type](child),
    ...(gap > 0 && index < children.length - 1 ? [`ui.add_space(${gap.toFixed(1)});`] : []),
  ]);
}

function tokenConstants(doc: DesignDoc): string[] {
  return Object.entries(doc.tokens).flatMap(([name, value]) => {
    const rgb = hexColor(resolveColor(doc, value));
    const constant = name
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^([0-9])/, "_$1");
    return rgb ? [`pub const ${constant || "TOKEN"}: egui::Color32 = egui::Color32::from_rgb(${rgb.join(", ")});`] : [];
  });
}

/** The screens with the names of their functions; layers beside the screens become one of their own. */
function screensOf(doc: DesignDoc): Array<{ node: DesignNode; fn: string }> {
  const used = new Set<string>();
  const unique = (base: string): string => {
    let fn = base;
    for (let index = 2; used.has(fn); index += 1) fn = `${base}_${index}`;
    used.add(fn);
    return fn;
  };
  const visible = doc.root.filter((node) => node.visible);
  const screens = visible.filter((node) => node.type === "frame").map((node) => ({ node, fn: unique(snakeCase(node.name)) }));
  const loose = visible.filter((node) => node.type !== "frame");
  if (loose.length === 0) return screens;
  const main = createNode("frame", { name: "Main", stack: { dir: "column", gap: 8, pad: 12 }, children: loose });
  return [...screens, { node: main, fn: unique("main") }];
}

/**
 * The design as an egui module: color tokens as constants, one function per
 * screen and a `show` that calls the start screen. egui is flow-based, so the
 * absolute canvas coordinates are not emitted - the layer order and stacks
 * become the widget order.
 */
export function exportEgui(doc: DesignDoc): string {
  const screens = screensOf(doc);
  const start = screens.find(({ node }) => node.screen?.start) ?? screens[0];
  const sections = [
    [
      `// Generated from ${rustString(doc.name || "untitled")} by Slate.`,
      "// egui target: add this module to an eframe/egui app and call the screen you need.",
    ],
    ["use eframe::egui;"],
    tokenConstants(doc),
    ...screens.map(({ node, fn }) => [`/// Screen: ${node.name || "Screen"}`, ...block(`pub fn ${fn}(ui: &mut egui::Ui) {`, childLines(node), "}")]),
    start
      ? [
          "/// Shows the start screen - swap the call for another screen function.",
          ...block("pub fn show(ctx: &egui::Context) {", block("egui::CentralPanel::default().show(ctx, |ui| {", [`${start.fn}(ui);`], "});"), "}"),
        ]
      : [],
  ];
  return `${sections
    .filter((lines) => lines.length > 0)
    .map((lines) => lines.join("\n"))
    .join("\n\n")}\n`;
}
