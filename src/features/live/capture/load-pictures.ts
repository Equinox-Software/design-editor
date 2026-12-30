// Fetches the pictures a page was not allowed to read itself.

import type { CapturedLayer, PageCapture } from "../../../shared/live-protocol.ts";
import { pictureIn } from "./checked-values.ts";

type UntrustedLayer = Partial<CapturedLayer>;

/** The layers that name the address of a picture they do not have. */
function layersWithoutPicture(layers: unknown): UntrustedLayer[] {
  if (!Array.isArray(layers)) return [];
  return (layers as Array<UntrustedLayer | null>).flatMap((layer) => {
    if (!layer || typeof layer !== "object") return [];
    const inside = layersWithoutPicture(layer.children);
    return layer.kind === "image" && !layer.url && typeof layer.source === "string" ? [...inside, layer] : inside;
  });
}

/** Loads the pictures the page could not read itself. `load` answers a data URL, or null to keep the empty box. */
export async function loadPictures(page: unknown, load: (address: string) => Promise<string | null>): Promise<void> {
  const known = new Map<string, Promise<string | null>>();
  const loadOnce = (source: string): Promise<string | null> => {
    const loading = known.get(source) ?? load(source).catch(() => null);
    known.set(source, loading);
    return loading;
  };
  await Promise.all(
    layersWithoutPicture((page as Partial<PageCapture> | null)?.layers).map(async (layer) => {
      const url = pictureIn(await loadOnce(layer.source!));
      if (!url) return;
      layer.url = url;
      delete layer.fill;
    }),
  );
}
