// Which UI component a layer stands for. The canvas can show a design in the
// look of a component library (looks.ts); this decides which layers such a look
// restyles and which components each framework can show. Pure data, no DOM.

import type { DesignDoc, DesignNode } from "../design/model.ts";
import { luminance, parseHex } from "../product/theme.ts";
import { resolveColor } from "../design/tokens.ts";
import { walkNodes } from "../design/tree.ts";

export type Framework = "mui" | "egui" | "daisyui";

export const FRAMEWORKS: ReadonlyArray<{ id: Framework; label: string }> = [
  { id: "mui", label: "MUI (React)" },
  { id: "egui", label: "egui (Rust)" },
  { id: "daisyui", label: "daisyUI (Tailwind)" },
];

export function isFramework(value: unknown): value is Framework {
  return FRAMEWORKS.some((framework) => framework.id === value);
}

export function frameworkLabel(framework: Framework): string {
  return FRAMEWORKS.find((entry) => entry.id === framework)?.label ?? framework;
}

export const COMPONENT_GROUPS = ["Input", "Display", "Navigation", "Feedback", "Page"] as const;
export type ComponentGroup = (typeof COMPONENT_GROUPS)[number];

const EVERYWHERE = ["mui", "egui", "daisyui"] as const;
const WEB = ["mui", "daisyui"] as const;

interface CatalogEntry {
  label: string;
  group: ComponentGroup;
  /** Frameworks that have this component in their library, or in its usual companion such as MUI X or egui_extras. */
  frameworks: readonly Framework[];
  description: string;
}

const CATALOG = {
  button: { label: "Button", group: "Input", frameworks: EVERYWHERE, description: "A clickable action." },
  "button-group": { label: "Button group", group: "Input", frameworks: WEB, description: "Related actions in one row." },
  "toggle-group": { label: "Toggle buttons", group: "Input", frameworks: EVERYWHERE, description: "Pick one of a few options in a row." },
  fab: { label: "Floating button", group: "Input", frameworks: WEB, description: "The main action of a screen, over its content." },
  link: { label: "Link", group: "Input", frameworks: EVERYWHERE, description: "A text that leads somewhere." },
  input: { label: "Text field", group: "Input", frameworks: EVERYWHERE, description: "Single-line text entry." },
  textarea: { label: "Text area", group: "Input", frameworks: EVERYWHERE, description: "Multi-line text entry." },
  "number-field": { label: "Number field", group: "Input", frameworks: ["mui", "egui"], description: "A number to type, step or drag." },
  select: { label: "Select", group: "Input", frameworks: EVERYWHERE, description: "Pick one option from a list." },
  autocomplete: { label: "Autocomplete", group: "Input", frameworks: ["mui"], description: "A text field that suggests options." },
  "date-picker": { label: "Date picker", group: "Input", frameworks: EVERYWHERE, description: "Pick a day from a calendar." },
  "file-input": { label: "File input", group: "Input", frameworks: ["daisyui"], description: "Choose a file to upload." },
  checkbox: { label: "Checkbox", group: "Input", frameworks: EVERYWHERE, description: "Toggle one option on or off." },
  radio: { label: "Radio button", group: "Input", frameworks: EVERYWHERE, description: "Pick one of several options." },
  switch: { label: "Switch", group: "Input", frameworks: WEB, description: "A sliding on/off toggle." },
  slider: { label: "Slider", group: "Input", frameworks: EVERYWHERE, description: "Pick a value along a track." },
  knob: { label: "Knob", group: "Input", frameworks: ["egui", "daisyui"], description: "A draggable slider thumb." },
  rating: { label: "Rating", group: "Input", frameworks: WEB, description: "Stars to give or to show." },
  "color-button": { label: "Color button", group: "Input", frameworks: ["egui"], description: "Shows a color and opens its picker." },
  card: { label: "Card", group: "Display", frameworks: EVERYWHERE, description: "A surface holding related content." },
  chip: { label: "Chip", group: "Display", frameworks: WEB, description: "A compact label or tag." },
  badge: { label: "Badge", group: "Display", frameworks: WEB, description: "A small count on something else." },
  avatar: { label: "Avatar", group: "Display", frameworks: WEB, description: "A person or entity picture." },
  list: { label: "List", group: "Display", frameworks: WEB, description: "Rows of items." },
  table: { label: "Table", group: "Display", frameworks: WEB, description: "Rows and columns of data." },
  "tree-view": { label: "Tree view", group: "Display", frameworks: ["mui"], description: "Nested items to open and close." },
  accordion: { label: "Accordion", group: "Display", frameworks: EVERYWHERE, description: "Sections to open and close." },
  stat: { label: "Stat", group: "Display", frameworks: ["daisyui"], description: "One important number with its trend." },
  timeline: { label: "Timeline", group: "Display", frameworks: WEB, description: "Events in the order they happened." },
  carousel: { label: "Carousel", group: "Display", frameworks: ["daisyui"], description: "Pictures to flip through." },
  chat: { label: "Chat bubble", group: "Display", frameworks: ["daisyui"], description: "One message of a conversation." },
  kbd: { label: "Key", group: "Display", frameworks: ["daisyui"], description: "A key of the keyboard." },
  divider: { label: "Divider", group: "Display", frameworks: EVERYWHERE, description: "Separates two areas." },
  "app-bar": { label: "App bar", group: "Navigation", frameworks: EVERYWHERE, description: "The bar at the top with title and actions." },
  drawer: { label: "Drawer", group: "Navigation", frameworks: EVERYWHERE, description: "A side panel with navigation." },
  "bottom-nav": { label: "Bottom navigation", group: "Navigation", frameworks: WEB, description: "The main areas at the bottom of a phone." },
  rail: { label: "Rail", group: "Navigation", frameworks: EVERYWHERE, description: "A narrow side bar." },
  tabs: { label: "Tabs", group: "Navigation", frameworks: WEB, description: "A row of views to switch between." },
  tab: { label: "Tab", group: "Navigation", frameworks: WEB, description: "One view in a tab row." },
  menu: { label: "Menu", group: "Navigation", frameworks: EVERYWHERE, description: "A list of actions." },
  breadcrumbs: { label: "Breadcrumbs", group: "Navigation", frameworks: WEB, description: "The way to the current page." },
  pagination: { label: "Pagination", group: "Navigation", frameworks: WEB, description: "Moves between pages of results." },
  stepper: { label: "Stepper", group: "Navigation", frameworks: WEB, description: "Where someone is in a process." },
  dialog: { label: "Dialog", group: "Feedback", frameworks: EVERYWHERE, description: "A modal window over the page." },
  window: { label: "Window", group: "Feedback", frameworks: ["egui"], description: "A window to move and resize." },
  alert: { label: "Alert", group: "Feedback", frameworks: WEB, description: "An inline status or warning banner." },
  snackbar: { label: "Snackbar", group: "Feedback", frameworks: WEB, description: "A short message that goes away by itself." },
  tooltip: { label: "Tooltip", group: "Feedback", frameworks: EVERYWHERE, description: "A short hint on hover." },
  progress: { label: "Progress bar", group: "Feedback", frameworks: EVERYWHERE, description: "Shows how far a task is." },
  "radial-progress": { label: "Progress ring", group: "Feedback", frameworks: WEB, description: "Shows how far a task is, in a circle." },
  spinner: { label: "Spinner", group: "Feedback", frameworks: EVERYWHERE, description: "Shows that something is loading." },
  skeleton: { label: "Skeleton", group: "Feedback", frameworks: WEB, description: "A placeholder while content loads." },
  hero: { label: "Hero", group: "Page", frameworks: ["daisyui"], description: "The large opening of a page." },
  footer: { label: "Footer", group: "Page", frameworks: ["daisyui"], description: "Links and legal notes at the end of a page." },
} satisfies Record<string, CatalogEntry>;

export type ComponentId = keyof typeof CATALOG;
export type Component = "screen" | ComponentId;
export const COMPONENTS = Object.keys(CATALOG) as ComponentId[];

export interface ComponentSpec extends CatalogEntry {
  id: ComponentId;
}

const COMPONENT_SPECS: readonly ComponentSpec[] = COMPONENTS.map((id) => ({ id, ...CATALOG[id] }));

const SPECS = new Map(COMPONENT_SPECS.map((spec) => [spec.id, spec]));

function componentSpec(component: string): ComponentSpec | undefined {
  return SPECS.get(component as ComponentId);
}

export function componentLabel(component: string): string {
  return componentSpec(component)?.label ?? component[0].toUpperCase() + component.slice(1);
}

/** Whether a framework has this component in its library. */
export function supportsComponent(framework: Framework, component: string): boolean {
  return componentSpec(component)?.frameworks.includes(framework) ?? false;
}

/** Every component the framework offers, in catalog order. */
export function componentsFor(framework: Framework): ComponentSpec[] {
  return COMPONENT_SPECS.filter((spec) => spec.frameworks.includes(framework));
}

/** Every component of the catalog the framework lacks, in catalog order. */
export function componentsLacking(framework: Framework): ComponentSpec[] {
  return COMPONENT_SPECS.filter((spec) => !supportsComponent(framework, spec.id));
}

/** Tallest layer that still reads as a button or a text field. */
const MAX_CONTROL_HEIGHT = 64;
const LIGHT_FILL = 0.6;

function drawnBox(node: DesignNode): boolean {
  return node.fill !== "none" || node.border !== null;
}

/** A box whose only content is one centered line of text. */
function holdsCenteredLabel(node: DesignNode): boolean {
  const visible = node.children.filter((child) => child.visible);
  return visible.length === 1 && visible[0].type === "text" && visible[0].align === "center";
}

/** The component a layer stands for: the one it names, else by its name, size and content. */
export function componentOf(node: DesignNode, isRoot: boolean): Component | null {
  if (node.component === "none") return null;
  return COMPONENTS.find((component) => component === node.component) ?? recognize(node, isRoot);
}

function recognize(node: DesignNode, isRoot: boolean): Component | null {
  if (node.type === "ellipse") {
    if (/\bradio\b/i.test(node.name)) return "radio";
    if (/\bavatar\b/i.test(node.name)) return "avatar";
    if (/\bspinner\b/i.test(node.name)) return "spinner";
    return /\b(knob|thumb)\b/i.test(node.name) ? "knob" : null;
  }
  if (node.type !== "frame" && node.type !== "rect") return null;
  if (isRoot && node.type === "frame") return "screen";

  if (/\b(divider|separator)\b/i.test(node.name) || node.h <= 2) return "divider";
  if (/\brail\b/i.test(node.name)) return "rail";
  if (/\bprogress\b/i.test(node.name) && node.h <= 16) return "progress";
  if (/\bskeleton\b/i.test(node.name)) return "skeleton";
  if (/\btable\b/i.test(node.name)) return "table";
  if (/\b(tooltip)\b/i.test(node.name)) return "tooltip";
  if (/\b(dialog|modal)\b/i.test(node.name)) return "dialog";
  if (/\b(alert|banner|snackbar)\b/i.test(node.name)) return "alert";
  if (/\b(tabs?)\b/i.test(node.name) && node.h <= 64) return /\btabs\b/i.test(node.name) ? "tabs" : "tab";
  if (/\b(menu|dropdown menu)\b/i.test(node.name)) return "menu";
  if (/\b(list)\b/i.test(node.name)) return "list";
  if (/\b(slider|range)\b/i.test(node.name) && node.h <= 40) return "slider";
  if (/\b(switch|toggle)\b/i.test(node.name) && node.w <= 80) return "switch";
  if (/\bbreadcrumbs\b/i.test(node.name)) return "breadcrumbs";
  if (/\bpagination\b/i.test(node.name)) return "pagination";
  if (/\bstepper\b/i.test(node.name)) return "stepper";
  if (/\baccordion\b/i.test(node.name)) return "accordion";
  if (!drawnBox(node)) return null;
  if (/\b(check ?box|box)\b/i.test(node.name) && node.w <= 28 && node.h <= 28) return "checkbox";
  if (/\b(text ?area|multiline)\b/i.test(node.name)) return "textarea";
  if (/\b(select|dropdown|combobox)\b/i.test(node.name)) return "select";

  if (node.h <= MAX_CONTROL_HEIGHT) {
    if (/\b(button|btn)\b/i.test(node.name)) return "button";
    if (/\b(chip|badge|tag)\b/i.test(node.name)) return "chip";
    if (/\b(input|field|search)\b/i.test(node.name)) return "input";
    if (holdsCenteredLabel(node) || (node.link && node.h <= 48)) return "button";
  }
  if (/\bcard\b/i.test(node.name)) return "card";
  return node.type === "frame" && node.h > MAX_CONTROL_HEIGHT / 2 ? "card" : null;
}

/** Whether a component is drawn in a strong color or as a light, outlined one. */
export function emphasisOf(doc: DesignDoc, node: DesignNode): "filled" | "outlined" {
  const fill = parseHex(resolveColor(doc, node.fill));
  return fill && luminance(fill) < LIGHT_FILL ? "filled" : "outlined";
}

export interface MissingComponent {
  component: ComponentId;
  layers: string[];
}

/** Components a design uses that the framework cannot draw in its look. */
export function missingComponents(doc: DesignDoc, framework: Framework): MissingComponent[] {
  const missing = new Map<ComponentId, string[]>();
  walkNodes(doc.root, (node, _parent, depth) => {
    if (!node.visible) return;
    const component = componentOf(node, depth === 0);
    if (!component || component === "screen" || supportsComponent(framework, component)) return;
    missing.set(component, [...(missing.get(component) ?? []), node.name]);
  });
  return COMPONENTS.filter((component) => missing.has(component)).map((component) => ({ component, layers: missing.get(component)! }));
}
