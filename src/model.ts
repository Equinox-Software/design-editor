// Core document model of the design editor. Pure data - no DOM access - so it
// is safe to import from tests and from the design file parser.

export type NodeType = "frame" | "rect" | "ellipse" | "text" | "icon";

export interface StackLayout {
  dir: "row" | "column";
  gap: number;
  pad: number;
}

export interface Border {
  color: string;
  width: number;
}

/**
 * A JSONForms ui schema element, stored on the layer that stands for it.
 * Kept open on purpose: JSONForms allows custom element types and options, and
 * unknown keys must survive a round-trip through the .slate file.
 */
export interface JsonFormsElement {
  type: string;
  scope?: string;
  label?: string | false;
  text?: string;
  options?: Record<string, unknown>;
  rule?: {
    effect: "SHOW" | "HIDE" | "ENABLE" | "DISABLE";
    condition: { scope: string; schema: unknown };
  };
  [key: string]: unknown;
}

/** Document-level JSONForms state that is not part of the visual tree. */
export interface JsonFormsDocument {
  /** JSON schema of the form data: drives control inference and validation. */
  dataSchema?: unknown;
}

/**
 * A navigation target: the layer goes to `screen`, optionally to one named
 * state of it. Screens are root frames, so the target is the screen id (the
 * frame name unless the frame sets one), not a node id - it survives renames
 * of the frame and re-creation of its layers.
 */
export interface NodeLink {
  screen: string;
  state?: string;
}

/**
 * Screen metadata of a root frame. Frames that share an id are states of the
 * same screen, so a screen can be designed in several frames side by side.
 */
export interface ScreenMeta {
  /** Screen id; defaults to the frame name. */
  id?: string;
  /** Which state of the screen this frame shows; defaults to "default". */
  state?: string;
  /** Marks the app's entry screen. */
  start?: boolean;
}

/** A review note pinned to a point of the layout. Its text is Markdown. */
export interface Comment {
  id: string;
  x: number;
  y: number;
  text: string;
  author: string;
  resolved: boolean;
}

export type IconLibrary = "mui" | "iconify";

/**
 * The icon an icon layer shows. MUI icons are named by their React export
 * (`Home`) plus one of the five themes; Iconify icons by collection prefix
 * (`mdi`) and icon name (`home`).
 */
export type IconRef =
  | { library: "mui"; name: string; variant?: string }
  | { library: "iconify"; set: string; name: string };

/** One element on the canvas. Children of a frame are positioned relative to it. */
export interface DesignNode {
  id: string;
  type: NodeType;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** "#rrggbb", "@token-name" or "none". */
  fill: string;
  radius: number;
  opacity: number;
  border: Border | null;
  visible: boolean;
  stack: StackLayout | null;
  // Text-only properties (ignored by other types).
  text: string;
  fontSize: number;
  fontWeight: number;
  textColor: string;
  align: "left" | "center" | "right";
  /** JSONForms ui schema element this layer stands for, when the design is a form. */
  jsonforms?: JsonFormsElement;
  /** Icon shown by an icon layer. */
  icon?: IconRef;
  /** Navigation this layer triggers (a button going to a screen). */
  link?: NodeLink;
  /** Screen metadata, meaningful on root frames. */
  screen?: ScreenMeta;
  children: DesignNode[];
}

export interface DesignDoc {
  name: string;
  tokens: Record<string, string>;
  /** Data schema and other JSONForms state, when the design is a form. */
  jsonforms?: JsonFormsDocument;
  /** Review notes pinned to the layout, saved with it. */
  comments?: Comment[];
  root: DesignNode[];
}

let idCounter = 0;

export function nextId(): string {
  idCounter += 1;
  return `n${idCounter.toString(36)}`;
}

let commentCounter = 0;

/** Id for a new comment. Regenerated per parse, so it is session-unique only. */
export function newCommentId(): string {
  commentCounter += 1;
  return `c${Date.now().toString(36)}-${commentCounter.toString(36)}`;
}

export function createNode(type: NodeType, partial: Partial<DesignNode> = {}): DesignNode {
  const defaults: DesignNode = {
    id: nextId(),
    type,
    name: type === "frame" ? "Frame" : type === "text" ? "Text" : type === "rect" ? "Rectangle" : type === "icon" ? "Icon" : "Ellipse",
    x: 0,
    y: 0,
    w: type === "text" ? 200 : type === "icon" ? 24 : 240,
    h: type === "text" ? 32 : type === "icon" ? 24 : 160,
    fill: type === "frame" ? "#FFFFFF" : type === "text" || type === "icon" ? "none" : "#E7E9EE",
    radius: type === "frame" ? 12 : type === "icon" ? 0 : 8,
    opacity: 1,
    border: null,
    visible: true,
    stack: null,
    text: type === "text" ? "Text" : "",
    fontSize: 16,
    fontWeight: 400,
    textColor: "#1A1C22",
    align: "left",
    children: [],
  };
  return { ...defaults, ...partial, id: partial.id ?? defaults.id };
}

export function createDoc(name = "Untitled"): DesignDoc {
  return { name, tokens: {}, root: [] };
}

/** Depth-first walk over the whole tree, parents before children. */
export function walkNodes(nodes: DesignNode[], fn: (node: DesignNode, parent: DesignNode | null, depth: number) => void, parent: DesignNode | null = null, depth = 0): void {
  for (const node of nodes) {
    fn(node, parent, depth);
    walkNodes(node.children, fn, node, depth + 1);
  }
}

export function findNode(root: DesignNode[], id: string): DesignNode | null {
  let found: DesignNode | null = null;
  walkNodes(root, (node) => {
    if (node.id === id) found = node;
  });
  return found;
}

export function findParent(root: DesignNode[], id: string): DesignNode | null {
  let found: DesignNode | null = null;
  walkNodes(root, (node, parent) => {
    if (node.id === id) found = parent;
  });
  return found;
}

/** Siblings array that contains the node (root for top-level nodes). */
export function siblingsOf(doc: DesignDoc, id: string): DesignNode[] {
  const parent = findParent(doc.root, id);
  return parent ? parent.children : doc.root;
}

export function removeNode(doc: DesignDoc, id: string): DesignNode | null {
  const siblings = siblingsOf(doc, id);
  const index = siblings.findIndex((node) => node.id === id);
  if (index < 0) return null;
  return siblings.splice(index, 1)[0];
}

/** Inserts into a parent (or the root) at an optional index. */
export function insertNode(doc: DesignDoc, node: DesignNode, parentId: string | null, index?: number): void {
  const siblings = parentId ? (findNode(doc.root, parentId)?.children ?? doc.root) : doc.root;
  if (index === undefined || index < 0 || index > siblings.length) siblings.push(node);
  else siblings.splice(index, 0, node);
}

/** Deep copy with fresh ids everywhere, so the copy is independent. */
export function cloneNode(node: DesignNode): DesignNode {
  return {
    ...node,
    id: nextId(),
    children: node.children.map(cloneNode),
  };
}

/** Resolves "@token" chains against the document tokens; other values pass through. */
export function resolveColor(doc: DesignDoc, value: string): string {
  const seen = new Set<string>();
  let current = value;
  while (current.startsWith("@")) {
    const name = current.slice(1);
    if (seen.has(name)) return "#FF00AA"; // a cycle - obviously wrong magenta
    seen.add(name);
    const next = doc.tokens[name];
    if (next === undefined) return "#FF00AA"; // missing token - obviously wrong magenta
    current = next;
  }
  return current;
}

/** All nodes inside a frame subtree plus the frame itself. */
export function subtree(node: DesignNode): DesignNode[] {
  const out: DesignNode[] = [];
  walkNodes([node], (child) => out.push(child));
  return out;
}
