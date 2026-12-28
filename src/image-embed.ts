// Embeds uploaded, pasted or dropped pictures into a document under unique names.

import { IMAGE_URL, type DesignDoc } from "./model.ts";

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
