// The widgets of a page and what places them.

import { SWT } from "./swt.ts";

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

/** What the widget classes of SWT, JFace and Tabris are drawn as. */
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
  /** The child a stack shows; its first one when nothing is chosen. */
  topControl: Widget | null;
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

export const UNKNOWN_PICTURE: Picture = { t: "picture", file: null, paint: null };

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
