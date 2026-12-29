// Which UI component a layer stands for. The canvas can show a design in the
// look of a component library (styles.css, "component looks"); this decides
// which layers such a look restyles and which components each framework can
// show. Pure data, no DOM.

import type { DesignDoc, DesignNode } from "./model.ts";
import { createNode, resolveColor, walkNodes } from "./model.ts";
import { luminance, parseHex } from "./theme.ts";

export type Framework = "mui" | "egui" | "daisyui";
export type Look = "design" | Framework;

export const FRAMEWORKS: ReadonlyArray<{ id: Framework; label: string }> = [
  { id: "mui", label: "MUI (React)" },
  { id: "egui", label: "egui (Rust)" },
  { id: "daisyui", label: "daisyUI (Tailwind)" },
];

export const LOOKS: ReadonlyArray<{ id: Look; label: string }> = [{ id: "design", label: "As designed" }, ...FRAMEWORKS];

export function isFramework(value: unknown): value is Framework {
  return FRAMEWORKS.some((framework) => framework.id === value);
}

export function frameworkLabel(framework: Framework): string {
  return FRAMEWORKS.find((entry) => entry.id === framework)?.label ?? framework;
}

export const COMPONENTS = [
  "button",
  "input",
  "textarea",
  "select",
  "checkbox",
  "radio",
  "switch",
  "slider",
  "chip",
  "card",
  "dialog",
  "alert",
  "tabs",
  "tab",
  "menu",
  "list",
  "avatar",
  "progress",
  "spinner",
  "knob",
  "rail",
  "divider",
  "tooltip",
  "table",
  "skeleton",
] as const;
export type ComponentId = (typeof COMPONENTS)[number];
export type Component = "screen" | ComponentId;

export interface ComponentSpec {
  id: ComponentId;
  label: string;
  /** Frameworks that have this component in their library. */
  frameworks: readonly Framework[];
  description: string;
}

export const COMPONENT_SPECS: readonly ComponentSpec[] = [
  { id: "button", label: "Button", frameworks: ["mui", "egui", "daisyui"], description: "A clickable action." },
  { id: "input", label: "Text field", frameworks: ["mui", "egui", "daisyui"], description: "Single-line text entry." },
  { id: "textarea", label: "Text area", frameworks: ["mui", "egui", "daisyui"], description: "Multi-line text entry." },
  { id: "select", label: "Select", frameworks: ["mui", "egui", "daisyui"], description: "Pick one option from a list." },
  { id: "checkbox", label: "Checkbox", frameworks: ["mui", "egui", "daisyui"], description: "Toggle one option on or off." },
  { id: "radio", label: "Radio button", frameworks: ["mui", "egui", "daisyui"], description: "Pick one of several options." },
  { id: "switch", label: "Switch", frameworks: ["mui", "daisyui"], description: "A sliding on/off toggle." },
  { id: "slider", label: "Slider", frameworks: ["mui", "egui", "daisyui"], description: "Pick a value along a track." },
  { id: "chip", label: "Chip", frameworks: ["mui", "daisyui"], description: "A compact label or tag." },
  { id: "card", label: "Card", frameworks: ["mui", "egui", "daisyui"], description: "A surface holding related content." },
  { id: "dialog", label: "Dialog", frameworks: ["mui", "egui", "daisyui"], description: "A modal window over the page." },
  { id: "alert", label: "Alert", frameworks: ["mui", "daisyui"], description: "An inline status or warning banner." },
  { id: "tabs", label: "Tabs", frameworks: ["mui", "daisyui"], description: "A row of views to switch between." },
  { id: "tab", label: "Tab", frameworks: ["mui", "daisyui"], description: "One view in a tab row." },
  { id: "menu", label: "Menu", frameworks: ["mui", "egui", "daisyui"], description: "A list of actions." },
  { id: "list", label: "List", frameworks: ["mui", "daisyui"], description: "Rows of items." },
  { id: "avatar", label: "Avatar", frameworks: ["mui", "daisyui"], description: "A person or entity picture." },
  { id: "progress", label: "Progress bar", frameworks: ["mui", "egui", "daisyui"], description: "Shows how far a task is." },
  { id: "spinner", label: "Spinner", frameworks: ["mui", "egui", "daisyui"], description: "Shows that something is loading." },
  { id: "knob", label: "Knob", frameworks: ["egui", "daisyui"], description: "A draggable slider thumb." },
  { id: "rail", label: "Rail", frameworks: ["mui", "egui", "daisyui"], description: "A narrow side bar." },
  { id: "divider", label: "Divider", frameworks: ["mui", "egui", "daisyui"], description: "Separates two areas." },
  { id: "tooltip", label: "Tooltip", frameworks: ["mui", "daisyui"], description: "A short hint on hover." },
  { id: "table", label: "Table", frameworks: ["mui", "daisyui"], description: "Rows and columns of data." },
  { id: "skeleton", label: "Skeleton", frameworks: ["mui", "daisyui"], description: "A placeholder while content loads." },
];

const SPECS = new Map(COMPONENT_SPECS.map((spec) => [spec.id, spec]));

export function componentSpec(component: string): ComponentSpec | undefined {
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

export function missingSummary(missing: readonly MissingComponent[]): string {
  return missing
    .map(({ component, layers }) => {
      const shown = layers.slice(0, 3).join(", ");
      const more = layers.length > 3 ? ` and ${layers.length - 3} more` : "";
      const count = layers.length === 1 ? "" : ` (${layers.length})`;
      return `${componentLabel(component).toLowerCase()}${count}: ${shown}${more}`;
    })
    .join("; ");
}

// ------------------------------------------------------- component layers

const text = (name: string, value: string, x: number, y: number, w: number, h: number, extra: Partial<DesignNode> = {}): DesignNode =>
  createNode("text", { name, text: value, x, y, w, h, fill: "none", fontSize: 14, ...extra });

const box = (type: "frame" | "rect" | "ellipse", name: string, x: number, y: number, w: number, h: number, extra: Partial<DesignNode> = {}): DesignNode =>
  createNode(type, { name, x, y, w, h, ...extra });

const BUTTON_FILL = "#4F6BF0";

/** A ready-made layer for a framework component, placed at the origin. */
export function createComponentLayer(component: ComponentId): DesignNode {
  switch (component) {
    case "button":
      return box("frame", "Button", 0, 0, 120, 40, {
        fill: BUTTON_FILL,
        radius: 8,
        component: "button",
        children: [text("Label", "Button", 0, 10, 120, 20, { align: "center", textColor: "#FFFFFF", fontSize: 14, fontWeight: 600 })],
      });
    case "input":
      return box("frame", "Input", 0, 0, 240, 44, {
        fill: "#FFFFFF",
        border: { color: "#C4C7CF", width: 1 },
        radius: 8,
        component: "input",
        children: [text("Placeholder", "Placeholder", 12, 12, 216, 20, { textColor: "#6B6F7A" })],
      });
    case "textarea":
      return box("frame", "Text area", 0, 0, 240, 96, {
        fill: "#FFFFFF",
        border: { color: "#C4C7CF", width: 1 },
        radius: 8,
        component: "textarea",
        children: [text("Placeholder", "Write a message…", 12, 12, 216, 72, { textColor: "#6B6F7A" })],
      });
    case "select":
      return box("frame", "Select", 0, 0, 200, 44, {
        fill: "#FFFFFF",
        border: { color: "#C4C7CF", width: 1 },
        radius: 8,
        component: "select",
        children: [
          text("Value", "Choose…", 12, 12, 160, 20, { textColor: "#6B6F7A" }),
          text("Chevron", "▾", 172, 12, 16, 20, { align: "center", textColor: "#6B6F7A" }),
        ],
      });
    case "checkbox":
      return box("frame", "Checkbox", 0, 0, 160, 24, {
        fill: "none",
        component: "none",
        children: [
          box("rect", "Checkbox box", 0, 2, 20, 20, { fill: "#FFFFFF", border: { color: "#C4C7CF", width: 1 }, radius: 4, component: "checkbox" }),
          text("Label", "Checkbox", 28, 2, 132, 20),
        ],
      });
    case "radio":
      return box("frame", "Radio", 0, 0, 160, 24, {
        fill: "none",
        component: "none",
        children: [
          box("ellipse", "Radio button", 0, 2, 20, 20, { fill: "#FFFFFF", border: { color: "#C4C7CF", width: 1 }, component: "radio" }),
          text("Label", "Option", 28, 2, 132, 20),
        ],
      });
    case "switch":
      return box("frame", "Switch", 0, 0, 52, 28, {
        fill: BUTTON_FILL,
        radius: 14,
        component: "switch",
        children: [box("ellipse", "Thumb", 24, 2, 24, 24, { fill: "#FFFFFF", radius: 12, component: "none" })],
      });
    case "slider":
      return box("frame", "Slider", 0, 0, 220, 24, {
        fill: "none",
        component: "slider",
        children: [
          box("rect", "Rail", 0, 10, 220, 4, { fill: "#C4C7CF", radius: 2, component: "rail" }),
          box("ellipse", "Knob", 120, 2, 20, 20, { fill: BUTTON_FILL, component: "knob" }),
        ],
      });
    case "chip":
      return box("frame", "Chip", 0, 0, 80, 28, {
        fill: "#EEF0FF",
        radius: 14,
        component: "chip",
        children: [text("Label", "Chip", 0, 5, 80, 18, { align: "center", textColor: "#3A4CC7", fontSize: 12, fontWeight: 500 })],
      });
    case "card":
      return box("frame", "Card", 0, 0, 240, 140, {
        fill: "#FFFFFF",
        border: { color: "#E2E4EA", width: 1 },
        radius: 12,
        component: "card",
        children: [
          text("Title", "Card title", 16, 16, 208, 22, { fontSize: 16, fontWeight: 600 }),
          text("Body", "Supporting text for this card.", 16, 44, 208, 64, { fontSize: 13, textColor: "#5A5F6B" }),
        ],
      });
    case "dialog":
      return box("frame", "Dialog", 0, 0, 320, 200, {
        fill: "#FFFFFF",
        border: { color: "#E2E4EA", width: 1 },
        radius: 12,
        component: "dialog",
        children: [
          text("Title", "Dialog title", 20, 20, 280, 24, { fontSize: 18, fontWeight: 600 }),
          text("Body", "Dialog content goes here.", 20, 52, 280, 72),
          box("frame", "Action button", 200, 144, 100, 36, {
            fill: BUTTON_FILL,
            radius: 8,
            component: "button",
            children: [text("Label", "Action", 0, 8, 100, 20, { align: "center", textColor: "#FFFFFF", fontSize: 13, fontWeight: 600 })],
          }),
        ],
      });
    case "alert":
      return box("frame", "Alert", 0, 0, 300, 56, {
        fill: "#EAF4FF",
        border: { color: "#B8DCFF", width: 1 },
        radius: 8,
        component: "alert",
        children: [text("Message", "Important notice", 16, 18, 268, 20, { textColor: "#154A7A" })],
      });
    case "tabs":
      return box("frame", "Tabs", 0, 0, 280, 44, {
        fill: "none",
        component: "tabs",
        children: [
          box("frame", "Tab one", 0, 0, 120, 40, {
            fill: "#FFFFFF",
            radius: 6,
            component: "tab",
            children: [text("Label", "Overview", 0, 10, 120, 20, { align: "center", fontWeight: 600 })],
          }),
          box("frame", "Tab two", 130, 0, 120, 40, {
            fill: "none",
            radius: 6,
            component: "tab",
            children: [text("Label", "Details", 0, 10, 120, 20, { align: "center", textColor: "#5A5F6B" })],
          }),
        ],
      });
    case "tab":
      return box("frame", "Tab", 0, 0, 100, 36, {
        fill: "#FFFFFF",
        border: { color: "#E2E4EA", width: 1 },
        radius: 6,
        component: "tab",
        children: [text("Label", "Tab", 0, 8, 100, 20, { align: "center", fontWeight: 600 })],
      });
    case "menu":
      return box("frame", "Menu", 0, 0, 200, 132, {
        fill: "#FFFFFF",
        border: { color: "#E2E4EA", width: 1 },
        radius: 8,
        component: "menu",
        children: [
          text("Item one", "Item one", 12, 12, 176, 20),
          text("Item two", "Item two", 12, 56, 176, 20),
          text("Item three", "Item three", 12, 100, 176, 20),
        ],
      });
    case "list":
      return box("frame", "List", 0, 0, 260, 104, {
        fill: "#FFFFFF",
        border: { color: "#E2E4EA", width: 1 },
        radius: 8,
        component: "list",
        children: [
          text("Row one", "List item one", 16, 16, 228, 20),
          box("rect", "Divider", 0, 52, 260, 1, { fill: "#E4E7EE", radius: 0, component: "divider" }),
          text("Row two", "List item two", 16, 68, 228, 20),
        ],
      });
    case "avatar":
      return box("ellipse", "Avatar", 0, 0, 40, 40, {
        fill: BUTTON_FILL,
        component: "avatar",
        children: [text("Initial", "A", 0, 9, 40, 22, { align: "center", textColor: "#FFFFFF", fontSize: 16, fontWeight: 600 })],
      });
    case "progress":
      return box("frame", "Progress", 0, 0, 220, 8, {
        fill: "#E4E7EE",
        radius: 999,
        component: "progress",
        children: [box("rect", "Value", 0, 0, 140, 8, { fill: BUTTON_FILL, radius: 999, component: "none" })],
      });
    case "spinner":
      return box("ellipse", "Spinner", 0, 0, 28, 28, {
        fill: "none",
        border: { color: "#C4C7CF", width: 3 },
        component: "spinner",
      });
    case "knob":
      return box("ellipse", "Knob", 0, 0, 20, 20, { fill: BUTTON_FILL, component: "knob" });
    case "rail":
      return box("rect", "Rail", 0, 0, 64, 240, { fill: "#F1F2F6", radius: 12, component: "rail" });
    case "divider":
      return box("rect", "Divider", 0, 0, 240, 1, { fill: "#E4E7EE", radius: 0, component: "divider" });
    case "tooltip":
      return box("frame", "Tooltip", 0, 0, 140, 32, {
        fill: "#1F2329",
        radius: 6,
        component: "tooltip",
        children: [text("Label", "Tooltip text", 8, 8, 124, 16, { align: "center", textColor: "#FFFFFF", fontSize: 12 })],
      });
    case "table":
      return box("frame", "Table", 0, 0, 320, 170, {
        fill: "#FFFFFF",
        border: { color: "#E2E4EA", width: 1 },
        radius: 8,
        component: "table",
        children: [
          box("rect", "Header background", 0, 0, 320, 40, { fill: "#F4F5F8", radius: 0, component: "none" }),
          text("Header one", "Name", 12, 12, 140, 20, { fontSize: 13, fontWeight: 600 }),
          text("Header two", "Status", 180, 12, 128, 20, { fontSize: 13, fontWeight: 600 }),
          box("rect", "Divider", 0, 40, 320, 1, { fill: "#E4E7EE", radius: 0, component: "divider" }),
          text("Cell one", "Item 1", 12, 56, 140, 20, { fontSize: 13 }),
          text("Cell two", "Ready", 180, 56, 128, 20, { fontSize: 13, textColor: "#2E7D32" }),
          text("Cell three", "Item 2", 12, 96, 140, 20, { fontSize: 13 }),
          text("Cell four", "Draft", 180, 96, 128, 20, { fontSize: 13, textColor: "#6B6F7A" }),
        ],
      });
    case "skeleton":
      return box("rect", "Skeleton", 0, 0, 220, 16, { fill: "#E7E9EE", radius: 6, component: "skeleton" });
  }
}
