// Shared vocabulary of the Live tab: the style controls offered for a picked
// element, the messages between the editor and the inspected page, and the CSS
// export of the applied overrides. Pure data and functions - it runs in the
// editor, in the page and in tests.

export interface CapturedLayer {
  kind: "box" | "text" | "image";
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fill?: string;
  radius?: number;
  border?: { color: string; width: number };
  opacity?: number;
  text?: string;
  fontSize?: number;
  fontWeight?: number;
  /** Multiple of the font size, for a text of several lines. */
  lineHeight?: number;
  letterSpacing?: number;
  color?: string;
  align?: "left" | "center" | "right";
  /** Data URL of a picture. */
  url?: string;
  /** Address of a picture the page itself was not allowed to read. */
  source?: string;
  /** Stable CSS selector of the element this layer was captured from. */
  selector?: string;
  shadow?: { color: string; x: number; y: number; blur: number; spread: number };
  children?: CapturedLayer[];
}

export interface PageCapture {
  title: string;
  /** Address of the page, so a later capture can update its screen. */
  url?: string;
  width: number;
  height: number;
  /** How far the page was scrolled. */
  scrollX?: number;
  scrollY?: number;
  background: string;
  layers: CapturedLayer[];
  /** The page had more layers than a capture takes. */
  isCut: boolean;
}

export const LIVE_CHANNEL = "slate-live";

/** Hosts the live proxy and the bridge treat as the local machine. */
export function isLoopbackHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return host === "localhost" || host.endsWith(".localhost") || host === "127.0.0.1" || host === "::1";
}

export interface LiveRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What the editor knows about the picked element. */
export interface LiveElementInfo {
  tag: string;
  id: string;
  classes: string[];
  text: string;
  /** A stable CSS selector for the element, for the CSS export. */
  selector: string;
  rect: LiveRect;
}

/** One style declaration the editor applied to the page. */
export interface LiveOverride {
  selector: string;
  prop: string;
  value: string;
}

export interface LiveStyleProp {
  prop: string;
  label: string;
  kind?: "color" | "keyword";
  keywords?: string[];
}

export interface LiveStyleGroup {
  title: string;
  props: LiveStyleProp[];
}

/** The properties the Live tab offers as controls, grouped for the sidebar. */
export const LIVE_STYLE_GROUPS: LiveStyleGroup[] = [
  {
    title: "Layout",
    props: [
      { prop: "display", label: "Display", kind: "keyword", keywords: ["block", "flex", "grid", "inline", "inline-flex", "inline-block", "none"] },
      { prop: "width", label: "Width" },
      { prop: "height", label: "Height" },
      { prop: "padding", label: "Padding" },
      { prop: "margin", label: "Margin" },
      { prop: "gap", label: "Gap" },
      { prop: "flex-direction", label: "Direction", kind: "keyword", keywords: ["row", "column", "row-reverse", "column-reverse"] },
      { prop: "align-items", label: "Align", kind: "keyword", keywords: ["stretch", "flex-start", "center", "flex-end", "baseline"] },
      {
        prop: "justify-content",
        label: "Justify",
        kind: "keyword",
        keywords: ["flex-start", "center", "flex-end", "space-between", "space-around", "space-evenly"],
      },
    ],
  },
  {
    title: "Typography",
    props: [
      { prop: "font-size", label: "Size" },
      { prop: "font-weight", label: "Weight", kind: "keyword", keywords: ["300", "400", "500", "600", "700", "800"] },
      { prop: "line-height", label: "Line height" },
      { prop: "letter-spacing", label: "Letter spacing" },
      { prop: "text-align", label: "Align", kind: "keyword", keywords: ["left", "center", "right", "justify"] },
      { prop: "text-transform", label: "Transform", kind: "keyword", keywords: ["none", "uppercase", "lowercase", "capitalize"] },
      { prop: "color", label: "Color", kind: "color" },
    ],
  },
  {
    title: "Appearance",
    props: [
      { prop: "background-color", label: "Background", kind: "color" },
      { prop: "border", label: "Border" },
      { prop: "border-radius", label: "Radius" },
      { prop: "box-shadow", label: "Shadow" },
      { prop: "opacity", label: "Opacity" },
      { prop: "transform", label: "Transform" },
      { prop: "filter", label: "Filter" },
    ],
  },
];

export const LIVE_STYLE_PROPS: string[] = LIVE_STYLE_GROUPS.flatMap((group) => group.props.map((prop) => prop.prop));

/** Messages the editor sends to the page. */
export type LiveCommand =
  | { channel: typeof LIVE_CHANNEL; type: "hello" }
  | { channel: typeof LIVE_CHANNEL; type: "pick"; enabled: boolean }
  | { channel: typeof LIVE_CHANNEL; type: "style"; prop: string; value: string }
  | { channel: typeof LIVE_CHANNEL; type: "clear"; prop: string; selector?: string }
  | { channel: typeof LIVE_CHANNEL; type: "reset" }
  | { channel: typeof LIVE_CHANNEL; type: "capture" }
  | { channel: typeof LIVE_CHANNEL; type: "dots"; enabled: boolean };

/** Messages the page sends back to the editor. */
export type LiveEvent =
  | { channel: typeof LIVE_CHANNEL; type: "ready" }
  | { channel: typeof LIVE_CHANNEL; type: "selected"; info: LiveElementInfo | null; styles: Record<string, string>; overrides: LiveOverride[] }
  | { channel: typeof LIVE_CHANNEL; type: "overrides"; overrides: LiveOverride[] }
  | { channel: typeof LIVE_CHANNEL; type: "captured"; page: PageCapture };

const COMMAND_TYPES = new Set(["hello", "pick", "style", "clear", "reset", "capture", "dots"]);
const EVENT_TYPES = new Set(["ready", "selected", "overrides", "captured"]);

function isMessageOf(data: unknown, types: Set<string>): data is { channel: string; type: string } {
  if (!data || typeof data !== "object") return false;
  const message = data as { channel?: unknown; type?: unknown };
  return message.channel === LIVE_CHANNEL && typeof message.type === "string" && types.has(message.type);
}

export function isLiveCommand(data: unknown): data is LiveCommand {
  return isMessageOf(data, COMMAND_TYPES);
}

export function isLiveEvent(data: unknown): data is LiveEvent {
  return isMessageOf(data, EVENT_TYPES);
}

/** CSS for the applied overrides, grouped by selector - what Copy CSS yields. */
export function overridesToCss(overrides: LiveOverride[]): string {
  const bySelector = new Map<string, LiveOverride[]>();
  for (const override of overrides) {
    const list = bySelector.get(override.selector) ?? [];
    list.push(override);
    bySelector.set(override.selector, list);
  }
  const blocks: string[] = [];
  for (const [selector, list] of bySelector) {
    const lines = list.map((override) => `  ${override.prop}: ${override.value} !important;`);
    blocks.push(`${selector} {\n${lines.join("\n")}\n}`);
  }
  return blocks.length > 0 ? `${blocks.join("\n\n")}\n` : "";
}
