// What the methods of a widget do to it.

import { shown } from "./calls.ts";
import {
  gridData,
  isTagged,
  type Picture,
  pictureNamed,
  type ScreenSize,
  SWT,
  TAP_EVENTS,
  Unknown,
  UNKNOWN_PICTURE,
  type Value,
  type Widget,
  widgetOf,
} from "./widgets.ts";

/** What a widget needs to know about the page it is on. */
export interface WidgetHost {
  screen: ScreenSize;
  /** The size a widget asks for when nothing limits it. */
  sizeOf(widget: Widget): ScreenSize;
  withSize(picture: Picture): Picture;
  /** Remembers code to run once the page has its size. */
  addResizer(listener: Value): void;
  linkedPages(listener: Value): string[];
}

export function widgetCall(widget: Widget, self: Value, name: string, args: Value[], page: WidgetHost): Value {
  const [value] = args;
  switch (name) {
    case "setText":
      widget.text = shown(value);
      widget.dynamic = value instanceof Unknown;
      return undefined;
    case "getText":
      return widget.text;
    case "setMessage":
      widget.message = shown(value);
      return undefined;
    case "setImage":
      widget.picture = isTagged(value, "picture")
        ? value
        : value === null
          ? null
          : value instanceof Unknown
            ? page.withSize(pictureNamed(value.label))
            : UNKNOWN_PICTURE;
      return undefined;
    case "setBackgroundImage":
      if (isTagged(value, "picture") && value.paint) Object.assign(widget, { background: value.paint.color, radius: value.paint.radius });
      return undefined;
    case "setBackground":
      widget.background = isTagged(value, "color") ? (value.hex === "none" ? null : value.hex) : null;
      return undefined;
    case "setForeground":
      widget.foreground = isTagged(value, "color") && value.hex !== "none" ? value.hex : null;
      return undefined;
    case "setFont":
      if (isTagged(value, "font")) {
        widget.fontSize = value.size;
        widget.bold = (value.style & SWT.BOLD) !== 0;
      }
      return undefined;
    case "getFont":
      return { t: "font", size: widget.fontSize, style: widget.bold ? SWT.BOLD : 0 };
    case "setLayout":
      widget.layout = isTagged(value, "layout") ? value : widget.layout;
      return undefined;
    case "getLayout":
      return widget.layout;
    case "setLayoutData":
      widget.gridData = isTagged(value, "gridData") ? value : widget.gridData;
      return undefined;
    case "getLayoutData":
      return (widget.gridData ??= gridData(false));
    case "setVisible":
      if (typeof value === "boolean") widget.visible = value;
      return undefined;
    case "setEnabled":
      if (typeof value === "boolean") widget.enabled = value;
      return undefined;
    case "setSelection":
      widget.selected = value === true;
      return undefined;
    case "getSelection":
      return widget.selected;
    case "getStyle":
      return widget.style;
    case "getParent":
      return widget.parent ? { t: "widget", widget: widget.parent } : new Unknown(name);
    case "getChildren":
      return widget.children.map((child) => ({ t: "widget", widget: child }));
    case "getControl":
    case "getCombo":
    case "getTree":
    case "getTable":
      return self;
    case "isDisposed":
      return false;
    case "getSize":
    case "getBounds":
    case "getClientArea":
      return { t: "area", ...(widget.kind === "composite" ? page.screen : page.sizeOf(widget)) };
    case "computeSize":
      return { t: "area", ...page.sizeOf(widget) };
    case "dispose": {
      const siblings = widget.parent?.children;
      if (siblings?.includes(widget)) siblings.splice(siblings.indexOf(widget), 1);
      return undefined;
    }
    case "moveAbove":
    case "moveBelow": {
      const siblings = widget.parent?.children;
      if (!siblings?.includes(widget)) return undefined;
      siblings.splice(siblings.indexOf(widget), 1);
      const other = widgetOf(value);
      const index = other ? siblings.indexOf(other) : -1;
      const isAbove = name === "moveAbove";
      siblings.splice(index < 0 ? (isAbove ? 0 : siblings.length) : index + (isAbove ? 0 : 1), 0, widget);
      return undefined;
    }
    case "setParent": {
      const next = widgetOf(value);
      const siblings = widget.parent?.children;
      if (!next || !siblings?.includes(widget)) return undefined;
      siblings.splice(siblings.indexOf(widget), 1);
      next.children.push(widget);
      widget.parent = next;
      return undefined;
    }
    case "add":
      if (typeof value === "string") widget.text ||= value;
      return undefined;
    case "addListener":
      if (value === SWT.Resize) page.addResizer(args[1]);
      else if (typeof value === "number" && TAP_EVENTS.has(value)) widget.links.push(...page.linkedPages(args[1]));
      return undefined;
    case "addSelectionListener":
    case "addMouseListener":
      widget.links.push(...page.linkedPages(value));
      return undefined;
    default:
      return new Unknown(name);
  }
}
