// Writes the place and the look of a layer to its elements, as far as they changed.

import type { Dressed } from "../../core/components/looks.ts";
import type { DesignDoc, DesignNode } from "../../core/design/model.ts";
import { imageOf } from "../../core/design/image-embed.ts";
import type { LayerView } from "./layer-view.ts";
import { applyBoxPaint, applyInk, type ColorResolver, hasInk, isPaintOf, paintOf } from "./paint.ts";

/** The place of a layer within the one around it. */
export interface Place {
  x: number;
  y: number;
  w: number;
  h: number;
}

function resolveImage(view: LayerView, node: DesignNode, doc: DesignDoc): string | null {
  const raw = node.image === undefined ? undefined : (doc.images?.[node.image] ?? doc.library?.images?.[node.image]);
  if (view.imageName !== node.image || view.imageRaw !== raw) {
    view.imageName = node.image;
    view.imageRaw = raw;
    view.imageUrl = node.image === undefined ? null : imageOf(doc, node);
  }
  return view.imageUrl;
}

/** Returns whether the size changed. Asks for `style` only to write, as even reading it costs time for every layer. */
function applyPlace(view: LayerView, { x, y, w, h }: Place): boolean {
  if (view.left !== x) {
    view.left = x;
    view.wrapper.style.left = `${x}px`;
  }
  if (view.top !== y) {
    view.top = y;
    view.wrapper.style.top = `${y}px`;
  }
  const isResized = view.width !== w || view.height !== h;
  if (view.width !== w) {
    view.width = w;
    view.wrapper.style.width = `${w}px`;
  }
  if (view.height !== h) {
    view.height = h;
    view.wrapper.style.height = `${h}px`;
  }
  return isResized;
}

/** The content of a frame has its look too, so that it cuts its layers off at the corners. */
function placeFrameContent({ content }: LayerView, { w, h }: Place, clip: boolean): void {
  const { style } = content;
  style.left = "0px";
  style.top = "0px";
  style.width = `${w}px`;
  style.height = `${h}px`;
  style.overflow = clip ? "hidden" : "visible";
  content.classList.toggle("is-clipped", clip);
}

function applyMotion(view: LayerView, { motion, inherited }: Dressed): void {
  const color = motion ? (inherited.color ?? "") : "";
  if (view.motion === motion && view.motionColor === color) return;
  view.motion = motion;
  view.motionColor = color;
  if (motion) view.wrapper.dataset.motion = motion;
  else delete view.wrapper.dataset.motion;
  view.wrapper.style.color = color;
}

export function applyBox(view: LayerView, dressed: Dressed, doc: DesignDoc, place: Place, resolve: ColorResolver): void {
  const { node, shadow } = dressed;
  const image = resolveImage(view, node, doc);
  const isHidden = !node.visible;
  if (view.hidden !== isHidden) {
    view.hidden = isHidden;
    view.wrapper.style.display = isHidden ? "none" : "";
  }
  if (isHidden) return;

  const isResized = applyPlace(view, place);
  const before = view.paint;
  const isRepainted = before === null || !isPaintOf(before, dressed, image, resolve);
  const paint = isRepainted ? paintOf(dressed, image, resolve) : before;
  const losesImage = image === null && before !== null && before.image !== null;
  if (isRepainted) {
    const { style } = view.wrapper;
    view.paint = paint;
    applyBoxPaint(style, node, resolve, image, losesImage, shadow);
    if (hasInk(node)) applyInk(style, paint);
  }
  if (node.type === "frame" && (isRepainted || isResized)) {
    placeFrameContent(view, place, paint.clip);
    applyBoxPaint(view.content.style, node, resolve, image, losesImage);
  }
  applyMotion(view, dressed);
}
