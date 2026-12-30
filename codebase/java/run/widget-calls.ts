// What the methods of a widget do to it.

import { SWT, TAP_EVENTS } from "../swt.ts";
import { gridData, type Picture, UNKNOWN_PICTURE, type Widget } from "../widgets.ts";
import type { WidgetHost } from "./machine.ts";
import { pictureNamed } from "./pictures.ts";
import { isTagged, shown, Unknown, type Value, widgetOf } from "./values.ts";

interface WidgetCall {
  widget: Widget;
  /** The widget as the code has it. */
  self: Value;
  args: Value[];
  host: WidgetHost;
}

/** Takes a widget out of its parent; false when it is in none. */
function takeOut(widget: Widget): boolean {
  const siblings = widget.parent?.children;
  if (!siblings?.includes(widget)) return false;
  siblings.splice(siblings.indexOf(widget), 1);
  return true;
}

/** Moves a widget beside another one, or to the edge when no sibling is named. */
function moveBeside(widget: Widget, sibling: Widget | null, isAbove: boolean): void {
  if (!takeOut(widget)) return;
  const siblings = widget.parent!.children;
  const index = sibling ? siblings.indexOf(sibling) : -1;
  const place = isAbove ? Math.max(0, index) : index < 0 ? siblings.length : index + 1;
  siblings.splice(place, 0, widget);
}

function pictureOf(value: Value, host: WidgetHost): Picture | null {
  if (value === null || isTagged(value, "picture")) return value;
  return value instanceof Unknown ? host.withSize(pictureNamed(value.label)) : UNKNOWN_PICTURE;
}

/** Calls that set something and return nothing. */
const SETTERS: Record<string, (widget: Widget, value: Value, call: WidgetCall) => void> = {
  setText(widget, value) {
    widget.text = shown(value);
    widget.dynamic = value instanceof Unknown;
  },
  setMessage(widget, value) {
    widget.message = shown(value);
  },
  setImage(widget, value, { host }) {
    widget.picture = pictureOf(value, host);
  },
  setBackgroundImage(widget, value) {
    if (isTagged(value, "picture") && value.paint) Object.assign(widget, { background: value.paint.color, radius: value.paint.radius });
  },
  setBackground(widget, value) {
    widget.background = isTagged(value, "color") && value.hex !== "none" ? value.hex : null;
  },
  setForeground(widget, value) {
    widget.foreground = isTagged(value, "color") && value.hex !== "none" ? value.hex : null;
  },
  setFont(widget, value) {
    if (isTagged(value, "font")) Object.assign(widget, { fontSize: value.size, bold: (value.style & SWT.BOLD) !== 0 });
  },
  setLayout(widget, value) {
    if (isTagged(value, "layout")) widget.layout = value;
  },
  setLayoutData(widget, value) {
    if (isTagged(value, "gridData")) widget.gridData = value;
  },
  setVisible(widget, value) {
    if (typeof value === "boolean") widget.visible = value;
  },
  setEnabled(widget, value) {
    if (typeof value === "boolean") widget.enabled = value;
  },
  setSelection(widget, value) {
    widget.selected = value === true;
  },
  setParent(widget, value) {
    const parent = widgetOf(value);
    if (!parent || !takeOut(widget)) return;
    parent.children.push(widget);
    widget.parent = parent;
  },
  add(widget, value) {
    if (typeof value === "string") widget.text ||= value;
  },
  dispose: (widget) => void takeOut(widget),
  moveAbove: (widget, value) => moveBeside(widget, widgetOf(value), true),
  moveBelow: (widget, value) => moveBeside(widget, widgetOf(value), false),
  addListener(widget, event, { args: [, listener], host }) {
    if (event === SWT.Resize) host.addResizer(listener);
    else if (typeof event === "number" && TAP_EVENTS.has(event)) widget.links.push(...host.linkedPages(listener));
  },
  addSelectionListener: (widget, listener, { host }) => void widget.links.push(...host.linkedPages(listener)),
  addMouseListener: (widget, listener, { host }) => void widget.links.push(...host.linkedPages(listener)),
};

const itself = ({ self }: WidgetCall): Value => self;
const currentSize = ({ widget, host }: WidgetCall): Value => ({ t: "area", ...(widget.kind === "composite" ? host.screen : host.sizeOf(widget)) });

const GETTERS: Record<string, (call: WidgetCall) => Value> = {
  getText: ({ widget }) => widget.text,
  getFont: ({ widget }) => ({ t: "font", size: widget.fontSize, style: widget.bold ? SWT.BOLD : 0 }),
  getLayout: ({ widget }) => widget.layout,
  getLayoutData: ({ widget }) => (widget.gridData ??= gridData(false)),
  getSelection: ({ widget }) => widget.selected,
  getStyle: ({ widget }) => widget.style,
  getParent: ({ widget }) => (widget.parent ? { t: "widget", widget: widget.parent } : new Unknown("getParent")),
  getChildren: ({ widget }) => widget.children.map((child) => ({ t: "widget", widget: child })),
  getControl: itself,
  getCombo: itself,
  getTree: itself,
  getTable: itself,
  isDisposed: () => false,
  getSize: currentSize,
  getBounds: currentSize,
  getClientArea: currentSize,
  computeSize: ({ widget, host }) => ({ t: "area", ...host.sizeOf(widget) }),
};

export function widgetCall(widget: Widget, self: Value, name: string, args: Value[], host: WidgetHost): Value {
  const call = { widget, self, args, host };
  if (Object.hasOwn(GETTERS, name)) return GETTERS[name](call);
  if (!Object.hasOwn(SETTERS, name)) return new Unknown(name);
  SETTERS[name](widget, args[0], call);
  return undefined;
}
