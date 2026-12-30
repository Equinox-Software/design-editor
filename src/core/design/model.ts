// Core document model of the design editor. Pure data - no DOM access - so it
// is safe to import from tests and from the design file parser.

export type NodeType = "frame" | "rect" | "ellipse" | "text" | "icon" | "image";

export type SizingMode = "fixed" | "fill" | "hug";
export interface NodeSizing {
  x?: SizingMode;
  y?: SizingMode;
}
export type StackAlign = "start" | "center" | "end" | "stretch";
export type StackJustify = "start" | "center" | "end" | "between";
export interface StackLayout {
  dir: "row" | "column";
  gap: number;
  pad: number;
  /** Rows only: children that do not fit continue on the next line. */
  wrap?: boolean;
  /** Cross-axis alignment of children. */
  align?: StackAlign;
  /** Main-axis distribution when children leave space over. */
  justify?: StackJustify;
  /** Per-side padding overrides on top of `pad`. */
  padTop?: number;
  padRight?: number;
  padBottom?: number;
  padLeft?: number;
}

export interface TextRun {
  text: string;
  bold?: boolean;
  color?: string;
  link?: string;
  fontFamily?: string;
}

export type ImageFit = "contain" | "cover" | "fill";
export interface ImageFocus {
  x: number;
  y: number;
}
export interface ImageCrop {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ComponentProperty {
  name: string;
  type: "text" | "image" | "color" | "boolean" | "size";
  /** Which layer of the main version the property sets, by part key. */
  part?: string;
  /** Which field on that layer it sets; defaults by type (text, image, fill, fontSize, visible). */
  field?: string;
  default?: string | number | boolean;
  /** Allowed values for a size variant set. */
  options?: string[];
  /** Maps a size option or boolean to the value written to `field`. */
  values?: Record<string, string | number | boolean>;
}

export interface RulerGuide {
  id: string;
  axis: "x" | "y";
  /** World coordinate of the guide. */
  at: number;
}

/** Screen sizes a layer can be hidden on. */
export const DEVICES = ["phone", "tablet", "desktop"] as const;
export type Device = (typeof DEVICES)[number];

export const RESIZE_X = ["left", "center", "right", "stretch"] as const;
export const RESIZE_Y = ["top", "center", "bottom", "stretch"] as const;

/** What a layer does when its parent gets another size. An unset axis is inferred. */
export interface ResizeRule {
  x?: (typeof RESIZE_X)[number];
  y?: (typeof RESIZE_Y)[number];
}

export interface Border {
  color: string;
  width: number;
}

/** Outer box shadow; color may carry alpha as #rrggbbaa. */
export interface BoxShadow {
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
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

/** What a server-driven module holds besides its data schema and pages. */
export interface UiModuleMeta {
  formatVersion: number;
  /** The element around the pages, without them. */
  navigation: JsonFormsElement;
}

/** Document-level JSONForms state that is not part of the visual tree. */
export interface JsonFormsDocument {
  /** JSON schema of the form data: drives control inference and validation. */
  dataSchema?: unknown;
  /** Texts for the `${key}` labels of the forms. */
  messages?: Record<string, string>;
  /** Set when the design is a server-driven module, whose pages are the screens. */
  module?: UiModuleMeta;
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
  /** Condition it goes there under, such as "the password is right". */
  when?: string;
  /** Where else it may lead, under other conditions. */
  or?: Array<Omit<NodeLink, "or">>;
}

/** One screen on the way of a user story. */
export interface StoryStep {
  screen: string;
  state?: string;
  /** What the person does here to get on. */
  action?: string;
  /** What has to be true here, an acceptance criterion. */
  expect?: string;
}

/** Something the design has to do, written in the design itself. */
export interface Requirement {
  /** "R-1"; layers refer to it with `tracks`. */
  id: string;
  title: string;
  group?: string;
  /** What has to be true for it to count as done. */
  details?: string;
}

export interface Story {
  /** Unique within a session only, like the ids of layers. */
  id: string;
  name: string;
  /** Epics, stories and requirements it stands for, see tracking.ts. */
  tracks?: string[];
  as?: string;
  want?: string;
  so?: string;
  steps: StoryStep[];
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

/** The texts of the design in other languages, by message key. */
export interface Translations {
  /** Language the texts on the canvas are written in. */
  language: string;
  texts: Record<string, Record<string, string>>;
}

/** The author of comments written here, as it is in the file. */
export const OWN_AUTHOR = "You";

/** A reply in a review thread. Its text is Markdown. */
export interface CommentReply {
  id: string;
  text: string;
  author: string;
}

/** A review note pinned to a point of the layout. Its text is Markdown. */
export interface Comment {
  id: string;
  x: number;
  y: number;
  text: string;
  author: string;
  resolved: boolean;
  replies?: CommentReply[];
}

/** The Iconify icon an icon layer shows: set prefix (`mdi`) and icon name (`home`). */
export interface IconRef {
  set: string;
  name: string;
}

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
  shadow?: BoxShadow;
  visible: boolean;
  /** Locked layers stay visible but cannot be picked or changed on the canvas. */
  locked?: boolean;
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
  /** Name of the document image a rectangle shows, scaled to fit. */
  image?: string;
  /** Navigation this layer triggers (a button going to a screen). */
  link?: NodeLink;
  /** Screen metadata, meaningful on root frames. */
  screen?: ScreenMeta;
  /** How the layer follows its parent in other viewports. */
  resize?: ResizeRule;
  /** Width/height sizing inside a stack; fixed is the default. */
  sizing?: NodeSizing;
  minW?: number;
  maxW?: number;
  minH?: number;
  maxH?: number;
  /** Whether children are clipped to this layer; frames clip by default. */
  clip?: boolean;
  /** Font family, line height multiplier and letter spacing in px. */
  fontFamily?: string;
  lineHeight?: number;
  letterSpacing?: number;
  /** Key of the text in the message files of the app, see translations.ts. */
  textKey?: string;
  /** Rich inline runs; `text` stays the flattened fast path. */
  runs?: TextRun[];
  imageFit?: ImageFit;
  imageFocus?: ImageFocus;
  imageCrop?: ImageCrop;
  /** Component properties declared on a main version. */
  properties?: ComponentProperty[];
  /** Property values on a copy. */
  props?: Record<string, string | number | boolean>;
  /** Marks a child frame of a component as a named slot. */
  slot?: string;
  /** Screen sizes the layer is left out on. */
  hideOn?: Device[];
  /** Component the layer stands for, overriding its recognition; "none" for no component. */
  component?: string;
  /** Data schema of the form this layer holds; the document's applies when there is none. */
  formSchema?: unknown;
  /** What a coding agent should do with this layer. */
  task?: string;
  /** Epics, stories and requirements this layer covers, see tracking.ts. */
  tracks?: string[];
  /** The page or form in the connected codebase a screen was drawn from. */
  source?: string;
  /** DOM selector the layer was captured from in the Live tab. */
  selector?: string;
  /** Page address a captured screen came from, so a new capture updates it. */
  liveUrl?: string;
  /** Name of the reusable component this layer is the main version of. */
  master?: string;
  /** Name of the reusable component this layer is a copy of. */
  instance?: string;
  /** Inside a copy: id of the main version's layer this one stands for. */
  part?: string;
  children: DesignNode[];
}

/** Flattens rich text runs, or returns the plain text. */
export function textOfNode(node: Pick<DesignNode, "text" | "runs">): string {
  const runs = node.runs;
  if (!runs || runs.length === 0) return node.text;
  if (runs.length === 1) return runs[0].text;
  let text = "";
  for (const run of runs) text += run.text;
  return text;
}

/** Tokens, components and pictures resolved from `use "..."` files. */
export interface LibraryData {
  tokens: Record<string, string>;
  masters: DesignNode[];
  images: Record<string, string>;
  /** Files that could not be read or parsed, as readable warnings. */
  errors: string[];
  /** Relative paths of the library files that contributed. */
  files: string[];
}

export interface DesignDoc {
  name: string;
  tokens: Record<string, string>;
  /** Relative `.slate` library files this design shares tokens and components with. */
  uses?: string[];
  /** Resolved contents of `uses`, attached at load time (not serialized). */
  library?: LibraryData;
  /** Data schema and other JSONForms state, when the design is a form. */
  jsonforms?: JsonFormsDocument;
  /** Review notes pinned to the layout, saved with it. */
  comments?: Comment[];
  /** Ways through the screens, see stories.ts. */
  requirements?: Requirement[];
  stories?: Story[];
  /** Texts in other languages, see translations.ts. */
  i18n?: Translations;
  /** Pictures the layers show, as data URLs by name. */
  images?: Record<string, string>;
  /** Manually placed ruler guides in world coordinates. */
  guides?: RulerGuide[];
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

/** What a new text says until somebody writes in it. */
export const DEFAULT_TEXT = "Text";

export function createNode(type: NodeType, partial: Partial<DesignNode> = {}): DesignNode {
  const defaults: DesignNode = {
    id: nextId(),
    type,
    name:
      type === "frame" ? "Frame" : type === "text" ? "Text" : type === "rect" ? "Rectangle" : type === "icon" ? "Icon" : type === "image" ? "Image" : "Ellipse",
    x: 0,
    y: 0,
    w: type === "text" ? 200 : type === "icon" ? 24 : 240,
    h: type === "text" ? 32 : type === "icon" ? 24 : type === "image" ? 160 : 160,
    fill: type === "frame" ? "#FFFFFF" : type === "text" || type === "icon" ? "none" : type === "image" ? "#EEF1F5" : "#E7E9EE",
    radius: type === "frame" ? 12 : type === "icon" ? 0 : 8,
    opacity: 1,
    border: null,
    visible: true,
    stack: null,
    text: type === "text" ? DEFAULT_TEXT : "",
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
export function walkNodes(
  nodes: DesignNode[],
  fn: (node: DesignNode, parent: DesignNode | null, depth: number) => void,
  parent: DesignNode | null = null,
  depth = 0,
): void {
  for (const node of nodes) {
    fn(node, parent, depth);
    walkNodes(node.children, fn, node, depth + 1);
  }
}

export function findNode(root: DesignNode[], id: string): DesignNode | null {
  const visit = (nodes: DesignNode[]): DesignNode | null => {
    for (const node of nodes) {
      if (node.id === id) return node;
      const found = visit(node.children);
      if (found) return found;
    }
    return null;
  };
  return visit(root);
}

export function findParent(root: DesignNode[], id: string): DesignNode | null {
  const visit = (nodes: DesignNode[], parent: DesignNode | null): DesignNode | null => {
    for (const node of nodes) {
      if (node.id === id) return parent;
      const found = visit(node.children, node);
      if (found) return found;
    }
    return null;
  };
  return visit(root, null);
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
  const copy = structuredClone(node);
  walkNodes([copy], (child) => {
    child.id = nextId();
  });
  return copy;
}

/** Pictures are embedded; a design never loads anything from elsewhere. */
export const IMAGE_URL = /^data:image\/(?:png|jpeg|gif|webp|svg\+xml);base64,[A-Za-z0-9+/]+=*$/;

const imageValidity = new Map<string, boolean>();
function validImageUrl(url: string): boolean {
  let valid = imageValidity.get(url);
  if (valid === undefined) {
    valid = IMAGE_URL.test(url);
    if (imageValidity.size >= 64) imageValidity.delete(imageValidity.keys().next().value!);
    imageValidity.set(url, valid);
  }
  return valid;
}

/** The data URL of the picture a layer shows, if the document or a library has it. */
export function imageOf(doc: DesignDoc, node: DesignNode): string | null {
  if (node.image === undefined) return null;
  const url = doc.images?.[node.image] ?? doc.library?.images?.[node.image];
  return url !== undefined && validImageUrl(url) ? url : null;
}

/** All tokens a document can reference: library tokens with local ones on top. */
export function allTokens(doc: DesignDoc): Record<string, string> {
  if (!doc.library || Object.keys(doc.library.tokens).length === 0) return doc.tokens;
  return { ...doc.library.tokens, ...doc.tokens };
}

/** Resolves "@token" chains against the document and library tokens; other values pass through. */
export function resolveColor(doc: DesignDoc, value: string): string {
  if (!value.startsWith("@")) return value;
  const local = doc.tokens;
  const shared = doc.library?.tokens;
  const token = (name: string): string | undefined => {
    const own = local[name];
    return own !== undefined ? own : shared?.[name];
  };
  const name = value.slice(1);
  const first = token(name);
  if (first === undefined) return "#FF00AA"; // missing token - obviously wrong magenta
  if (!first.startsWith("@")) return first;
  const seen = new Set<string>([name]);
  let current = first;
  while (current.startsWith("@")) {
    const nextName = current.slice(1);
    if (seen.has(nextName)) return "#FF00AA"; // a cycle - obviously wrong magenta
    seen.add(nextName);
    const next = token(nextName);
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
