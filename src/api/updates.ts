// Reads the newest build of the editor from a git repository. The requests
// carry nothing about the person or their designs: no cookies and no referrer.

import { type PublishedVersion, readPublished, updateAddress, type UpdateFile, type UpdateSource } from "../core/product/updates.ts";

/** `host`: a page cannot read it. `missing`: no builds there. `offline`: no answer. `mismatch`: not the file that was announced. */
export type UpdateTrouble = "host" | "missing" | "offline" | "mismatch";

export class UpdateError extends Error {
  constructor(readonly trouble: UpdateTrouble) {
    super(trouble);
  }
}

async function readFile(source: UpdateSource, file: UpdateFile): Promise<Response> {
  const address = updateAddress(source, file);
  if (!address) throw new UpdateError("host");
  let response: Response;
  try {
    response = await fetch(address, { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" });
  } catch {
    throw new UpdateError("offline");
  }
  if (!response.ok) throw new UpdateError(response.status >= 500 || response.status === 429 ? "offline" : "missing");
  return response;
}

export async function readNewest(source: UpdateSource): Promise<PublishedVersion> {
  const response = await readFile(source, "version.json");
  const version = readPublished(await response.json().catch(() => null));
  if (!version) throw new UpdateError("missing");
  return version;
}

export const readNewestChangelog = async (source: UpdateSource): Promise<string> => (await readFile(source, "changelog.md")).text();

const hexOf = (bytes: ArrayBuffer): string => [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");

/** The page of a version, checked against what was announced. `progress` goes from 0 to 1. */
export async function downloadVersion(source: UpdateSource, version: PublishedVersion, progress: (share: number) => void): Promise<Blob> {
  const response = await readFile(source, "index.html");
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let received = 0;
  try {
    const reader = response.body!.getReader();
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      parts.push(part.value);
      received += part.value.length;
      progress(Math.min(1, received / version.size));
    }
  } catch {
    throw new UpdateError("offline");
  }
  const page = new Blob(parts, { type: "text/html" });
  if (page.size !== version.size || hexOf(await crypto.subtle.digest("SHA-256", await page.arrayBuffer())) !== version.sha256)
    throw new UpdateError("mismatch");
  return page;
}
