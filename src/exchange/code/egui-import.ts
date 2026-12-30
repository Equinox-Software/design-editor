// Reads the common egui builder calls back into frames and widgets.

import { type StackLayout, type DesignNode, type DesignDoc, createDoc, createNode } from "../../core/design/model.ts";
import { stringLiteral } from "./rust-text.ts";
import { childPositions } from "../../core/geometry/stack-layout.ts";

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

function humanize(name: string): string {
  const words = name.split(/[_\s-]+/).filter(Boolean);
  if (words.length === 0) return "Screen";
  return words.map((word, index) => (index === 0 ? word[0].toUpperCase() + word.slice(1) : word)).join(" ");
}

/** The egui containers by the call that opens them; `titled` ones are named by their first text. */
const CONTAINERS: ReadonlyArray<[call: RegExp, name: string, titled?: (title: string) => string]> = [
  [/TopBottomPanel::top/, "Top bar"],
  [/TopBottomPanel::bottom/, "Bottom bar"],
  [/SidePanel::left/, "Sidebar"],
  [/SidePanel::right/, "Right panel"],
  [/CentralPanel/, "Main"],
  [/Window::new/, "Window", (title) => title],
  [/ScrollArea/, "Scroll"],
  [/Grid::new/, "Grid"],
  [/ComboBox/, "Combo", (title) => `Combo: ${title}`],
  [/CollapsingHeader|ui\.collapsing/, "Section", (title) => title],
  [/ui\.horizontal_wrapped|ui\.horizontal\s*\(/, "Row"],
  [/ui\.vertical\s*\(/, "Column"],
  [/ui\.group/, "Group"],
];

/** The egui container a statement before `{` opens, if it is one. */
function classifyOpen(head: string): ContainerSpec | null {
  const container = CONTAINERS.find(([call]) => call.test(head));
  if (!container) return null;
  const [, name, titled] = container;
  const title = titled && stringLiteral(head);
  return { name: titled && title ? titled(title) : name, stack: name === "Row" ? ROW_STACK : COLUMN_STACK };
}

/** The name of a `fn ...(..., ui: &mut egui::Ui)` function, if the head is one. */
function uiFunctionName(head: string): string | null {
  const match = /\bfn\s+(\w+)\s*\(([^)]*)\)/.exec(head);
  if (!match) return null;
  if (!/&\s*mut\s+(?:egui::)?Ui\b/.test(match[2])) return null;
  return match[1];
}

function textNode(text: string, fontSize = 14, fontWeight = 400): DesignNode | null {
  if (!text) return null;
  const w = Math.max(40, Math.round(text.length * fontSize * 0.55));
  return createNode("text", { name: text.slice(0, 24), text, fontSize, fontWeight, w, h: fontSize + 8 });
}

function buttonNode(text: string): DesignNode {
  const label = text || "Button";
  const fontSize = 14;
  const w = Math.max(30, Math.round(label.length * fontSize * 0.55));
  const button = createNode("rect", { name: label, w: w + 24, h: 30, radius: 6 });
  button.children.push(createNode("text", { name: label, text: label, fontSize, w, h: fontSize + 6, x: 12, y: 7, align: "center" }));
  return button;
}

/** The egui widgets by their call, and the layer each becomes; the first match counts. */
const WIDGETS: ReadonlyArray<[call: RegExp, create: (text: string, statement: string) => DesignNode | null]> = [
  [/ui\.heading\s*\(/, (text) => textNode(text, 22, 600)],
  [/ui\.small\s*\(/, (text, statement) => textNode(text, 12, weightOf(statement))],
  [/ui\.label\s*\(/, (text, statement) => textNode(text, 14, weightOf(statement))],
  [/ui\.(?:small_)?button\s*\(/, buttonNode],
  [/ui\.link\s*\(/, (text) => textNode(text)],
  [/ui\.checkbox\s*\(/, (text) => textNode(text ? `☐ ${text}` : "☐")],
  [/ui\.separator\s*\(/, () => createNode("rect", { name: "Separator", w: 240, h: 1, radius: 0, fill: "#D9D6CE" })],
  [/ui\.spinner\s*\(/, () => createNode("ellipse", { name: "Spinner", w: 24, h: 24 })],
  [/ComboBox/, (text) => textNode(text ? `Combo: ${text}` : "Combo")],
  [/Slider::new/, (text) => textNode(text ? `Slider: ${text}` : "Slider")],
  [/TextEdit/, (text) => textNode(text || "Text input")],
  [/selectable_(?:value|label)\s*\(/, (text) => textNode(text)],
];

const weightOf = (statement: string): number => (/\.strong\(\)/.test(statement) ? 600 : 400);

function widgetNode(statement: string): DesignNode | null {
  const create = WIDGETS.find(([call]) => call.test(statement))?.[1];
  return create?.(stringLiteral(statement) ?? "", statement) ?? null;
}

/** The statements of Rust code without its comments, with the sign each ends at. */
function* statements(source: string): Generator<{ text: string; end: string }> {
  let text = "";
  for (const [part] of source.matchAll(/"(?:[^"\\]|\\[^])*(?:"|\\?$)|\/\/[^\n]*\n?|\/\*[^]*?(?:\*\/|$)|[^]/g)) {
    if (part.startsWith("//") || part.startsWith("/*")) text += " ";
    else if (part === "{" || part === "}" || part === ";") {
      yield { text: text.trim(), end: part };
      text = "";
    } else text += part;
  }
  yield { text: text.trim(), end: "" };
}

/** Makes a frame as large as its layers need and puts them in their places. */
function layoutFrame(node: DesignNode): void {
  const { dir, gap, pad } = node.stack ?? COLUMN_STACK;
  const widths = node.children.map((child) => child.w);
  const heights = node.children.map((child) => child.h);
  const along = (sizes: number[]): number => sizes.reduce((sum, size) => sum + size, 0) + gap * Math.max(0, sizes.length - 1) + pad * 2;
  const across = (sizes: number[]): number => Math.max(0, ...sizes) + pad * 2;
  node.w = Math.max(60, Math.round(dir === "row" ? along(widths) : across(widths)));
  node.h = Math.max(32, Math.round(dir === "row" ? across(heights) : along(heights)));
  const positions = childPositions(node);
  for (const child of node.children) {
    const place = positions.get(child.id);
    if (place) Object.assign(child, { x: place.x, y: place.y });
  }
}

/** Builds the layers while the braces of the code open and close. */
class LayerBuilder {
  /** What each open brace stands for; null for those that open no container. */
  private readonly braces: Array<OpenFrame | null> = [];

  constructor(private readonly root: DesignNode[]) {}

  open(head: string): void {
    const spec = classifyOpen(head);
    const fnName = uiFunctionName(head);
    // Widgets that wrap a block (`if ui.button(..).clicked() {`) still count.
    if (!spec && !fnName) this.addWidget(head);
    this.braces.push(spec || fnName ? this.addFrame(fnName ? humanize(fnName) : spec!.name, spec?.stack ?? COLUMN_STACK) : null);
  }

  close(): void {
    const frame = this.braces.pop();
    if (!frame) return;
    if (frame.node.children.length > 0) {
      layoutFrame(frame.node);
      return;
    }
    // An empty container says nothing in a design; keep the canvas readable.
    const siblings = frame.parent ? frame.parent.children : this.root;
    siblings.splice(siblings.indexOf(frame.node), 1);
  }

  /** Unbalanced braces still close their frames, so a snippet never gets lost. */
  closeAll(): void {
    while (this.braces.length > 0) this.close();
  }

  addWidget(statement: string): void {
    const node = widgetNode(statement);
    if (!node) return;
    if (!this.current()) this.braces.push(this.addFrame("Main", COLUMN_STACK));
    this.current()!.children.push(node);
  }

  private current(): DesignNode | null {
    return this.braces.findLast((frame) => frame !== null)?.node ?? null;
  }

  private addFrame(name: string, stack: StackLayout): OpenFrame {
    const parent = this.current();
    const node = createNode("frame", { name, stack: { ...stack }, fill: "#FFFFFF", radius: 10 });
    (parent ? parent.children : this.root).push(node);
    return { node, parent };
  }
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
  const layers = new LayerBuilder(doc.root);
  for (const { text, end } of statements(source)) {
    if (end === "{") layers.open(text);
    else if (end === "}") layers.close();
    else layers.addWidget(text);
  }
  layers.closeAll();

  let x = 40;
  for (const root of doc.root) {
    root.x = x;
    root.y = 40;
    x += root.w + 60;
  }
  return doc;
}
