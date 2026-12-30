// Every widget becomes the layers a phone would show for it.

import { createNode, type DesignNode } from "../../../src/core/design/model.ts";
import { humanize } from "../../../src/core/jsonforms/schema.ts";
import { SWT } from "../swt.ts";
import type { Widget } from "../widgets.ts";
import { type Box, BUTTON_INSET, TOGGLE, type WidgetLayout } from "./measure.ts";
import { type AppLook, COLORS, icon, picture, round, text } from "./shapes.ts";
import { fontOf, has, isMultiline, isToggle, lineOf, textHeight, textOf } from "./widget-text.ts";

const FIELD_PAD = 16;

interface Drawing {
  look: AppLook;
  layout: WidgetLayout;
}

function nameOf(widget: Widget): string {
  if (widget.name) return humanize(widget.name);
  const own = textOf(widget).split("\n")[0].trim();
  return own || humanize(widget.type.replace(/^App(?=[A-Z])/, ""));
}

function alignOf(widget: Widget): DesignNode["align"] {
  if (has(widget, SWT.CENTER)) return "center";
  return has(widget, SWT.RIGHT) ? "right" : "left";
}

/** The layers of a widget; null for one that shows nothing. */
export function drawWidget(widget: Widget, box: Box, drawing: Drawing): DesignNode | null {
  if (box.w < 0.5 || box.h < 0.5) return null;
  const at = { x: round(box.x), y: round(box.y), w: Math.max(1, round(box.w)), h: Math.max(1, round(box.h)) };
  const node = drawKind(widget, at, drawing);
  if (!node) return null;
  if (!widget.visible) node.visible = false;
  if (!widget.enabled) node.opacity = 0.5;
  return Object.assign(node, linkOf(widget, drawing));
}

function drawKind(widget: Widget, at: Box, drawing: Drawing): DesignNode | null {
  const name = nameOf(widget);
  const fill = widget.background ?? "none";
  const color = widget.foreground ?? COLORS.ink;
  const value = textOf(widget);

  switch (widget.kind) {
    case "label": {
      if (has(widget, SWT.SEPARATOR) && !value) return createNode("rect", { name: "Separator", ...at, fill: COLORS.line, radius: 0, component: "divider" });
      if (!value)
        return widget.picture ? picture(name, at, widget.picture, drawing.look) : fill === "none" ? null : createNode("rect", { name, ...at, fill, radius: 0 });
      const h = Math.min(at.h, textHeight(widget, at.w));
      const label = text(value, { ...at, y: at.y + (at.h - h) / 2, h }, { name: value, textColor: color, align: alignOf(widget), ...fontOf(widget) });
      if (fill === "none") return label;
      return createNode("frame", { name, ...at, fill, radius: 0, children: [{ ...label, x: 0, y: label.y - at.y }] });
    }
    case "button":
      return isToggle(widget) ? drawToggle(widget, name, at) : drawButton(widget, name, at, drawing);
    case "text":
    case "combo":
    case "date":
      return drawField(widget, name, at);
    case "image":
      return picture(name, at, widget.picture, drawing.look);
    case "progress":
      return createNode("rect", { name, ...at, h: Math.min(at.h, 6), fill: drawing.look.button, radius: 3, component: "progress" });
    case "list":
      return drawList(name, at);
    default:
      return drawComposite(widget, name, at, drawing);
  }
}

function drawToggle(widget: Widget, name: string, at: Box): DesignNode {
  const isRadio = has(widget, SWT.RADIO);
  const h = textHeight(widget, at.w - TOGGLE);
  const mark = {
    x: 0,
    y: round((at.h - 20) / 2),
    w: 20,
    h: 20,
    fill: widget.selected ? COLORS.accent : "#FFFFFF",
    border: { color: widget.selected ? COLORS.accent : COLORS.outline, width: 2 },
  };
  return createNode("frame", {
    name,
    ...at,
    fill: widget.background ?? "none",
    radius: 0,
    component: isRadio ? "radio" : "checkbox",
    children: [
      createNode(isRadio ? "ellipse" : "rect", { name: isRadio ? "Radio" : "Box", radius: isRadio ? 0 : 3, ...mark }),
      text(textOf(widget), { x: TOGGLE, y: (at.h - h) / 2, w: at.w - TOGGLE, h }, { textColor: widget.foreground ?? COLORS.ink, ...fontOf(widget) }),
    ],
  });
}

/** Android keeps some of a button's height as distance to its neighbours. */
function drawButton(widget: Widget, name: string, at: Box, drawing: Drawing): DesignNode {
  const value = textOf(widget);
  const face = { x: at.x, y: at.y + BUTTON_INSET, w: at.w, h: Math.max(12, at.h - 2 * BUTTON_INSET) };
  const h = Math.min(face.h, textHeight(widget, face.w - 24));
  const label = value
    ? text(value, { x: 12, y: (face.h - h) / 2, w: face.w - 24, h }, { textColor: widget.foreground ?? "#FFFFFF", align: "center", ...fontOf(widget) })
    : picture("Icon", { x: round((face.w - 24) / 2), y: round((face.h - 24) / 2), w: 24, h: 24 }, widget.picture, drawing.look);
  return createNode("frame", {
    name: value || name,
    ...face,
    fill: widget.background ?? drawing.look.button,
    radius: 4,
    component: "button",
    children: [label],
  });
}

function drawField(widget: Widget, name: string, at: Box): DesignNode {
  const value = textOf(widget);
  const shown = value || widget.message;
  const h = lineOf(widget);
  const y = isMultiline(widget) ? 12 : (at.h - h) / 2;
  const pad = Math.min(FIELD_PAD, round(at.w / 6));
  const glyph = widget.kind === "text" ? null : widget.kind === "combo" ? "ArrowDropDown" : "CalendarToday";
  const children: DesignNode[] = [];
  if (shown) {
    const w = Math.max(10, at.w - pad - (glyph ? 36 : pad));
    children.push(
      text(shown, { x: pad, y, w, h }, { textColor: value ? (widget.foreground ?? COLORS.ink) : COLORS.muted, align: alignOf(widget), ...fontOf(widget) }),
    );
  }
  if (glyph) {
    const size = glyph === "ArrowDropDown" ? 24 : 20;
    children.push(icon(glyph, { x: at.w - size - 8, y: (at.h - size) / 2, w: size, h: size }, COLORS.muted));
  }
  return createNode("frame", {
    name: widget.message || name,
    ...at,
    fill: widget.background ?? "#FFFFFF",
    radius: 4,
    border: { color: COLORS.outline, width: 1 },
    component: "input",
    children,
  });
}

/** The rows of a viewer come from its label provider at run time. */
function drawList(name: string, at: Box): DesignNode {
  const row = 56;
  const count = Math.max(1, Math.min(4, Math.floor(at.h / row)));
  const children = Array.from({ length: count }, (_, index) =>
    createNode("frame", {
      name: "Row",
      x: 0,
      y: index * row,
      w: at.w,
      h: row,
      fill: "none",
      radius: 0,
      children: [
        createNode("rect", { name: "Title", x: 12, y: 14, w: round(at.w * 0.5), h: 10, fill: COLORS.image, radius: 3 }),
        createNode("rect", { name: "Detail", x: 12, y: 32, w: round(at.w * 0.32), h: 8, fill: "#ECEFF2", radius: 3 }),
        createNode("rect", { name: "Separator", x: 0, y: row - 1, w: at.w, h: 1, fill: COLORS.line, radius: 0, component: "divider" }),
      ],
    }),
  );
  return createNode("frame", { name, ...at, fill: "#FFFFFF", radius: 0, children });
}

function drawComposite(widget: Widget, name: string, at: Box, drawing: Drawing): DesignNode | null {
  const fill = widget.background ?? "none";
  const { radius } = widget;
  const { boxes } = drawing.layout.arrange(widget, at.w, at.h);
  const children = [...boxes].flatMap(([child, box]) => drawWidget(child, box, drawing) ?? []);
  if (children.length === 0) return fill === "none" ? null : createNode("rect", { name, ...at, fill, radius });
  // A wrapper that draws nothing and holds one layer only adds a level to the tree.
  if (children.length === 1 && widget.visible && widget.enabled) {
    const [only] = children;
    const coversAll = only.x <= 0 && only.y <= 0 && only.x + only.w >= at.w && only.y + only.h >= at.h && only.opacity === 1 && only.visible;
    const outline = fill !== "none" && isInset(only, at) ? { border: { color: fill, width: only.x }, x: at.x, y: at.y, w: at.w, h: at.h, radius } : null;
    if (outline && only.type === "frame") {
      const inset = only.x;
      return {
        ...only,
        ...outline,
        name,
        ...(widget.links.length > 0 ? linkOf(widget, drawing) : {}),
        children: only.children.map((child) => ({ ...child, x: child.x + inset, y: child.y + inset })),
      };
    }
    if ((fill === "none" || (coversAll && only.fill !== "none" && only.radius === 0 && radius === 0)) && widget.links.length === 0)
      return { ...only, x: only.x + at.x, y: only.y + at.y };
  }
  return createNode("frame", { name, ...at, fill, radius, children });
}

const linkOf = (widget: Widget, drawing: Drawing): Partial<DesignNode> => {
  const screen = widget.links.map((link) => drawing.look.pages.get(link)).find((entry) => entry !== undefined);
  return screen ? { link: { screen } } : {};
};

/** Filled boxes that leave a thin even edge of their parent are how the code draws outlines. */
const isInset = (inner: DesignNode, outer: Box): boolean =>
  inner.x > 0 &&
  inner.x <= 3 &&
  inner.y === inner.x &&
  inner.w === outer.w - 2 * inner.x &&
  inner.h === outer.h - 2 * inner.y &&
  inner.fill !== "none" &&
  inner.border === null;
