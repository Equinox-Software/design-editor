// Embeds uploaded, pasted or dropped pictures into a document under unique names.

import type { DesignDoc, DesignNode } from "./model.ts";

function baseName(fileName: string, fallback = "image"): string {
  const withoutFolder = fileName.replaceAll("\\", "/").split("/").pop() ?? fallback;
  return withoutFolder.replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "") || fallback;
}

/** Name of the embedded picture; identical bytes reuse the existing entry. */
export function embedImage(doc: DesignDoc, fileName: string, dataUrl: string): string {
  if (!IMAGE_URL.test(dataUrl)) throw new Error("That file is not a PNG, JPEG, GIF, WebP or SVG image.");
  const images = (doc.images ??= {});
  for (const [name, url] of Object.entries(images)) if (url === dataUrl) return name;
  const base = baseName(fileName);
  let name = base;
  for (let index = 2; images[name] !== undefined; index += 1) name = `${index}-${base}`;
  images[name] = dataUrl;
  return name;
}

/** Reuse the same check as the image inspector. */
export function isImageDataUrl(value: string): boolean {
  return IMAGE_URL.test(value);
}

/** Pictures are embedded; a design never loads anything from elsewhere. */
export const IMAGE_URL = /^data:image\/(?:png|jpeg|gif|webp|svg\+xml);base64,[A-Za-z0-9+/]+=*$/;

const imageValidity = new Map<string, boolean>();
function validImageUrl(url: string): boolean {
  let valid = imageValidity.get(url);
  if (valid === undefined) {
    valid = IMAGE_URL.test(url);
    if (imageValidity.size >= 64) imageValidity.delete(imageValidity.keys().next().value!);
    imageValidity.set(url, valid);
  }
  return valid;
}

/** The data URL of the picture a layer shows, if the document or a library has it. */
export function imageOf(doc: DesignDoc, node: DesignNode): string | null {
  if (node.image === undefined) return null;
  const url = doc.images?.[node.image] ?? doc.library?.images?.[node.image];
  return url !== undefined && validImageUrl(url) ? url : null;
}
