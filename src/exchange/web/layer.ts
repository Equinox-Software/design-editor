// The visible layers of a design as code is written from them: with their resolved places, and what lies on a box inside of it.

import { type Component, componentOf } from "../../core/components/components.ts";
import type { DesignNode } from "../../core/design/model.ts";
import { type Bounds, bottom, contains, overlaps, right } from "../../core/geometry/box.ts";
import type { LayoutEntry } from "../../core/geometry/layout.ts";
import type { Colors } from "./design-theme.ts";
import { middle, type PlacedNode, textOf } from "./placed-node.ts";
import { readWidget } from "./read-widget.ts";
import type { Widget } from "./widget.ts";

/** Places are relative to the layer around. */
export interface Layer extends PlacedNode {
  component: Component | null;
  /** Set when a component of a library stands for the layer and all that is in it. */
  widget: Widget | null;
  children: Layer[];
}

type Layout = ReadonlyMap<string, LayoutEntry>;

const SAME_EDGE = 4;
const MAX_LABEL_GAP = 12;
const MAX_HELP_GAP = 6;
const MAX_CHOICE_GAP = 16;
const LABEL_SIZE = 16;
const HELP_SIZE = 12;

const isDrawn = ({ node }: PlacedNode): boolean => node.fill !== "none" || node.border !== null || node.image !== undefined;

/** Whether a layer on a box belongs into it. An ellipse only holds what is in its middle; what is see-through would make others see-through too. */
function canHold(box: PlacedNode, layer: PlacedNode): boolean {
  if (box.node.stack || !isDrawn(box) || box.node.opacity < 1) return false;
  if (box.node.type !== "ellipse") return box.node.type === "frame" || box.node.type === "rect";
  const isNear = (a: number, b: number): boolean => Math.abs(a - b) <= SAME_EDGE;
  return isNear(box.x + box.w / 2, layer.x + layer.w / 2) && isNear(middle(box), middle(layer));
}

/** Puts a layer into the topmost box it lies on completely; false when it lies on none. */
function putOnBox(layer: PlacedNode, others: PlacedNode[]): boolean {
  const box = others.findLast((other) => overlaps(other, layer));
  if (!box || !canHold(box, layer) || !contains(box, layer) || (box.w <= layer.w && box.h <= layer.h)) return false;
  const inside = { ...layer, x: layer.x - box.x, y: layer.y - box.y };
  if (!putOnBox(inside, box.children)) box.children.push(inside);
  return true;
}

function withContents(layers: PlacedNode[]): PlacedNode[] {
  const placed: PlacedNode[] = [];
  for (const layer of layers) if (!putOnBox(layer, placed)) placed.push(layer);
  return placed;
}

const isPlainText = ({ node }: Layer, size: number): boolean =>
  node.type === "text" && !node.link && node.fontSize <= size && !node.runs?.some(({ link }) => link);

function labelAbove(field: Layer, layers: Layer[]): Layer | undefined {
  return layers.find((text) => {
    const gap = field.y - bottom(text);
    return isPlainText(text, LABEL_SIZE) && Math.abs(text.x - field.x) <= SAME_EDGE && gap >= -SAME_EDGE && gap <= MAX_LABEL_GAP;
  });
}

function helpBelow(field: Layer, layers: Layer[]): Layer | undefined {
  return layers.find((text) => {
    const gap = text.y - bottom(field);
    return isPlainText(text, HELP_SIZE) && Math.abs(text.x - field.x) <= SAME_EDGE && gap >= 0 && gap <= MAX_HELP_GAP;
  });
}

function labelBeside(choice: Layer, layers: Layer[]): Layer | undefined {
  return layers.find((text) => {
    const gap = text.x - right(choice);
    const isLevel = Math.abs(middle(text) - middle(choice)) <= SAME_EDGE + 2;
    return isPlainText(text, LABEL_SIZE) && isLevel && gap >= 0 && gap <= MAX_CHOICE_GAP;
  });
}

function around(a: Bounds, b: Bounds): Bounds {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(right(a), right(b)) - x, h: Math.max(bottom(a), bottom(b)) - y };
}

/** Texts above, below and beside a control become its label and its help, as the libraries have them. */
function withLabels(layers: Layer[]): Layer[] {
  let rest = layers;
  const join = (find: (control: Layer, texts: Layer[]) => Layer | undefined, add: (widget: Widget, text: string) => Widget | null): void => {
    for (const control of rest.filter(({ widget }) => widget !== null)) {
      const text = find(control, rest);
      const widget = text && control.widget && add(control.widget, textOf(text));
      if (!widget) continue;
      rest = rest.filter((layer) => layer !== text).map((layer) => (layer === control ? { ...control, ...around(control, text), widget } : layer));
    }
  };
  join(labelAbove, (widget, label) => (widget.kind === "field" && !widget.label ? { ...widget, label } : null));
  join(helpBelow, (widget, help) => (widget.kind === "field" ? { ...widget, help } : null));
  join(labelBeside, (widget, label) => (widget.kind === "choice" && !widget.label ? { ...widget, label } : null));
  return rest;
}

/** A frame that draws nothing and leads nowhere gives way to the only layer in it. */
function withoutWrapper(layer: Layer): Layer {
  const [only] = layer.children;
  if (layer.children.length !== 1 || layer.widget || layer.node.type !== "frame" || isDrawn(layer)) return layer;
  const { stack, link, opacity, shadow, hideOn, sizing } = layer.node;
  if (stack || link || opacity < 1 || shadow || hideOn?.length || sizing || !only.widget) return layer;
  return { ...only, x: layer.x + only.x, y: layer.y + only.y };
}

function placedNode(node: DesignNode, layout: Layout): PlacedNode {
  const own = layout.get(node.id)!;
  const inside = node.children
    .filter((child) => child.visible && layout.has(child.id))
    .map((child) => {
      const placed = placedNode(child, layout);
      return { ...placed, x: placed.x - own.x, y: placed.y - own.y };
    });
  return { node, x: own.x, y: own.y, w: own.w, h: own.h, children: node.stack ? inside : withContents(inside) };
}

/** Round frames called "Avatar" are as good as the ellipses that `componentOf` knows. */
const isAvatar = ({ node, w, h }: PlacedNode): boolean =>
  !node.component && node.type === "frame" && /\bavatar\b/i.test(node.name) && w === h && node.radius >= w / 2;

/** The layer as `componentOf` sees it once others lie in it. */
const asNode = ({ node, w, h, children }: PlacedNode): DesignNode => ({ ...node, w, h, children: children.map((child) => child.node) });

function understood(placed: PlacedNode, colors: Colors, isScreen: boolean): Layer {
  const component = isAvatar(placed) ? "avatar" : componentOf(asNode(placed), isScreen);
  const children = placed.children.map((child) => understood(child, colors, false));
  const widget = component && component !== "screen" ? readWidget(component, placed, children, colors) : null;
  return { ...placed, component, widget, children: withLabels(children.map(withoutWrapper)) };
}

/** `isScreen` keeps a root frame from being taken for a component. */
export const readLayer = (node: DesignNode, layout: Layout, colors: Colors, isScreen: boolean): Layer => understood(placedNode(node, layout), colors, isScreen);
