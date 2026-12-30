// Finds the pictures that screens name and stores them in the design.

import { closeSync, openSync, readSync } from "node:fs";
import { fileOf, folderOf, sharedFolders } from "./paths.ts";
import type { SourceFiles } from "./source-files.ts";

/** Larger pictures would make every save of the design slow. */
const MAX_PICTURE = 400_000;

/** Finds a picture the way a class loader would: in the module of the class first. */
export function findPicture(paths: string[], path: string, source = ""): string | undefined {
  const wanted = `/${path.replace(/^\/+/, "")}`;
  const found = paths.filter((entry) => `/${entry}`.endsWith(wanted));
  return found.sort((a, b) => sharedFolders(b, source) - sharedFolders(a, source) || a.length - b.length)[0];
}

const PNG_SIGNATURE = 0x89504e47;

/** Width and height are at a fixed place in the header of a PNG. */
export function pngSize(path: string): { w: number; h: number } | null {
  if (!path.toLowerCase().endsWith(".png")) return null;
  const header = Buffer.alloc(24);
  const file = openSync(path, "r");
  try {
    if (readSync(file, header, 0, 24, 0) < 24 || header.readUInt32BE(0) !== PNG_SIGNATURE) return null;
  } finally {
    closeSync(file);
  }
  return { w: header.readUInt32BE(16), h: header.readUInt32BE(20) };
}

const IMAGE_TYPES: Record<string, string> = { jpg: "jpeg", svg: "svg+xml" };

/** The pictures of the screens drawn together. */
export class DrawnPictures {
  constructor(private readonly files: SourceFiles) {}

  /** Data URLs by the name the design has for them. */
  readonly images: Record<string, string> = {};

  /** Stores the picture closest to a source file and returns its name; null when there is none, or a very large one. */
  add(path: string, source: string): string | null {
    const best = findPicture(this.files.paths, path, source);
    if (!best) return null;
    const bytes = this.files.bytes(best);
    if (bytes.length > MAX_PICTURE) return null;
    const type = best.slice(best.lastIndexOf(".") + 1).toLowerCase();
    const url = `data:image/${IMAGE_TYPES[type] ?? type};base64,${bytes.toString("base64")}`;
    const name = this.freeName(fileOf(best), url);
    this.images[name] = url;
    return name;
  }

  /** Stores a picture a component names, relative to its source file or below the root of the codebase. */
  addReferenced(reference: string, source: string): string | null {
    if (/^(?:data:|https?:|blob:)/i.test(reference) || !/\.(png|jpe?g|gif|svg)$/i.test(reference)) return null;
    try {
      return this.add(resolvePath(reference, folderOf(source)), source);
    } catch {
      return null;
    }
  }

  private freeName(file: string, url: string): string {
    let name = file;
    for (let count = 2; this.images[name] !== undefined && this.images[name] !== url; count += 1) name = file.replace(/(?=\.\w+$)/, `-${count}`);
    return name;
  }
}

function resolvePath(reference: string, folder: string): string {
  if (reference.startsWith("/")) return reference.split("/").filter(Boolean).join("/");
  const parts = folder.split("/").filter(Boolean);
  for (const segment of reference.split("/")) {
    if (segment === "..") parts.pop();
    else if (segment !== "." && segment !== "") parts.push(segment);
  }
  return parts.join("/");
}
