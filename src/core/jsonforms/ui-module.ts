// Server-driven modules: a JSONForms document whose categories are the pages of
// an app module, with its navigation, searches, tables and buttons. Every page
// is a screen of the design, and the routes are links between the screens.

import { NAVIGATION_LAYER } from "../flow/flow.ts";
import { createDoc, createNode, type DesignDoc, type DesignNode, type JsonFormsElement } from "../design/model.ts";
import { CONTENT_LAYERS, contentOf, type FormContext, isModulePage, type Messages, readElements, stripElements, translate } from "./controls.ts";
import { drawElement, drawFormControl } from "./form-layout.ts";
import { COLORS, optionsOf, wrappedText } from "./form-parts.ts";
import { moduleIcon, SEARCH_LAYER } from "./module-parts.ts";
import { isObject } from "./schema.ts";
import { walkNodes } from "../design/tree.ts";
import { screenIdOf } from "../flow/screens.ts";

/** The version modules are written in when nothing else is known. */
const FORMAT_VERSION = 1;

const NAVIGATION_WIDTH = 220;
const ENTRY_HEIGHT = 44;
const PAD = 24;
const PAGE = { w: 1280, h: 720 };
const PAGE_GAP = 80;
const PAGES_PER_ROW = 3;

export function isUiModule(value: unknown): value is JsonFormsElement {
  return isObject(value) && value.type === "Categorization" && isObject(value.options) && value.options.variant === "navigation";
}

// ------------------------------------------------------------ routes

export const parametersOf = (route: string): string[] => [...route.matchAll(/\{([^{}]+)\}/g)].map(([, name]) => name);

/** Whether a target such as `item/{id}` opens the page with this route, whose parameters accept every value. */
export function leadsTo(target: string, route: string): boolean {
  const wanted = target.split("/");
  const own = route.split("/");
  return wanted.length === own.length && own.every((part, index) => part.startsWith("{") || part === wanted[index]);
}

/** The page a target opens; the exact route wins over one with parameters. */
export function pageAt<Page extends { route: string }>(pages: Page[], target: unknown): Page | undefined {
  if (typeof target !== "string") return undefined;
  return pages.find(({ route }) => route === target) ?? pages.find(({ route }) => leadsTo(target, route));
}

// ------------------------------------------------------------ pages of a design

interface Page {
  node: DesignNode;
  screen: string;
  route: string;
}

/** The pages in the order of the navigation. Further states of a page are drafts beside it. */
function pagesOf(doc: DesignDoc): Page[] {
  const pages = new Map<string, Page>();
  for (const node of doc.root) {
    const screen = screenIdOf(node);
    if (isModulePage(node.jsonforms) && !pages.has(screen)) pages.set(screen, { node, screen, route: String(node.jsonforms!.options!.route) });
  }
  return [...pages.values()];
}

function drawNavigation(current: DesignNode, pages: Page[], messages: Messages | undefined): DesignNode {
  const node = createNode("frame", {
    name: NAVIGATION_LAYER,
    x: 0,
    y: 0,
    w: NAVIGATION_WIDTH,
    h: current.h,
    fill: "#FAFAFA",
    radius: 0,
    resize: { x: "left", y: "stretch" },
  });
  const screen = screenIdOf(current);
  const known = parametersOf(String(optionsOf(current.jsonforms!).route));
  const entries = pages.filter((page) => page.screen === screen || parametersOf(page.route).every((name) => known.includes(name)));
  let y = 8;
  node.children = entries.map((page) => {
    const isCurrent = page.screen === screen;
    const element = page.node.jsonforms!;
    const color = isCurrent ? COLORS.accent : COLORS.ink;
    const label = typeof element.label === "string" ? translate(element.label, messages) : page.screen;
    const title = wrappedText("Text", label, 52, 12, NAVIGATION_WIDTH - 64, 15, { textColor: color, fontWeight: isCurrent ? 600 : 400 });
    const entry = createNode("frame", {
      name: label,
      x: 0,
      y,
      w: NAVIGATION_WIDTH,
      h: Math.max(ENTRY_HEIGHT, title.h + 24),
      fill: isCurrent ? "#E3EBF0" : "none",
      radius: 0,
      ...(isCurrent ? {} : { link: { screen: page.screen } }),
    });
    entry.children = [
      createNode("icon", { name: "Icon", icon: moduleIcon(optionsOf(element).icon, "DescriptionOutlined"), x: 16, y: 10, w: 24, h: 24, textColor: color }),
      title,
    ];
    y += entry.h;
    return entry;
  });
  return node;
}

/** Points the layers of an element that open another page to the screen of that page. */
function connect(node: DesignNode, pages: Page[]): void {
  const lead = (layer: DesignNode, route: unknown): void => {
    const page = pageAt(pages, route);
    if (page) layer.link = { ...layer.link, screen: page.screen };
    else delete layer.link;
  };
  const element = node.jsonforms!;
  const options = optionsOf(element);
  if (element.type === "Button") lead(node, options.route);
  if (options.variant === "search") {
    const button = node.children.find((child) => !child.jsonforms && child.name === SEARCH_LAYER);
    if (button) lead(button, options.resultRoute);
  }
  if (Array.isArray(options.actions)) {
    const actions = options.actions as unknown[];
    for (const row of node.children) {
      row.children
        .filter((child) => child.type === "frame")
        .forEach((layer, index) => {
          const action = actions[index];
          lead(layer, isObject(action) && isObject(action.options) ? action.options.route : undefined);
        });
    }
  }
}

/** Takes over what was changed on the canvas: the name of a page and where a button leads. */
export function adoptCanvasEdits(doc: DesignDoc): void {
  if (!doc.jsonforms?.module) return;
  const pages = pagesOf(doc);
  const { messages } = doc.jsonforms;
  for (const { node } of pages) {
    const element = node.jsonforms!;
    if (typeof element.label !== "string" || translate(element.label, messages) !== node.name) element.label = node.name;
  }
  walkNodes(doc.root, (node) => {
    if (node.jsonforms?.type !== "Button" || !node.link) return;
    const page = pages.find(({ screen }) => screen === node.link!.screen);
    const { route } = optionsOf(node.jsonforms);
    if (page && pageAt(pages, route) !== page) node.jsonforms.options = { ...node.jsonforms.options, route: page.route };
  });
}

/** Draws what follows from the elements again: the navigation, the links and the height of the pages. */
export function refreshUiModule(doc: DesignDoc): void {
  if (!doc.jsonforms?.module) return;
  const { messages } = doc.jsonforms;
  const pages = pagesOf(doc);
  for (const { node } of pages) if (typeof node.jsonforms!.label === "string") node.name = translate(node.jsonforms!.label, messages);
  for (const node of doc.root) {
    if (!isModulePage(node.jsonforms)) continue;
    const content = contentOf(node);
    if (content !== node) node.h = Math.max(node.h, content.y + content.h + PAD);
    const index = node.children.findIndex((child) => child.name === NAVIGATION_LAYER && !child.jsonforms);
    if (index >= 0) node.children[index] = drawNavigation(node, pages, messages);
  }
  walkNodes(doc.root, (node) => {
    if (node.jsonforms) connect(node, pages);
  });
}

/** Draws an element again in place, for the types that show their own label or icon. */
export function redrawModuleElement(node: DesignNode, context: FormContext): void {
  const element = node.jsonforms!;
  if (element.type === "Control") drawFormControl(node, node.w, context);
  if (!["Button", "Icon", "Image", "Modal"].includes(element.type)) return;
  const drawn = drawElement(element, node.w, context);
  node.name = drawn.name;
  if (element.type === "Icon") node.icon = drawn.icon;
  if (element.type === "Button") Object.assign(node, { w: drawn.w, children: drawn.children });
  if (element.type === "Modal" && node.children[0] && !node.children[0].jsonforms) node.children[0] = drawn.children[0];
}

// ------------------------------------------------------------ import and export

/** Builds a design with one screen for every page of a module. */
export function importUiModule(
  uiSchema: JsonFormsElement,
  dataSchema: unknown,
  name: string,
  messages?: Messages,
  formatVersion: number = FORMAT_VERSION,
  envelope?: Record<string, unknown>,
): DesignDoc {
  const elements = readElements(uiSchema);
  if (elements.length === 0) throw new Error("the module has no pages");
  const doc = createDoc(name);
  doc.jsonforms = {
    ...(dataSchema === undefined ? {} : { dataSchema }),
    ...(messages && Object.keys(messages).length > 0 ? { messages } : {}),
    module: { formatVersion, navigation: stripElements(uiSchema), ...(envelope ? { envelope } : {}) },
  };
  doc.root = elements.map((element, index) => createPage(element, { dataSchema, messages, isReadonly: true }, index === 0));
  refreshUiModule(doc);
  arrange(doc.root);
  return doc;
}

function createPage(element: JsonFormsElement, context: FormContext, isStart: boolean): DesignNode {
  const { id } = optionsOf(element);
  const width = PAGE.w - NAVIGATION_WIDTH - PAD * 2;
  const content = createNode("frame", {
    name: CONTENT_LAYERS.page,
    x: NAVIGATION_WIDTH + PAD,
    y: PAD,
    w: width,
    fill: "none",
    radius: 0,
    stack: { dir: "column", gap: 16, pad: 0 },
    resize: { x: "stretch", y: "top" },
  });
  content.children = readElements(element).map((child) => drawElement(child, width, context));
  const shown = content.children.filter((child) => child.visible);
  content.h = shown.reduce((sum, child) => sum + child.h, 0) + 16 * Math.max(0, shown.length - 1);
  const label = typeof element.label === "string" ? translate(element.label, context.messages) : "Page";
  return createNode("frame", {
    name: label,
    ...PAGE,
    fill: "#FFFFFF",
    radius: 0,
    jsonforms: stripElements(element),
    screen: { ...(typeof id === "string" ? { id } : {}), ...(isStart ? { start: true } : {}) },
    children: [createNode("frame", { name: NAVIGATION_LAYER }), content],
  });
}

function arrange(pages: DesignNode[]): void {
  let y = 0;
  for (let start = 0; start < pages.length; start += PAGES_PER_ROW) {
    const row = pages.slice(start, start + PAGES_PER_ROW);
    row.forEach((page, index) => Object.assign(page, { x: index * (PAGE.w + PAGE_GAP), y }));
    y += Math.max(...row.map((page) => page.h)) + PAGE_GAP;
  }
}

/** The pages of the module a design stands for, with the edits of the canvas; null when it is no module. */
export function modulePages(doc: DesignDoc): DesignNode[] | null {
  if (!doc.jsonforms?.module) return null;
  const copy: DesignDoc = { ...doc, root: structuredClone(doc.root) };
  adoptCanvasEdits(copy);
  return pagesOf(copy).map(({ node }) => node);
}

/** Makes a screen a page of the module. An empty one gets the navigation and a place for its elements. */
export function bindPage(doc: DesignDoc, node: DesignNode): void {
  const options = newPageOptions(doc, node.name);
  const element: JsonFormsElement = { type: "Category", label: node.name, options };
  if (node.children.length === 0) {
    const { children, w, h, fill, radius } = createPage(element, {}, false);
    Object.assign(node, { children, w, h, fill, radius, stack: null });
  }
  node.jsonforms = element;
  node.screen = { ...node.screen, id: options.id };
}

/** Options of a new page, whose id and route no other page has. */
function newPageOptions(doc: DesignDoc, name: string): { id: string; route: string; icon: string } {
  const base =
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "page";
  const taken = new Set<unknown>(pagesOf(doc).flatMap(({ node, route }) => [route, optionsOf(node.jsonforms!).id]));
  let id = base;
  for (let count = 2; taken.has(id); count += 1) id = `${base}-${count}`;
  return { id, route: id, icon: "DescriptionOutlinedIcon" };
}
