// Changes to the picture of a layer.

import { embedImage, IMAGE_URL } from "../../core/design/image-embed.ts";
import type { DesignNode } from "../../core/design/model.ts";
import { findNode, findParent } from "../../core/design/tree.ts";
import type { Editor } from "../../core/editing/state.ts";
import { decodeSvgDataUrl } from "../../exchange/image/svg-data-url.ts";
import { parseSvgLayers } from "../../exchange/image/svg-import.ts";
import { m } from "../../paraglide/messages.js";

const MOST_BYTES = 4_000_000;
const LEAST_SHARE = 0.01;

export type Crop = NonNullable<DesignNode["imageCrop"]>;
/** All of the picture. */
export const WHOLE: Crop = { x: 0, y: 0, w: 1, h: 1 };

const between = (least: number, value: number, most: number): number => Math.max(least, Math.min(most, value));
const toThousandth = (value: number): number => Math.round(value * 1000) / 1000;

export function setFocus(node: DesignNode, wanted: { x: number; y: number }): void {
  const focus = { x: between(0, wanted.x, 1), y: between(0, wanted.y, 1) };
  if (focus.x === 0.5 && focus.y === 0.5) delete node.imageFocus;
  else node.imageFocus = focus;
}

/** Keeps the part that is shown inside of the picture. */
export function setCrop(node: DesignNode, wanted: Crop): void {
  const x = between(0, wanted.x, 1);
  const y = between(0, wanted.y, 1);
  const w = between(LEAST_SHARE, wanted.w, 1 - x);
  const h = between(LEAST_SHARE, wanted.h, 1 - y);
  if (x === 0 && y === 0 && w === 1 && h === 1) delete node.imageCrop;
  else node.imageCrop = { x: toThousandth(x), y: toThousandth(y), w: toThousandth(w), h: toThousandth(h) };
}

export const isSvg = (url: string): boolean => /^data:image\/svg\+xml/i.test(url);

/** Puts the shapes of an SVG in place of the layer; returns why that did not work. */
export function pictureToLayers(editor: Editor, node: DesignNode, url: string): string | null {
  const source = decodeSvgDataUrl(url);
  if (!source) return null;
  const { frame, fallback, reason } = parseSvgLayers(source, { name: node.name, x: node.x, y: node.y, width: node.w, height: node.h });
  if (fallback || !frame) return reason ?? m.inspector_to_layers_failed();
  editor.update((doc) => {
    const siblings = findParent(doc.root, node.id)?.children ?? doc.root;
    const index = siblings.findIndex((entry) => entry.id === node.id);
    if (index >= 0) siblings.splice(index, 1, frame);
    else siblings.push(frame);
  });
  editor.select([frame.id]);
  return null;
}

const readDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error(m.inspector_image_unreadable()));
    reader.readAsDataURL(file);
  });

/** Embeds a file as the picture of a layer; fails with what to tell the person. */
export async function readPicture(editor: Editor, id: string, file: File): Promise<void> {
  if (file.size > MOST_BYTES) throw new Error(m.inspector_image_too_large());
  const url = await readDataUrl(file);
  if (!IMAGE_URL.test(url)) throw new Error(m.inspector_image_unsupported());
  editor.update((doc) => {
    const target = findNode(doc.root, id);
    if (!target) return;
    target.image = embedImage(doc, file.name, url);
    if (!target.name || target.name === "Image") target.name = file.name.replace(/\.[^.]+$/, "");
  });
}
