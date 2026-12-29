// Widgets, layouts and the values that Java page code computes with.

import { humanize } from "../../src/core/jsonforms/schema.ts";
import type { ClassDecl, Expr, JavaFile, Stmt } from "./parser.ts";

export interface ScreenSize {
  w: number;
  h: number;
}

/** Screen the pages are drawn for unless another one is asked for. */
export const PHONE: ScreenSize = { w: 390, h: 844 };

/** Heights Android gives a field and a button. */
export const FIELD_HEIGHT = 48;
export const BUTTON_HEIGHT = 46;

export type WidgetKind = "composite" | "label" | "button" | "text" | "combo" | "image" | "canvas" | "list" | "date" | "progress";

export interface GridData {
  t: "gridData";
  hAlign: number;
  vAlign: number;
  hGrab: boolean;
  vGrab: boolean;
  hSpan: number;
  vSpan: number;
  width: number;
  height: number;
  indent: number;
  vIndent: number;
  exclude: boolean;
}

export interface GridLayout {
  t: "layout";
  kind: "grid" | "fill" | "row" | "stack";
  columns: number;
  equal: boolean;
  left: number;
  right: number;
  top: number;
  bottom: number;
  hGap: number;
  vGap: number;
  vertical: boolean;
  topControl: Value;
}

/** An image the code loads or paints; both are empty when only the run time knows it. */
export interface Picture {
  t: "picture";
  file: { path: string; loader: string } | null;
  /** Size of the file in pixels, where it is known. */
  size?: { w: number; h: number } | null;
  paint: { color: string; radius: number } | null;
}

/** An entry of the title bar. */
export interface PageAction {
  t: "action";
  id: string;
  title: string;
  picture: Picture | null;
  visible: boolean;
  enabled: boolean;
  /** Listed in the menu behind the three dots. */
  isInMenu: boolean;
}

export interface Widget {
  kind: WidgetKind;
  /** Class the code created, e.g. "AppButton". */
  type: string;
  name: string;
  style: number;
  text: string;
  /** The text stands for a value only known at run time. */
  dynamic: boolean;
  message: string;
  picture: Picture | null;
  background: string | null;
  radius: number;
  foreground: string | null;
  /** In points. */
  fontSize: number;
  bold: boolean;
  gridData: GridData | null;
  layout: GridLayout | null;
  children: Widget[];
  parent: Widget | null;
  visible: boolean;
  enabled: boolean;
  selected: boolean;
  /** Keeps room for its scrollbar at the right edge. */
  hasScrollbar: boolean;
  /** Simple names of the pages a tap can lead to. */
  links: string[];
}

export interface JavaSources {
  /** Language of the texts and numbers. */
  readonly language: string;
  /** The file that declares a fully qualified top-level class. */
  load(name: string): JavaFile | null;
  /** The texts of a resource bundle, by its Java name. */
  messages(bundle: string): Record<string, string> | null;
  /** The page class registered under an id, given the name of the constant that holds the id. */
  pageOf(constant: string): string | null;
  pictureSize(path: string, loader: string): { w: number; h: number } | null;
}

export interface PageResult {
  title: string;
  root: Widget;
  /** A dialog covers the screen and brings its own title. */
  isPopup: boolean;
  canGoBack: boolean;
  actions: PageAction[];
  /** Statements that could not be run. */
  skipped: number;
}

// ------------------------------------------------------------ values

export class Unknown {
  constructor(readonly label: string) {}
}

export interface ClassInfo {
  decl: ClassDecl;
  file: JavaFile;
  outer: ClassInfo | null;
  statics: Map<string, Value> | null;
}

export class Obj {
  readonly fields = new Map<string, Value>();
  widget: Widget | null = null;
  constructor(
    readonly cls: ClassInfo,
    /** Set for enum constants. */
    readonly constant: string | null = null,
    readonly scope: Scope | null = null,
  ) {}
}

export class ClassRef {
  constructor(
    readonly name: string,
    readonly info: ClassInfo | null,
  ) {}
}

export class Lambda {
  constructor(
    readonly params: string[],
    readonly body: Expr | Stmt[],
    readonly scope: Scope,
    readonly method: string | null = null,
  ) {}
}

export class Bundle {
  constructor(readonly texts: Record<string, string>) {}
}

interface NativeWidget {
  t: "widget";
  widget: Widget;
}

export interface Color {
  t: "color";
  hex: string;
}

interface Font {
  t: "font";
  size: number;
  style: number;
}

/** A StringBuilder. */
export interface Builder {
  t: "builder";
  text: string;
}

/** What getSize, getBounds and the like return. */
interface Area {
  t: "area";
  w: number;
  h: number;
}

/** A field looked up by name through reflection. */
interface Member {
  t: "member";
  name: string;
}

export interface Factory {
  t: "factory";
  of: GridData | GridLayout;
}

export type Value =
  | string
  | number
  | boolean
  | null
  | undefined
  | Unknown
  | Obj
  | ClassRef
  | Lambda
  | Bundle
  | NativeWidget
  | Color
  | Font
  | Factory
  | Builder
  | Member
  | Area
  | Picture
  | PageAction
  | GridData
  | GridLayout
  | Value[];

export class Scope {
  readonly names = new Map<string, Value>();
  constructor(
    readonly self: Obj | null,
    readonly cls: ClassInfo,
    readonly parent: Scope | null = null,
  ) {}

  owner(name: string): Scope | null {
    if (this.names.has(name)) return this;
    for (let scope: Scope | null = this.parent; scope; scope = scope.parent) if (scope.names.has(name)) return scope;
    return null;
  }
}

export type Signal = { k: "break" | "continue" | "throw" } | { k: "return"; value: Value } | null;

export class LimitReached extends Error {}

export const ACTION_CALL = /ActionConfiguration$|^setAction(Visible|Enabled)$/;

export const isTagged = <T extends string>(value: Value, tag: T): value is Extract<Value, { t: T }> =>
  typeof value === "object" && value !== null && "t" in value && value.t === tag;

export function widgetOf(value: Value): Widget | null {
  if (value instanceof Obj) return value.widget;
  return isTagged(value, "widget") ? value.widget : null;
}

// ------------------------------------------------------------ SWT

export const SWT: Record<string, number> = {
  NONE: 0,
  NORMAL: 0,
  DEFAULT: -1,
  BOLD: 1,
  ITALIC: 2,
  PUSH: 8,
  CHECK: 32,
  RADIO: 16,
  TOGGLE: 2,
  MULTI: 2,
  SINGLE: 4,
  READ_ONLY: 8,
  WRAP: 64,
  BORDER: 2048,
  CENTER: 16777216,
  LEFT: 16384,
  LEAD: 16384,
  RIGHT: 131072,
  TRAIL: 131072,
  FILL: 4,
  TOP: 128,
  UP: 128,
  BOTTOM: 1024,
  DOWN: 1024,
  BEGINNING: 1,
  END: 16777224,
  V_SCROLL: 512,
  H_SCROLL: 256,
  HORIZONTAL: 256,
  VERTICAL: 512,
  PASSWORD: 4194304,
  SEARCH: 128,
  SEPARATOR: 2,
  FLAT: 8388608,
  DROP_DOWN: 4,
  NO_FOCUS: 524288,
  MouseDown: 3,
  MouseUp: 4,
  MouseDoubleClick: 8,
  Selection: 13,
  DefaultSelection: 14,
  Resize: 11,
  COLOR_WHITE: 1,
  COLOR_BLACK: 2,
  COLOR_RED: 3,
  COLOR_DARK_RED: 4,
  COLOR_GREEN: 5,
  COLOR_DARK_GREEN: 6,
  COLOR_YELLOW: 7,
  COLOR_DARK_YELLOW: 8,
  COLOR_BLUE: 9,
  COLOR_DARK_BLUE: 10,
  COLOR_MAGENTA: 11,
  COLOR_DARK_MAGENTA: 12,
  COLOR_CYAN: 13,
  COLOR_DARK_CYAN: 14,
  COLOR_GRAY: 15,
  COLOR_DARK_GRAY: 16,
  COLOR_WIDGET_DARK_SHADOW: 17,
  COLOR_WIDGET_NORMAL_SHADOW: 18,
  COLOR_WIDGET_LIGHT_SHADOW: 19,
  COLOR_WIDGET_HIGHLIGHT_SHADOW: 20,
  COLOR_WIDGET_FOREGROUND: 21,
  COLOR_WIDGET_BACKGROUND: 22,
  COLOR_WIDGET_BORDER: 23,
  COLOR_LIST_FOREGROUND: 24,
  COLOR_LIST_BACKGROUND: 25,
};
export const SYSTEM_COLORS = [
  "",
  "#FFFFFF",
  "#000000",
  "#FF0000",
  "#800000",
  "#00FF00",
  "#008000",
  "#FFFF00",
  "#808000",
  "#0000FF",
  "#000080",
  "#FF00FF",
  "#800080",
  "#00FFFF",
  "#008080",
  "#C0C0C0",
  "#808080",
  "#696969",
  "#A0A0A0",
  "#E3E3E3",
  "#FFFFFF",
  "#000000",
  "#F0F0F0",
  "#646464",
  "#000000",
  "#FFFFFF",
];
export const TAP_EVENTS = new Set([SWT.MouseDown, SWT.MouseUp, SWT.MouseDoubleClick, SWT.Selection, SWT.DefaultSelection]);

export const WIDGETS: Record<string, WidgetKind> = {
  Composite: "composite",
  ScrollingComposite: "composite",
  ScrolledComposite: "composite",
  RefreshComposite: "composite",
  Group: "composite",
  Shell: "composite",
  Label: "label",
  CLabel: "label",
  Link: "label",
  Button: "button",
  Text: "text",
  StyledText: "text",
  Spinner: "text",
  Combo: "combo",
  CCombo: "combo",
  ComboViewer: "combo",
  ImageView: "image",
  Swiper: "image",
  Swipe: "image",
  VideoView: "image",
  Browser: "image",
  Canvas: "canvas",
  ClientCanvas: "canvas",
  Tree: "list",
  TreeViewer: "list",
  Table: "list",
  TableViewer: "list",
  List: "list",
  ListViewer: "list",
  DateTime: "date",
  ProgressBar: "progress",
  Scale: "progress",
  Slider: "progress",
};

/** Classes whose objects carry data or behaviour, never widgets. */
export const OPAQUE =
  /(BO|BOImpl|Model|Service|ServiceImpl|DTO|Dto|Handler|Controller|Strategy|Converter|Manager|PD|Action|Helper|Navigator|Dialog|Popup|Scanner|ScannerImpl|LoadingIndicator|Exception)$|^(To|Type)[A-Z]/;
export const PHONE_NAME = /^(SMART)?PHONE$/;
export const SIZE_GETTER = /^(getSize|getBounds|getClientArea|computeSize)$/;
/** Getters that only unwrap what they are called on. */
export const UNWRAPS =
  /^(getValue|get|toString|orElse|intValue|trim|concat|stripTrailingZeros|toPlainString|toUpperCase|toLowerCase|getInstance|getModel|name|formatted)$/;

export const gridData = (fill: boolean): GridData => ({
  t: "gridData",
  hAlign: fill ? SWT.FILL : SWT.BEGINNING,
  vAlign: fill ? SWT.FILL : SWT.CENTER,
  hGrab: false,
  vGrab: false,
  hSpan: 1,
  vSpan: 1,
  width: -1,
  height: -1,
  indent: 0,
  vIndent: 0,
  exclude: false,
});
export const layoutOf = (kind: GridLayout["kind"], margin: number, gap = 5): GridLayout => ({
  t: "layout",
  kind,
  columns: 1,
  equal: false,
  left: margin,
  right: margin,
  top: margin,
  bottom: margin,
  hGap: gap,
  vGap: gap,
  vertical: false,
  topControl: null,
});

export function createWidget(kind: WidgetKind, type: string, parent: Widget | null, wanted: number): Widget {
  const isPush = kind === "button" && (wanted & (SWT.CHECK | SWT.RADIO | SWT.TOGGLE | SWT.PUSH)) === 0;
  const widget: Widget = {
    kind,
    type,
    name: "",
    style: isPush ? wanted | SWT.PUSH : wanted,
    text: "",
    dynamic: false,
    message: "",
    picture: null,
    background: null,
    radius: 0,
    foreground: null,
    fontSize: 14,
    bold: false,
    gridData: null,
    layout: null,
    children: [],
    parent,
    visible: true,
    enabled: true,
    selected: false,
    hasScrollbar: false,
    links: [],
  };
  parent?.children.push(widget);
  return widget;
}

/** Questions about the device; the pages are drawn as an Android phone shows them. */
export const IS_ANDROID = /^is\w*Android/i;
export const IS_APPLE = /^is\w*(Apple|IOS|IPhone|IPad|HomeIndicator)/i;

export const UNKNOWN_PICTURE: Picture = { t: "picture", file: null, paint: null };
export const IMAGE_FILE = /\.(png|jpe?g|gif|svg)$/i;
export const IMAGE_MAKER = /image|icon|picture|logo|rectangle/i;

/** "getLogo" most likely returns logo.png. */
export const pictureNamed = (label: string): Picture => {
  const name = label.replace(/^(get|load|create)(?=[A-Z])/, "").replace(/^./, (first) => first.toLowerCase());
  return /^\w+$/.test(name) ? { t: "picture", file: { path: `${name}.png`, loader: "" }, paint: null } : UNKNOWN_PICTURE;
};

export const hex = (parts: number[]): string =>
  `#${parts
    .slice(0, 3)
    .map((part) =>
      Math.max(0, Math.min(255, Math.round(part)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")
    .toUpperCase()}`;

/** "getArticleId" → "Article id". */
export const readable = (label: string): string => humanize(label.replace(/^(get|is|has|create|to)(?=[A-Z])/, ""));
