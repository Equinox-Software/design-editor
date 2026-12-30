// Ways out of the editor: the clipboard and downloaded files.

import type { DesignDoc } from "../../core/design/model.ts";
import type { Look } from "../../core/components/looks.ts";
import { renderLayersImage, renderMockImage, type MockImage } from "../../exchange/image/export-image.ts";
import { downloadFile, rasterize } from "../../platform/rasterize.ts";
import { errorMessage } from "../../shared/text.ts";
import { toast } from "../base/toast.ts";
import { m } from "../base/i18n.ts";

export function copyText(text: string, label: string): void {
  navigator.clipboard.writeText(text).then(
    () => toast(m.app_copied({ label }), "success"),
    () => toast(m.app_copy_failed(), "error"),
  );
}

/** Saves text to a file through a temporary object URL. */
export const downloadText = (name: string, text: string, type = "application/json"): void => downloadFile(name, new Blob([text], { type }));

export async function downloadMockPng({ svg, width, height }: MockImage, name: string, scale = 2): Promise<void> {
  downloadFile(`${name.replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "") || "mock"}.png`, await rasterize(svg, width, height, scale));
}

/** Puts a picture of layers into the clipboard. */
export function copyLayersImage(doc: DesignDoc, look: Look, ids: readonly string[]): void {
  const { svg, width, height } = renderLayersImage(doc, ids, { look });
  // The browser wants the item while the click is still being handled, and waits for its picture.
  const item = new ClipboardItem({ "image/png": rasterize(svg, width, height, 2) });
  navigator.clipboard.write([item]).then(
    () => toast(m.app_image_copied(), "success"),
    () => toast(m.app_copy_failed(), "error"),
  );
}

export function exportLayersImage(doc: DesignDoc, look: Look, ids: readonly string[], name: string): void {
  void downloadMockPng(renderLayersImage(doc, ids, { look }), name).then(
    () => toast(m.app_exported({ name: `${name}.png` }), "success"),
    (error) => toast(m.app_export_failed({ error: errorMessage(error) }), "error"),
  );
}

/** Draws screen frames as one image and downloads it. */
export function exportScreens(doc: DesignDoc, look: Look, frames: Array<{ frameId: string; title?: string }>, name: string): void {
  const image = renderMockImage(doc, frames, { look });
  if (image.frameCount === 0) {
    toast(m.app_export_empty(), "warning");
    return;
  }
  const file = `${doc.name || "mock"} ${name}`;
  void downloadMockPng(image, file).then(
    () => toast(m.app_exported({ name: `${file}.png` }), "success"),
    (error) => toast(m.app_export_failed({ error: errorMessage(error) }), "error"),
  );
}
