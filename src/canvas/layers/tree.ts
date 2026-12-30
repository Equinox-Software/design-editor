// The layers of a design as elements. They are reconciled, not rebuilt: every
// layer keeps its element across renders, and only the properties that changed
// are written. That makes a render cheap enough to run on every pointer move.

import { dressNode, type Inherited, type Look } from "../../core/components/looks.ts";
import type { DesignDoc, DesignNode } from "../../core/design/model.ts";
import type { LayoutEntry } from "../../core/geometry/layout.ts";
import { icons } from "../../core/icons/icons.ts";
import { el } from "../../ui/dom.ts";
import type { RenderOptions } from "../render-options.ts";
import { updateControl, updateLink, updateScreen, updateTracks } from "./badges.ts";
import { applyBox } from "./box.ts";
import { isSameOrder, reconcileChildren } from "./children.ts";
import { updateIcon, updateImagePlaceholder, updateText, updateTitle } from "./contents.ts";
import { createLayerView, type LayerView } from "./layer-view.ts";
import { type ColorResolver, createColorResolver } from "./paint.ts";

/** What the tree was last drawn for. */
interface Drawn {
  doc: DesignDoc;
  revision: number;
  icons: number;
  look: Look | undefined;
  editingId: string | null;
  editingTitleId: string | null;
}

/** What all layers of one render share. */
interface Pass {
  doc: DesignDoc;
  layout: Map<string, LayoutEntry>;
  options: RenderOptions;
  resolve: ColorResolver;
}

/** What a layer takes from the one around it. */
interface Surroundings {
  x: number;
  y: number;
  dataSchema: unknown;
  style?: Inherited;
}

const isSameDesign = (a: Drawn, b: Drawn): boolean =>
  a.doc === b.doc && a.icons === b.icons && a.look === b.look && a.editingId === b.editingId && a.editingTitleId === b.editingTitleId;

export class LayerTree {
  private readonly inner = el("div", "world-inner absolute top-0 left-0");
  private readonly views = new Map<string, LayerView>();
  private generation = 0;
  private drawn: Drawn | null = null;

  constructor(world: HTMLElement) {
    world.replaceChildren(this.inner);
  }

  /** Brings the elements up to date, skipping whatever cannot have changed. */
  render(doc: DesignDoc, layout: Map<string, LayoutEntry>, options: RenderOptions): void {
    const { revision, look, editingId, editingTitleId = null } = options;
    const next = revision === undefined ? null : { doc, revision, icons: icons.revision, look, editingId, editingTitleId };
    const before = next && this.drawn && isSameDesign(this.drawn, next) ? this.drawn : null;
    if (before && before.revision === revision) return;
    /** The only root layers that differ; null when any may. */
    const changedRoots = before && before.revision + 1 === revision ? options.changedRoots : null;

    this.generation += 1;
    const pass: Pass = { doc, layout, options, resolve: createColorResolver(doc) };
    const page: Surroundings = { x: 0, y: 0, dataSchema: doc.jsonforms?.dataSchema };
    const roots = doc.root.map((node) => {
      const untouched = changedRoots && !changedRoots.has(node.id) ? this.views.get(node.id) : undefined;
      if (!untouched) return this.renderLayer(node, pass, page);
      this.keep(node);
      return untouched.wrapper;
    });
    reconcileChildren(this.inner, roots);
    this.sweep();
    this.drawn = next;

    for (const node of doc.root) {
      const view = node.type === "frame" ? this.views.get(node.id) : undefined;
      if (view) updateScreen(view, node);
    }
  }

  private viewOf(node: DesignNode): LayerView {
    let view = this.views.get(node.id);
    if (!view) {
      view = createLayerView(node);
      this.views.set(node.id, view);
    }
    view.seen = this.generation;
    return view;
  }

  private renderLayer(node: DesignNode, pass: Pass, around: Surroundings): HTMLElement {
    const view = this.viewOf(node);
    const entry = pass.layout.get(node.id);
    if (!entry) return view.wrapper;

    // The text being edited keeps its DOM (focus, selection, caret) untouched.
    if (pass.options.editingId === node.id) {
      this.keep(node);
      return view.wrapper;
    }

    const { doc, options, resolve } = pass;
    const dataSchema = node.formSchema ?? around.dataSchema;
    const dressed = dressNode(doc, node, entry.parentId === null, options.look ?? "design", around.style);
    applyBox(view, dressed, doc, { x: entry.x - around.x, y: entry.y - around.y, w: entry.w, h: entry.h }, resolve);
    if (node.type === "text") updateText(view, dressed.node, resolve);
    else if (node.type === "frame" && options.editingTitleId !== node.id) updateTitle(view, node);
    else if (node.type === "image") updateImagePlaceholder(view);
    else if (node.type === "icon") updateIcon(view, node);
    if (node.jsonforms || view.controlKey) updateControl(view, node, dataSchema);
    if (node.link || view.linkValue) updateLink(view, node);
    if (node.tracks || view.tracksValue) updateTracks(view, node);

    this.renderChildren(view, node, pass, { x: entry.x, y: entry.y, dataSchema, style: dressed.inherited });
    return view.wrapper;
  }

  private renderChildren(view: LayerView, node: DesignNode, pass: Pass, around: Surroundings): void {
    if (node.children.length === 0 && view.childElements.length === 0) return;
    const children = new Array<HTMLElement>(node.children.length);
    for (let index = 0; index < children.length; index += 1) children[index] = this.renderLayer(node.children[index], pass, around);
    if (isSameOrder(view.childElements, children)) return;
    view.childElements = children;
    reconcileChildren(view.content, children);
  }

  /** Leaves a layer and everything in it as it is. */
  private keep(node: DesignNode): void {
    const view = this.views.get(node.id);
    if (view) view.seen = this.generation;
    for (const child of node.children) this.keep(child);
  }

  /** Removes the layers this render did not come across. */
  private sweep(): void {
    for (const [id, view] of this.views) {
      if (view.seen === this.generation) continue;
      view.wrapper.remove();
      this.views.delete(id);
    }
  }
}
