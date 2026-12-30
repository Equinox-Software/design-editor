// How UI libraries draw their components by default. A look only changes how
// layers are shown and exported; the design itself keeps its own values.

import type { DesignDoc, DesignNode } from "../design/model.ts";
import { channels, parseHex } from "../product/theme.ts";
import { componentOf, emphasisOf, type Component } from "./components.ts";
import { resolveColor } from "../design/tokens.ts";

export type Look = "design" | "tabris" | "mui" | "daisyui" | "egui";

export const LOOKS: ReadonlyArray<{ id: Look; label: string }> = [
  { id: "design", label: "As designed" },
  { id: "tabris", label: "Tabris" },
  { id: "mui", label: "Material (MUI)" },
  { id: "daisyui", label: "daisyUI (Tailwind)" },
  { id: "egui", label: "egui (Rust)" },
];

export function isLook(value: unknown): value is Look {
  return LOOKS.some((look) => look.id === value);
}

export interface Shadow {
  y: number;
  blur: number;
  spread: number;
  color: string;
}

/** What a look decides about a box. Anything left out stays as designed. */
interface BoxStyle {
  fill?: string;
  line?: string | null;
  lineWidth?: number;
  radius?: number;
  text?: string;
  shadow?: Shadow[];
  motion?: Motion;
}

/** How the editor animates a component; pictures show it at rest. */
export type Motion = "spin" | "pulse";

interface LookStyle {
  font: string;
  /** Color of the active parts inside of components, such as the current page of a pagination. */
  accent?: string;
  /** Color of all text outside of buttons and chips. */
  text?: string;
  button: { weight?: number; uppercase?: boolean };
  boxes: Partial<Record<Component | "button-filled" | "chip-filled" | "checkbox-filled" | "radio-filled", BoxStyle>>;
}

const PILL = 999;
const black = (alpha: number): string => `rgba(0, 0, 0, ${alpha})`;

/** Looks of one family: a primary color, lines, and radii for controls and boxes. */
function library(style: {
  font: string;
  text?: string;
  /** Dark color of text and of boxes that invert it. */
  ink: string;
  screen: string;
  surface: string;
  field?: string;
  line: string;
  divider: string;
  primary: string;
  onPrimary: string;
  outlined: { fill: string; text: string; line: string | null };
  button: { weight: number; uppercase?: boolean; shadow?: Shadow[] };
  card: { line: string | null; shadow?: Shadow[] };
  appBar: { fill: string; text: string };
  radius: { control: number; box: number; chip: number; check: number };
}): LookStyle {
  const { radius, primary, onPrimary, outlined } = style;
  const marked: BoxStyle = { fill: primary, line: null };
  const field: BoxStyle = { fill: style.field ?? style.surface, line: style.line, radius: radius.control };
  const panel: BoxStyle = { fill: style.surface, line: style.line, radius: radius.box };
  const bare: BoxStyle = { fill: "none", line: null };
  return {
    font: style.font,
    accent: primary,
    text: style.text,
    button: style.button,
    boxes: {
      screen: { fill: style.screen, line: null, radius: 0 },
      card: { fill: style.surface, line: style.card.line, radius: radius.box, shadow: style.card.shadow },
      dialog: {
        fill: style.surface,
        line: style.card.line,
        radius: radius.box,
        shadow: style.card.shadow ?? [{ y: 8, blur: 24, spread: 0, color: black(0.18) }],
      },
      input: field,
      textarea: field,
      select: field,
      menu: panel,
      list: panel,
      table: panel,
      button: { ...outlined, radius: radius.control },
      "button-filled": { fill: primary, text: onPrimary, line: null, radius: radius.control, shadow: style.button.shadow },
      chip: { ...outlined, radius: radius.chip },
      "chip-filled": { fill: primary, text: onPrimary, line: null, radius: radius.chip },
      checkbox: { fill: style.surface, line: style.line, radius: radius.check },
      "checkbox-filled": { ...marked, radius: radius.check },
      radio: { fill: style.surface, line: style.line, radius: PILL },
      "radio-filled": { ...marked, radius: PILL },
      knob: { ...marked, radius: PILL },
      progress: { ...marked, radius: PILL },
      rail: { fill: style.line, line: null, radius: PILL },
      divider: { fill: style.divider, line: null, radius: 0 },
      alert: { fill: outlined.fill, line: outlined.line, radius: radius.control },
      switch: { ...marked, radius: PILL },
      slider: bare,
      tabs: bare,
      tab: { ...bare, radius: radius.control },
      avatar: { ...marked, text: onPrimary, radius: PILL },
      spinner: { fill: "none", line: style.line, lineWidth: 3, text: primary, radius: PILL, motion: "spin" },
      tooltip: { fill: style.ink, text: style.surface, line: null, radius: radius.control },
      skeleton: { fill: style.divider, line: null, motion: "pulse" },
      autocomplete: field,
      "number-field": field,
      "date-picker": field,
      "file-input": field,
      "button-group": field,
      "toggle-group": field,
      "color-button": { line: style.line, radius: radius.check },
      fab: { ...marked, text: onPrimary, radius: PILL, shadow: [{ y: 3, blur: 8, spread: 0, color: black(0.28) }] },
      link: { ...bare, text: primary },
      badge: { ...marked, text: onPrimary, radius: PILL },
      accordion: panel,
      drawer: { ...panel, radius: 0 },
      "bottom-nav": { ...panel, radius: 0 },
      stat: { ...panel, shadow: style.card.shadow },
      window: { ...panel, shadow: [{ y: 8, blur: 24, spread: 0, color: black(0.18) }] },
      "app-bar": { ...style.appBar, line: null, radius: 0 },
      snackbar: { fill: "#323232", text: "#FFFFFF", line: null, radius: radius.control },
      "radial-progress": { fill: "none", line: primary, lineWidth: 5, radius: PILL },
      kbd: { fill: style.surface, line: style.line, radius: radius.check },
      rating: bare,
      breadcrumbs: bare,
      pagination: bare,
      stepper: bare,
      timeline: bare,
      "tree-view": bare,
    },
  };
}

const STYLES: Record<Exclude<Look, "design">, LookStyle> = {
  // Tabris keeps the colors an app sets on its widgets and draws the rest the way Android does.
  tabris: {
    font: "Roboto, 'Segoe UI', sans-serif",
    button: {},
    boxes: {
      input: { line: "#8C8C8C", radius: 4 },
      button: { radius: 4 },
      "button-filled": { line: null, radius: 4, shadow: [{ y: 1, blur: 3, spread: 0, color: black(0.24) }] },
      checkbox: { fill: "#FFFFFF", line: "#8C8C8C", radius: 3 },
      "checkbox-filled": { fill: "#039BE5", line: null, radius: 3 },
      radio: { fill: "#FFFFFF", line: "#8C8C8C", radius: PILL },
      "radio-filled": { fill: "#039BE5", line: null, radius: PILL },
      divider: { fill: "#C6C6C6", line: null, radius: 0 },
    },
  },
  mui: library({
    font: "Roboto, Helvetica, Arial, sans-serif",
    ink: black(0.87),
    screen: "#FFFFFF",
    surface: "#FFFFFF",
    line: black(0.23),
    divider: black(0.12),
    primary: "#1976D2",
    onPrimary: "#FFFFFF",
    outlined: { fill: "none", text: "#1976D2", line: "rgba(25, 118, 210, 0.5)" },
    button: {
      weight: 500,
      uppercase: true,
      shadow: [
        { y: 3, blur: 1, spread: -2, color: black(0.2) },
        { y: 2, blur: 2, spread: 0, color: black(0.14) },
        { y: 1, blur: 5, spread: 0, color: black(0.12) },
      ],
    },
    card: {
      line: null,
      shadow: [
        { y: 2, blur: 1, spread: -1, color: black(0.2) },
        { y: 1, blur: 1, spread: 0, color: black(0.14) },
        { y: 1, blur: 3, spread: 0, color: black(0.12) },
      ],
    },
    appBar: { fill: "#1976D2", text: "#FFFFFF" },
    radius: { control: 4, box: 4, chip: 16, check: 2 },
  }),
  daisyui: library({
    font: "ui-sans-serif, system-ui, sans-serif",
    ink: "#18181B",
    screen: "#F8F8F8",
    surface: "#FFFFFF",
    line: "rgba(24, 24, 27, 0.2)",
    divider: "rgba(24, 24, 27, 0.1)",
    primary: "#422AD5",
    onPrimary: "#E0E7FF",
    outlined: { fill: "#F8F8F8", text: "#18181B", line: "rgba(24, 24, 27, 0.12)" },
    button: { weight: 600, shadow: [{ y: 1, blur: 2, spread: 0, color: black(0.12) }] },
    card: {
      line: null,
      shadow: [
        { y: 1, blur: 3, spread: 0, color: black(0.1) },
        { y: 1, blur: 2, spread: -1, color: black(0.1) },
      ],
    },
    appBar: { fill: "#FFFFFF", text: "#18181B" },
    radius: { control: 4, box: 8, chip: 8, check: 4 },
  }),
  egui: library({
    font: "Ubuntu, 'Segoe UI', sans-serif",
    text: "#505050",
    ink: "#505050",
    screen: "#F8F8F8",
    surface: "#F8F8F8",
    field: "#FFFFFF",
    line: "#BEBEBE",
    divider: "#BEBEBE",
    primary: "#90D1FF",
    onPrimary: "#00537D",
    outlined: { fill: "#E6E6E6", text: "#3C3C3C", line: null },
    button: { weight: 400 },
    card: { line: "#BEBEBE" },
    appBar: { fill: "#F8F8F8", text: "#3C3C3C" },
    radius: { control: 2, box: 6, chip: 2, check: 2 },
  }),
};

/** What the layers inside a button or chip take over from it. */
export interface Inherited {
  color?: string;
  accent?: string;
  weight?: number;
  uppercase?: boolean;
}

export interface Dressed {
  /** The layer with the values the look gives it; the layer itself when nothing changes. */
  node: DesignNode;
  shadow: Shadow[];
  font: string;
  uppercase: boolean;
  motion?: Motion;
  /** Passed on to the layers inside. */
  inherited: Inherited;
}

const NOTHING: Inherited = {};
const NO_SHADOW: Shadow[] = [];
/** A checkbox or radio button that is larger holds its label as well. */
const MAX_MARK = 28;

/** Components with parts that stand out in the color of the library. */
const WITH_ACTIVE_PARTS: ReadonlySet<Component | null> = new Set<Component>(["progress", "toggle-group", "pagination", "stepper", "timeline"]);

/** How far apart red, green and blue are in a color that is not a grey. */
const MIN_CHROMA = 60;

/** Grey parts are at rest, colored ones are active. */
function isColored(doc: DesignDoc, node: DesignNode): boolean {
  const hex = parseHex(resolveColor(doc, node.fill));
  if (!hex) return false;
  const rgb = channels(hex);
  return Math.max(...rgb) - Math.min(...rgb) > MIN_CHROMA;
}

function boxStyleOf(style: LookStyle, component: Component, isFilled: boolean): BoxStyle | undefined {
  return (isFilled ? style.boxes[`${component}-filled` as keyof LookStyle["boxes"]] : undefined) ?? style.boxes[component];
}

/** One layer as the look shows it. `inherited` comes from the layer around it. */
export function dressNode(doc: DesignDoc, node: DesignNode, isRoot: boolean, look: Look, inherited: Inherited = NOTHING): Dressed {
  if (look === "design") return { node, shadow: NO_SHADOW, font: "", uppercase: false, inherited: NOTHING };
  const style = STYLES[look];

  if (node.type === "text" || node.type === "icon") {
    const isText = node.type === "text";
    const textColor = inherited.color ?? (isText ? style.text : undefined) ?? node.textColor;
    const fontWeight = inherited.weight ?? node.fontWeight;
    const isSame = textColor === node.textColor && fontWeight === node.fontWeight;
    return {
      node: isSame ? node : { ...node, textColor, fontWeight },
      shadow: NO_SHADOW,
      font: isText ? style.font : "",
      uppercase: isText && inherited.uppercase === true,
      inherited,
    };
  }

  const component = componentOf(node, isRoot);
  const holdsLabel = (component === "checkbox" || component === "radio") && node.w > MAX_MARK;
  const box = component && !holdsLabel && !node.image ? boxStyleOf(style, component, emphasisOf(doc, node) === "filled") : undefined;
  if (!box) {
    const isActive = inherited.accent !== undefined && node.type !== "image" && isColored(doc, node);
    return { node: isActive ? { ...node, fill: inherited.accent! } : node, shadow: NO_SHADOW, font: "", uppercase: false, inherited };
  }

  const dressed: DesignNode = {
    ...node,
    shadow: box.shadow ? undefined : node.shadow,
    // The bar of a progress with a value inside is only its track.
    fill: (component === "progress" && node.children.length > 0 ? style.boxes.rail?.fill : box.fill) ?? node.fill,
    radius: box.radius ?? node.radius,
    border: box.line === undefined ? node.border : box.line === null ? null : { color: box.line, width: box.lineWidth ?? 1 },
  };
  const isControl = component === "button" || component === "chip" || box.text !== undefined;
  return {
    node: dressed,
    shadow: box.shadow ?? NO_SHADOW,
    font: "",
    uppercase: false,
    motion: box.motion,
    inherited: isControl
      ? { color: box.text, ...(component === "button" ? { weight: style.button.weight, uppercase: style.button.uppercase } : {}) }
      : WITH_ACTIVE_PARTS.has(component)
        ? { ...inherited, accent: style.accent }
        : inherited,
  };
}
