// Puts picture files on the canvas.

import { embedImage } from "../core/image-embed.ts";
import { createNode } from "../core/model.ts";
import type { Editor } from "../core/state.ts";
import { dropPlace, moveInto } from "../core/structure.ts";
import { importSvgIntoDoc, parseSvgLayers } from "../exchange/svg-import.ts";
import { screenToWorld } from "./canvas.ts";
import type { Point } from "./pointer.ts";

export interface ImageImportResult {
  ok: boolean;
  message?: string;
  fallback?: boolean;
}

function readFileDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.readAsDataURL(file);
  });
}

async function readFileText(file: File): Promise<string> {
  if (typeof file.text === "function") return await file.text();
  const buffer = await file.arrayBuffer();
  return new TextDecoder().decode(buffer);
}

/** Adds a pasted, dropped or picked image or SVG file at a point of the canvas. */
export async function importImageFile(editor: Editor, viewport: HTMLElement, file: File, at?: Point): Promise<ImageImportResult> {
  if (editor.readOnly) return { ok: false, message: "This design is read-only" };
  if (file.size > 4_000_000) return { ok: false, message: "That image is larger than 4 MB" };
  const width = viewport.clientWidth || 800;
  const height = viewport.clientHeight || 600;
  const center = at ?? screenToWorld(editor.view, width / 2, height / 2);
  const isSvg = file.type === "image/svg+xml" || /\.svg$/i.test(file.name);
  try {
    if (isSvg) {
      const source = await readFileText(file);
      if (!/<svg[\s>]/i.test(source)) return { ok: false, message: "That file is not an SVG." };
      const base = file.name.replace(/\.[^.]+$/, "") || "SVG";
      const parsed = parseSvgLayers(source, { name: base });
      const x = Math.round(center.x - parsed.width / 2);
      const y = Math.round(center.y - parsed.height / 2);
      if (parsed.fallback || !parsed.frame) {
        let ids: string[] = [];
        editor.update((doc) => {
          ids = importSvgIntoDoc(doc, source, { name: base, x, y, width: parsed.width, height: parsed.height }).ids;
        });
        if (ids.length > 0) editor.select(ids);
        return { ok: true, fallback: true, message: "That SVG uses gradients, clip paths or other features Slate cannot edit yet - added it as an image" };
      }
      const frame = parsed.frame;
      frame.x = x;
      frame.y = y;
      editor.update((doc) => {
        doc.root.push(frame);
        const place = dropPlace(doc, editor.layout(), [frame.id], center.x, center.y);
        if (place.parentId !== null || place.index !== undefined) moveInto(doc, [frame.id], place);
      });
      editor.select([frame.id]);
      return { ok: true, message: `Imported ${base} as editable layers` };
    }
    if (!file.type.startsWith("image/") && !/\.(png|jpe?g|gif|webp)$/i.test(file.name)) {
      return { ok: false, message: "That file is not an image" };
    }
    const dataUrl = await readFileDataUrl(file);
    if (!/^data:image\/(?:png|jpeg|gif|webp|svg\+xml);base64,/.test(dataUrl)) return { ok: false, message: "That file is not a supported image" };
    let created = "";
    editor.update((doc) => {
      const name = embedImage(doc, file.name || "image.png", dataUrl);
      const node = createNode("image", {
        name: (file.name || "Image").replace(/\.[^.]+$/, "") || "Image",
        x: Math.round(center.x - 120),
        y: Math.round(center.y - 80),
        w: 240,
        h: 160,
        image: name,
      });
      doc.root.push(node);
      const place = dropPlace(doc, editor.layout(), [node.id], center.x, center.y);
      if (place.parentId !== null || place.index !== undefined) moveInto(doc, [node.id], place);
      created = node.id;
    });
    if (created) editor.select([created]);
    return { ok: true };
  } catch (cause) {
    return { ok: false, message: cause instanceof Error ? cause.message : "Could not read that file." };
  }
}

/** Imports several dropped files, each a little below and to the right of the last. */
export async function importImageFiles(editor: Editor, viewport: HTMLElement, files: File[], at?: Point): Promise<ImageImportResult> {
  let added = 0;
  let fallback = false;
  for (const file of files) {
    const point = at ? { x: at.x + added * 18, y: at.y + added * 18 } : at;
    const result = await importImageFile(editor, viewport, file, point);
    if (!result.ok) return { ok: false, message: result.message ?? "Could not add that image" };
    added += 1;
    fallback ||= result.fallback === true;
  }
  if (added === 0) return { ok: false, message: "Those files are not images" };
  return {
    ok: true,
    fallback,
    message: added > 1 ? `Added ${added} images` : fallback ? "That SVG uses features Slate cannot edit yet - added it as an image" : undefined,
  };
}
