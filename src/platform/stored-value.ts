// Small choices the browser remembers. When it cannot, they hold until the page is closed.

import { safeLocalStorage, type StorageLike } from "./design-storage.ts";

/** Null when nothing is stored, or something that cannot be read. */
export function readStored(key: string, storage: Pick<StorageLike, "getItem"> | null = safeLocalStorage()): unknown {
  try {
    return JSON.parse(storage?.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: unknown, storage: Pick<StorageLike, "setItem"> | null = safeLocalStorage()): void {
  try {
    storage?.setItem(key, JSON.stringify(value));
  } catch {
    // The storage may be full or switched off.
  }
}
