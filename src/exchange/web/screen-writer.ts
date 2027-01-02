// Walks over the layers of a screen and has a library write each of them.

import { type DesignDoc, type DesignNode, type NodeLink, textOfNode } from "../../core/design/model.ts";
import { linkOf, type Outcome } from "../../core/flow/links.ts";
import { DEFAULT_STATE } from "../../core/flow/screens.ts";
import { computeLayout } from "../../core/geometry/layout.ts";
import { arrange, type Arranged, type Part, type Place } from "./arrange.ts";
import { type Colors, colorsOf, type DesignTheme } from "./design-theme.ts";
import { type Layer, readLayer } from "./layer.ts";
import type { Element } from "./markup.ts";
import { kebabCase, pascalCase, uniqueName } from "./names.ts";
import { isControl, type Widget } from "./widget.ts";

/** Where a layer leads, or the name of what the app has to do. */
export type Target = { href: string } | { handler: string };

export interface BoxView {
  /** Left out for a row or column that only the code needs. */
  layer?: Layer;
  isRoot: boolean;
  place: Place;
  arranged: Arranged;
  /** Color of the texts inside, when most of them share one. */
  ink?: string;
  /** Address the whole box leads to. `isLink` is false when controls inside of it would not work in a link. */
  link?: { href: string; isLink: boolean };
}

export interface TextView {
  node: DesignNode;
  place: Place;
  /** The color it would have anyway. */
  ink: string;
  href?: string;
  isMultiline: boolean;
}

export interface WidgetView {
  layer: Layer;
  place: Place;
  target?: Target;
}

export interface Library {
  box(view: BoxView, children: Element[]): Element;
  dialog(view: BoxView, parts: { title: string | null; body: Element[]; actions: Element[] }): Element;
  text(view: TextView): Element;
  icon(view: WidgetView): Element;
  image(view: WidgetView): Element;
  widget(widget: Widget, view: WidgetView): Element;
  /** Color of texts nobody gave a color. */
  ink: string;
}

const HANDLED: ReadonlySet<string> = new Set(["button", "icon-button", "snackbar"]);

/** "#cart", or "#login/error" for another state of a screen. */
export function hrefOf({ screen, state }: Outcome | NodeLink): string {
  const part = (text: string): string => kebabCase(text) || encodeURIComponent(text.trim()).replaceAll("'", "%27");
  return `#${part(screen)}${state?.trim() && state.trim() !== DEFAULT_STATE ? `/${part(state)}` : ""}`;
}

/** The address of a linked part of a text: a page or a screen, but nothing a browser would run. */
export function addressOf(link: string): string {
  const address = link.trim();
  if (/^(?:https?:\/\/|mailto:|tel:|[/#])/i.test(address)) return address;
  return hrefOf({ screen: address.replace(/^[a-z][\w+.-]*:/i, "") });
}

const leadsSomewhere = (node: DesignNode): boolean => linkOf(node) !== null || (node.runs?.some(({ link }) => link) ?? false);
const hasControls = ({ children }: Layer): boolean =>
  children.some((child) => (child.widget !== null && isControl(child.widget)) || leadsSomewhere(child.node) || hasControls(child));

/** The color most texts right inside a box have, so that it can be set once. */
function sharedInk(box: Layer, colors: Colors, around: string): string | undefined {
  const counts = new Map<string, number>();
  const count = (layer: Layer): void => {
    for (const child of layer.children) {
      if (child.widget) continue;
      if (child.node.type === "text" || child.node.type === "icon") counts.set(child.node.textColor, (counts.get(child.node.textColor) ?? 0) + 1);
      else if (child.node.fill === "none") count(child);
    }
  };
  count(box);
  const [most] = [...counts].sort((a, b) => b[1] - a[1]);
  return most && most[1] > 1 && colors.value(most[0]) !== colors.value(around) ? most[0] : undefined;
}

export interface WrittenScreen {
  root: Element;
  /** Names of what the app has to do, as in "onUpload". */
  handlers: string[];
}

/** Writes a screen, or any other layer with all that is in it. */
export function writeScreen(doc: DesignDoc, theme: DesignTheme, node: DesignNode, library: Library): WrittenScreen {
  const colors = colorsOf(doc, theme);
  const handlers = new Set<string>();
  const isScreen = node.type === "frame" && doc.root.includes(node);

  const targetOf = (layer: Layer, widget: Widget): Target | undefined => {
    const link = linkOf(layer.node);
    if (link) return { href: hrefOf(link) };
    if (!HANDLED.has(widget.kind) || (widget.kind === "snackbar" && !widget.action)) return undefined;
    const label = "label" in widget && widget.label ? widget.label : widget.kind === "snackbar" ? widget.action! : layer.node.name;
    return { handler: uniqueName(`on${pascalCase(label) || pascalCase(layer.node.name) || "Click"}`, handlers) };
  };

  const writeLayer = (layer: Layer, place: Place, ink: string): Element => {
    const { widget } = layer;
    if (widget) return library.widget(widget, { layer, place, target: targetOf(layer, widget) });
    const link = linkOf(layer.node);
    const href = link ? hrefOf(link) : undefined;
    if (layer.node.type === "text") {
      const isMultiline = place.maxWidth !== undefined || place.width !== undefined || place.grows === true || textOfNode(layer.node).includes("\n");
      return library.text({ node: layer.node, place, ink, href, isMultiline: isMultiline || layer.node.h > layer.node.fontSize * 2 });
    }
    if (layer.node.type === "icon") return library.icon({ layer, place, ...(href ? { target: { href } } : {}) });
    const isPicture = layer.node.type === "image" || (layer.node.image !== undefined && layer.children.length === 0);
    if (isPicture) return library.image({ layer, place, ...(href ? { target: { href } } : {}) });
    return writeBox(layer, place, ink, false);
  };

  const writePart = ({ layer, group, place }: Part, ink: string): Element =>
    layer
      ? writeLayer(layer, place, ink)
      : library.box(
          { isRoot: false, place, arranged: group },
          group.parts.map((part) => writePart(part, ink)),
        );

  const writeBox = (layer: Layer, place: Place, around: string, isRoot: boolean): Element => {
    const { minHeight, ...content } = arrange(layer);
    const arranged: Arranged = { ...content, ...(minHeight && !place.fillsHeight ? { minHeight } : {}) };
    const ink = isRoot ? undefined : sharedInk(layer, colors, around);
    const link = linkOf(layer.node);
    const view: BoxView = {
      layer,
      isRoot,
      place,
      arranged,
      ...(ink === undefined ? {} : { ink }),
      ...(link ? { link: { href: hrefOf(link), isLink: !hasControls(layer) } } : {}),
    };
    if (layer.component === "dialog" && arranged.flow.dir === "column") return writeDialog(view, ink ?? around);
    return library.box(
      view,
      arranged.parts.map((part) => writePart(part, ink ?? around)),
    );
  };

  const writeDialog = (view: BoxView, ink: string): Element => {
    const parts = [...view.arranged.parts];
    const isButton = ({ layer }: Part): boolean => layer?.widget?.kind === "button";
    const isActions = (part: Part): boolean => isButton(part) || (part.group !== undefined && part.group.parts.every(isButton));
    const first = parts[0]?.layer?.node;
    const title = first?.type === "text" && parts.length > 1 ? textOfNode(parts.shift()!.layer!.node) : null;
    const last = parts.at(-1);
    const actions = last && isActions(last) ? (parts.pop()!.group?.parts ?? [last]) : [];
    return library.dialog(view, {
      title,
      body: parts.map((part) => writePart(part, ink)),
      actions: actions.map((part) => writePart({ ...part, place: {} }, ink)),
    });
  };

  const layer = readLayer(node, computeLayout({ ...doc, root: [node] }), colors, isScreen);
  const isBox = ["frame", "rect", "ellipse"].includes(node.type) && !layer.widget;
  const root = isBox ? writeBox(layer, {}, library.ink, true) : writeLayer(layer, {}, library.ink);
  return { root, handlers: [...handlers] };
}
