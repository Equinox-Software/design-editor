// Assets baked into the self-contained single-file static build (see
// build-static.ts): the gzip-compressed MUI catalog and the documentation
// pages. Normal dev-server and multi-file builds leave this unset and fetch
// the same data from their usual URLs.

import type { BuildInfo } from "../product/updates.ts";

export interface EmbeddedDocs {
  entries: Array<{ slug: string; title: string }>;
  pages: Record<string, string>;
}

export interface EmbeddedAssets {
  /** Which version the page is, and where newer ones are. */
  build?: BuildInfo;
  muiIconsGzipBase64?: string;
  docs?: EmbeddedDocs;
}

export function embeddedAssets(): EmbeddedAssets | undefined {
  return (globalThis as { __SLATE_ASSETS__?: EmbeddedAssets }).__SLATE_ASSETS__;
}

export function decodeBase64Bytes(encoded: string): Uint8Array<ArrayBuffer> {
  const binary = globalThis.atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}
