// Turns drawn SVG into pixels, for files that cannot hold it.

import { embeddedFont } from "../core/design/fonts.ts";

export async function rasterize(svg: string, width: number, height: number, scale: number): Promise<Blob> {
  const styled = svg.replace(/^([^]*?<svg\b[^>]*>)/, `$1<style>${(await embeddedFont()).replaceAll("$", "$$$$")}</style>`);
  const url = URL.createObjectURL(new Blob([styled], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("the exported SVG could not be rendered"));
      image.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no 2D canvas context");
    context.scale(scale, scale);
    context.drawImage(image, 0, 0, width, height);
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!png) throw new Error("the PNG could not be encoded");
    return png;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function downloadFile(name: string, data: Blob): void {
  const url = URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
