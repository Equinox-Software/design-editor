// Puts picture files on the canvas.

import { embedImage } from "../../core/design/image-embed.ts";
import { createNode, type DesignDoc, type DesignNode } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { dropPlace, moveInto } from "../../core/editing/structure.ts";
import { importSvgIntoDoc, parseSvgLayers } from "../../exchange/image/svg-import.ts";
import { m } from "../../paraglide/messages.js";
import { type Point, screenToWorld } from "../coordinates.ts";

export interface ImageImportResult {
  ok: boolean;
  message?: string;
  fallback?: boolean;
}

const MOST_BYTES = 4_000_000;
const PICTURE = { w: 240, h: 160 };
/** How far each of several pictures lies below and beside the last. */
const OFFSET = 18;

const nameWithoutEnding = (file: File): string => file.name.replace(/\.[^.]+$/, "");
const failed = (message: string): ImageImportResult => ({ ok: false, message });

function readFileDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error(m.canvas_file_unreadable()));
    reader.readAsDataURL(file);
  });
}

async function readFileText(file: File): Promise<string> {
  if (typeof file.text === "function") return await file.text();
  return new TextDecoder().decode(await file.arrayBuffer());
}

/** Adds a layer to the frame under a point, or to the canvas. */
function dropLayer(editor: Editor, doc: DesignDoc, node: DesignNode, at: Point): void {
  doc.root.push(node);
  const place = dropPlace(doc, editor.layout(), [node.id], at.x, at.y);
  if (place.parentId !== null || place.index !== undefined) moveInto(doc, [node.id], place);
}

/** Adds an SVG as layers, or as one picture when it holds something layers cannot show. */
async function importSvg(editor: Editor, file: File, center: Point): Promise<ImageImportResult> {
  const source = await readFileText(file);
  if (!/<svg[\s>]/i.test(source)) return failed(m.canvas_not_svg());
  const name = nameWithoutEnding(file) || "SVG";
  const { frame, fallback, width, height } = parseSvgLayers(source, { name });
  const corner = { x: Math.round(center.x - width / 2), y: Math.round(center.y - height / 2) };
  if (fallback || !frame) {
    let ids: string[] = [];
    editor.update((doc) => {
      ids = importSvgIntoDoc(doc, source, { name, ...corner, width, height }).ids;
    });
    if (ids.length > 0) editor.select(ids);
    return { ok: true, fallback: true, message: m.canvas_svg_as_image() };
  }
  Object.assign(frame, corner);
  editor.update((doc) => dropLayer(editor, doc, frame, center));
  editor.select([frame.id]);
  return { ok: true, message: m.canvas_svg_imported({ name }) };
}

async function importPicture(editor: Editor, file: File, center: Point): Promise<ImageImportResult> {
  if (!file.type.startsWith("image/") && !/\.(png|jpe?g|gif|webp)$/i.test(file.name)) return failed(m.canvas_not_image());
  const dataUrl = await readFileDataUrl(file);
  if (!/^data:image\/(?:png|jpeg|gif|webp|svg\+xml);base64,/.test(dataUrl)) return failed(m.canvas_image_unsupported());
  const title = nameWithoutEnding(file);
  let created = "";
  editor.update((doc) => {
    const image = embedImage(doc, file.name || "image.png", dataUrl);
    const corner = { x: Math.round(center.x - PICTURE.w / 2), y: Math.round(center.y - PICTURE.h / 2) };
    const node = createNode("image", { ...(title ? { name: title } : {}), ...corner, ...PICTURE, image });
    dropLayer(editor, doc, node, center);
    created = node.id;
  });
  if (created) editor.select([created]);
  return { ok: true };
}

/** Adds a pasted, dropped or picked image or SVG file at a point of the canvas. */
export async function importImageFile(editor: Editor, viewport: HTMLElement, file: File, at?: Point): Promise<ImageImportResult> {
  if (editor.readOnly) return failed(m.canvas_read_only());
  if (file.size > MOST_BYTES) return failed(m.canvas_image_too_large());
  const center = at ?? screenToWorld(editor.view, (viewport.clientWidth || 800) / 2, (viewport.clientHeight || 600) / 2);
  const isSvg = file.type === "image/svg+xml" || /\.svg$/i.test(file.name);
  try {
    return await (isSvg ? importSvg : importPicture)(editor, file, center);
  } catch (cause) {
    return failed(cause instanceof Error ? cause.message : m.canvas_file_unreadable());
  }
}

/** Imports several dropped files, each a little below and to the right of the last. */
export async function importImageFiles(editor: Editor, viewport: HTMLElement, files: File[], at?: Point): Promise<ImageImportResult> {
  let added = 0;
  let fallback = false;
  for (const file of files) {
    const point = at && { x: at.x + added * OFFSET, y: at.y + added * OFFSET };
    const result = await importImageFile(editor, viewport, file, point);
    if (!result.ok) return failed(result.message ?? m.canvas_image_not_added());
    added += 1;
    fallback ||= result.fallback === true;
  }
  if (added === 0) return failed(m.canvas_not_images());
  return {
    ok: true,
    fallback,
    message: added > 1 ? m.canvas_images_added({ count: added }) : fallback ? m.canvas_svg_as_image_short() : undefined,
  };
}
