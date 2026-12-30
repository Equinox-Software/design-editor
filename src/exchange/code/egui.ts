// egui (Rust) bridge: the design tree ⇄ egui code. Export writes a small Rust
// module with one function per screen; import parses the common egui builder
// calls back into frames and widgets. Pure data in, pure text out - no DOM.

import { createDoc, createNode, textOfNode, type DesignDoc, type DesignNode, type StackLayout } from "../../core/design/model.ts";
import { resolveColor } from "../../core/design/tokens.ts";
import { childPositions } from "../../core/geometry/stack-layout.ts";

const RUST_KEYWORDS = new Set([
  "as",
  "async",
  "await",
  "break",
  "const",
  "continue",
  "crate",
  "dyn",
  "else",
  "enum",
  "extern",
  "false",
  "fn",
  "for",
  "if",
  "impl",
  "in",
  "let",
  "loop",
  "match",
  "mod",
  "move",
  "mut",
  "pub",
  "ref",
  "return",
  "self",
  "static",
  "struct",
  "super",
  "trait",
  "true",
  "type",
  "unsafe",
  "use",
  "where",
  "while",
]);

/** A valid Rust identifier in snake_case, never a keyword. */
export function snakeCase(name: string, fallback = "screen"): string {
  const spaced = name.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
  let out = spaced
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((word) => word.toLowerCase())
    .join("_");
  if (!out) out = fallback;
  if (/^[0-9]/.test(out)) out = `_${out}`;
  if (RUST_KEYWORDS.has(out)) out = `${out}_ui`;
  return out;
}

/** A Rust string literal, escaped the way Rust reads it back. */
export function rustString(text: string): string {
  let out = '"';
  for (const char of text) {
    if (char === '"') out += '\\"';
    else if (char === "\\") out += "\\\\";
    else if (char === "\n") out += "\\n";
    else if (char === "\t") out += "\\t";
    else if (char === "\r") out += "\\r";
    else if (char < " ") out += `\\u{${(char.codePointAt(0) ?? 0).toString(16)}}`;
    else out += char;
  }
  return `${out}"`;
}

/** "#rgb", "#rrggbb" (or "#rrggbbaa") as an RGB triple. */
export function hexColor(value: string): [number, number, number] | null {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value.trim());
  if (!match) return null;
  const hex = match[1].length === 3 ? [...match[1]].map((char) => char + char).join("") : match[1];
  return [Number.parseInt(hex.slice(0, 2), 16), Number.parseInt(hex.slice(2, 4), 16), Number.parseInt(hex.slice(4, 6), 16)];
}

const indent = (depth: number): string => "    ".repeat(depth);

function textWidget(node: DesignNode): string {
  const text = rustString(textOfNode(node) || node.name);
  const notes: string[] = [];
  if (node.fontFamily) notes.push(`font ${node.fontFamily}`);
  if (node.lineHeight !== undefined && node.lineHeight !== 1.3) notes.push(`line-height ${node.lineHeight}`);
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

function renderNode(node: DesignNode, depth: number, lines: string[]): void {
  const pad = indent(depth);
  if (!node.visible) return;

  if (node.type === "frame") {
    const stack = node.stack;
    const align = stack?.align ?? "start";
    const justify = stack?.justify ?? "start";
    const customLayout = align !== "start" || justify !== "start";
    const cross = align === "center" ? "egui::Align::Center" : align === "end" || align === "stretch" ? "egui::Align::Max" : "egui::Align::Min";
    const open = /scroll/i.test(node.name)
      ? "egui::ScrollArea::vertical().show(ui, |ui| {"
      : stack?.dir === "row"
        ? customLayout
          ? `ui.with_layout(egui::Layout::left_to_right(${cross}), |ui| {`
          : "ui.horizontal(|ui| {"
        : stack?.dir === "column"
          ? customLayout
            ? `ui.with_layout(egui::Layout::top_down(${cross}), |ui| {`
            : "ui.vertical(|ui| {"
          : "ui.group(|ui| {";
    lines.push(`${pad}${open}`);
    const notes: string[] = [];
    if (align !== "start") notes.push(`align ${align}`);
    if (justify !== "start") notes.push(`justify ${justify}`);
    if (stack && (stack.padTop !== undefined || stack.padRight !== undefined || stack.padBottom !== undefined || stack.padLeft !== undefined))
      notes.push("uneven padding");
    if (notes.length > 0) lines.push(`${indent(depth + 1)}// stack: ${notes.join(", ")}`);
    renderChildren(node, depth + 1, lines);
    lines.push(`${pad}});`);
    return;
  }

  if (node.type === "text") {
    if (node.link) {
      lines.push(`${pad}if ui.link(${rustString(textOfNode(node) || node.name)}).clicked() {`);
      lines.push(`${pad}    // TODO: navigate to ${node.link.screen}${node.link.state ? ` (${node.link.state})` : ""}`);
      lines.push(`${pad}}`);
      return;
    }
    lines.push(`${pad}${textWidget(node)}`);
    return;
  }

  if (node.type === "rect") {
    const label = buttonLabel(node);
    if (label !== null) {
      lines.push(`${pad}if ui.button(${rustString(label)}).clicked() {`);
      lines.push(`${pad}    // TODO: handle the click${node.link ? ` (goes to ${node.link.screen})` : ""}`);
      lines.push(`${pad}}`);
    } else if (node.children.length > 0) {
      lines.push(`${pad}ui.group(|ui| {`);
      renderChildren(node, depth + 1, lines);
      lines.push(`${pad}});`);
    } else {
      lines.push(`${pad}ui.separator();`);
    }
    return;
  }

  if (node.type === "ellipse") {
    lines.push(`${pad}ui.spinner();`);
    return;
  }

  lines.push(`${pad}// icon: ${node.name}`);
  lines.push(`${pad}ui.label(${rustString(node.name)});`);
}

function renderChildren(parent: DesignNode, depth: number, lines: string[]): void {
  const children = parent.children.filter((child) => child.visible);
  const gap = parent.stack?.gap ?? 0;
  children.forEach((child, index) => {
    renderNode(child, depth, lines);
    if (gap > 0 && index < children.length - 1) lines.push(`${indent(depth)}ui.add_space(${gap.toFixed(1)});`);
  });
}

/**
 * The design as an egui module: color tokens as constants, one function per
 * screen and a `show` that calls the start screen. egui is flow-based, so the
 * absolute canvas coordinates are not emitted - the layer order and stacks
 * become the widget order.
 */
export function exportEgui(doc: DesignDoc): string {
  const lines: string[] = [];
  lines.push(`// Generated from ${rustString(doc.name || "untitled")} by Slate.`);
  lines.push("// egui target: add this module to an eframe/egui app and call the screen you need.");
  lines.push("");
  lines.push("use eframe::egui;");
  lines.push("");

  for (const [name, value] of Object.entries(doc.tokens)) {
    const rgb = hexColor(resolveColor(doc, value));
    if (!rgb) continue;
    const constant =
      name
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "_")
        .replace(/^([0-9])/, "_$1") || "TOKEN";
    lines.push(`pub const ${constant}: egui::Color32 = egui::Color32::from_rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]});`);
  }
  if (lines.at(-1) !== "") lines.push("");

  const screens: Array<{ node: DesignNode; fn: string }> = [];
  const used = new Set<string>();
  const unique = (base: string): string => {
    let fn = base;
    for (let index = 2; used.has(fn); index++) fn = `${base}_${index}`;
    used.add(fn);
    return fn;
  };

  for (const node of doc.root) {
    if (node.type !== "frame" || !node.visible) continue;
    screens.push({ node, fn: unique(snakeCase(node.name)) });
  }
  const loose = doc.root.filter((node) => node.type !== "frame" && node.visible);
  if (loose.length > 0) {
    const main = createNode("frame", { name: "Main", stack: { dir: "column", gap: 8, pad: 12 }, children: loose });
    screens.push({ node: main, fn: unique("main") });
  }

  for (const screen of screens) {
    lines.push(`/// Screen: ${screen.node.name || "Screen"}`);
    lines.push(`pub fn ${screen.fn}(ui: &mut egui::Ui) {`);
    renderChildren(screen.node, 1, lines);
    lines.push("}");
    lines.push("");
  }

  const start = screens.find((screen) => screen.node.screen?.start) ?? screens[0];
  if (start) {
    lines.push("/// Shows the start screen - swap the call for another screen function.");
    lines.push("pub fn show(ctx: &egui::Context) {");
    lines.push("    egui::CentralPanel::default().show(ctx, |ui| {");
    lines.push(`        ${start.fn}(ui);`);
    lines.push("    });");
    lines.push("}");
  }

  while (lines.length > 0 && lines.at(-1) === "") lines.pop();
  return `${lines.join("\n")}\n`;
}

// ------------------------------------------------------------------- import

const ROW_STACK: StackLayout = { dir: "row", gap: 8, pad: 8 };
const COLUMN_STACK: StackLayout = { dir: "column", gap: 8, pad: 12 };

interface ContainerSpec {
  name: string;
  stack: StackLayout;
}

interface OpenFrame {
  node: DesignNode;
  parent: DesignNode | null;
}

function stringLiteral(text: string): string | null {
  const match = /"((?:[^"\\]|\\.)*)"/.exec(text);
  if (!match) return null;
  return match[1].replace(/\\(u\{([0-9a-f]+)\}|.)/gi, (_all, code: string, hex?: string) => {
    if (hex) return String.fromCodePoint(Number.parseInt(hex, 16));
    if (code === "n") return "\n";
    if (code === "t") return "\t";
    if (code === "r") return "\r";
    return code;
  });
}

function humanize(name: string): string {
  const words = name.split(/[_\s-]+/).filter(Boolean);
  if (words.length === 0) return "Screen";
  return words.map((word, index) => (index === 0 ? word[0].toUpperCase() + word.slice(1) : word)).join(" ");
}

/** The egui container a statement before `{` opens, if it is one. */
function classifyOpen(head: string): ContainerSpec | null {
  const title = stringLiteral(head);
  if (/TopBottomPanel::top/.test(head)) return { name: "Top bar", stack: COLUMN_STACK };
  if (/TopBottomPanel::bottom/.test(head)) return { name: "Bottom bar", stack: COLUMN_STACK };
  if (/SidePanel::left/.test(head)) return { name: "Sidebar", stack: COLUMN_STACK };
  if (/SidePanel::right/.test(head)) return { name: "Right panel", stack: COLUMN_STACK };
  if (/CentralPanel/.test(head)) return { name: "Main", stack: COLUMN_STACK };
  if (/Window::new/.test(head)) return { name: title ?? "Window", stack: COLUMN_STACK };
  if (/ScrollArea/.test(head)) return { name: "Scroll", stack: COLUMN_STACK };
  if (/Grid::new/.test(head)) return { name: "Grid", stack: COLUMN_STACK };
  if (/ComboBox/.test(head)) return { name: title ? `Combo: ${title}` : "Combo", stack: COLUMN_STACK };
  if (/CollapsingHeader|ui\.collapsing/.test(head)) return { name: title ?? "Section", stack: COLUMN_STACK };
  if (/ui\.horizontal_wrapped|ui\.horizontal\s*\(/.test(head)) return { name: "Row", stack: ROW_STACK };
  if (/ui\.vertical\s*\(/.test(head)) return { name: "Column", stack: COLUMN_STACK };
  if (/ui\.group/.test(head)) return { name: "Group", stack: COLUMN_STACK };
  return null;
}

/** The name of a `fn ...(..., ui: &mut egui::Ui)` function, if the head is one. */
function uiFunctionName(head: string): string | null {
  const match = /\bfn\s+(\w+)\s*\(([^)]*)\)/.exec(head);
  if (!match) return null;
  if (!/&\s*mut\s+(?:egui::)?Ui\b/.test(match[2])) return null;
  return match[1];
}

/**
 * egui code as a design. It reads the builder calls that carry UI structure -
 * panels, windows, scroll areas, rows, columns, groups, headings, labels,
 * buttons, separators, spinners - and ignores everything else, so a real app
 * file imports as a usable sketch instead of failing on the parts it does not
 * model.
 */
export function importEgui(source: string, name = "egui"): DesignDoc {
  const doc = createDoc(name);
  const braces: Array<OpenFrame | null> = [];
  let buffer = "";

  const current = (): DesignNode | null => {
    for (let index = braces.length - 1; index >= 0; index--) {
      const frame = braces[index];
      if (frame) return frame.node;
    }
    return null;
  };

  const pushFrame = (spec: ContainerSpec | null, fnName: string | null): OpenFrame => {
    const parent = current();
    const node = createNode("frame", {
      name: fnName ? humanize(fnName) : (spec?.name ?? "Frame"),
      stack: { ...(spec?.stack ?? COLUMN_STACK) },
      fill: "#FFFFFF",
      radius: 10,
    });
    if (parent) parent.children.push(node);
    else doc.root.push(node);
    return { node, parent };
  };

  const layoutFrame = (node: DesignNode): void => {
    const stack = node.stack ?? COLUMN_STACK;
    const { dir, gap, pad } = stack;
    const count = node.children.length;
    if (dir === "row") {
      node.w = Math.max(60, Math.round(node.children.reduce((sum, child) => sum + child.w, 0) + gap * Math.max(0, count - 1) + pad * 2));
      node.h = Math.max(32, Math.round(Math.max(0, ...node.children.map((child) => child.h)) + pad * 2));
    } else {
      node.w = Math.max(60, Math.round(Math.max(0, ...node.children.map((child) => child.w)) + pad * 2));
      node.h = Math.max(32, Math.round(node.children.reduce((sum, child) => sum + child.h, 0) + gap * Math.max(0, count - 1) + pad * 2));
    }
    const positions = childPositions(node);
    for (const child of node.children) {
      const local = positions.get(child.id);
      if (local) {
        child.x = local.x;
        child.y = local.y;
      }
    }
  };

  const closeFrame = (frame: OpenFrame): void => {
    if (frame.node.children.length === 0) {
      // An empty container says nothing in a design; keep the canvas readable.
      const siblings = frame.parent ? frame.parent.children : doc.root;
      const index = siblings.indexOf(frame.node);
      if (index >= 0) siblings.splice(index, 1);
      return;
    }
    layoutFrame(frame.node);
  };

  const ensureParent = (): DesignNode => {
    const parent = current();
    if (parent) return parent;
    const main = pushFrame({ name: "Main", stack: COLUMN_STACK }, null);
    braces.push(main);
    return main.node;
  };

  const addText = (text: string, fontSize = 14, fontWeight = 400): void => {
    if (!text) return;
    const node = createNode("text", {
      name: text.slice(0, 24),
      text,
      fontSize,
      fontWeight,
      w: Math.max(40, Math.round(text.length * fontSize * 0.55)),
      h: fontSize + 8,
    });
    ensureParent().children.push(node);
  };

  const addButton = (text: string): void => {
    const label = text || "Button";
    const fontSize = 14;
    const textWidth = Math.max(30, Math.round(label.length * fontSize * 0.55));
    const button = createNode("rect", { name: label, w: textWidth + 24, h: 30, radius: 6 });
    button.children.push(createNode("text", { name: label, text: label, fontSize, w: textWidth, h: fontSize + 6, x: 12, y: 7, align: "center" }));
    ensureParent().children.push(button);
  };

  const addLeaf = (statement: string): void => {
    const text = stringLiteral(statement) ?? "";
    if (/ui\.heading\s*\(/.test(statement)) addText(text, 22, 600);
    else if (/ui\.label\s*\(/.test(statement) || /ui\.small\s*\(/.test(statement)) {
      addText(text, /ui\.small\s*\(/.test(statement) ? 12 : 14, /\.strong\(\)/.test(statement) ? 600 : 400);
    } else if (/ui\.(?:small_)?button\s*\(/.test(statement)) addButton(text);
    else if (/ui\.link\s*\(/.test(statement)) addText(text, 14);
    else if (/ui\.checkbox\s*\(/.test(statement)) addText(text ? `☐ ${text}` : "☐", 14);
    else if (/ui\.separator\s*\(/.test(statement)) {
      ensureParent().children.push(createNode("rect", { name: "Separator", w: 240, h: 1, radius: 0, fill: "#D9D6CE" }));
    } else if (/ui\.spinner\s*\(/.test(statement)) {
      ensureParent().children.push(createNode("ellipse", { name: "Spinner", w: 24, h: 24 }));
    } else if (/ComboBox/.test(statement)) addText(text ? `Combo: ${text}` : "Combo", 14);
    else if (/Slider::new/.test(statement)) addText(text ? `Slider: ${text}` : "Slider", 14);
    else if (/TextEdit/.test(statement)) addText(text || "Text input", 14);
    else if (/selectable_(?:value|label)\s*\(/.test(statement)) addText(text, 14);
  };

  const openFrame = (head: string): OpenFrame | null => {
    const spec = classifyOpen(head);
    const fnName = uiFunctionName(head);
    if (!spec && !fnName) return null;
    return pushFrame(spec, fnName);
  };

  for (let index = 0; index < source.length; index++) {
    const char = source[index];

    if (char === '"') {
      // Copy the whole literal into the statement so labels keep their text.
      let end = index + 1;
      while (end < source.length && source[end] !== '"') {
        if (source[end] === "\\") end++;
        end++;
      }
      buffer += source.slice(index, end + 1);
      index = end;
      continue;
    }
    if (char === "/" && source[index + 1] === "/") {
      while (index < source.length && source[index] !== "\n") index++;
      buffer += " ";
      continue;
    }
    if (char === "/" && source[index + 1] === "*") {
      const end = source.indexOf("*/", index + 2);
      index = end < 0 ? source.length : end + 1;
      buffer += " ";
      continue;
    }
    if (char === "{") {
      const head = buffer.trim();
      const frame = openFrame(head);
      // Widgets that wrap a block (`if ui.button(..).clicked() {`) still count.
      if (!frame) addLeaf(head);
      braces.push(frame);
      buffer = "";
      continue;
    }
    if (char === "}") {
      const frame = braces.pop();
      if (frame) closeFrame(frame);
      buffer = "";
      continue;
    }
    if (char === ";") {
      addLeaf(buffer.trim());
      buffer = "";
      continue;
    }
    buffer += char;
  }
  addLeaf(buffer.trim());

  // Unbalanced braces still close their frames, so a snippet never gets lost.
  while (braces.length > 0) {
    const frame = braces.pop();
    if (frame) closeFrame(frame);
  }

  let x = 40;
  for (const root of doc.root) {
    root.x = x;
    root.y = 40;
    x += root.w + 60;
  }
  return doc;
}
