// The file on disk a page was opened from. A browser with the File System
// Access API lets the page replace it once the person has picked it.

import { openDatabase, requestResult, transactionDone } from "./design-storage.ts";

interface Handle {
  name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<{ write(data: Blob): Promise<void>; close(): Promise<void>; abort(): Promise<void> }>;
  requestPermission(options: { mode: "readwrite" }): Promise<PermissionState>;
}

type Picker = (options: { id: string; types: Array<{ description: string; accept: Record<string, string[]> }> }) => Promise<[Handle]>;

export interface PageFile {
  name: string;
  /** Where it lies, as the system writes it. */
  path: string;
  /** The browser can replace the file. */
  canReplace: boolean;
  /** Whether the file was picked before. */
  isKnown(): Promise<boolean>;
  /**
   * The text of the file, picked by the person unless it is known. Has to
   * start in a click. Null when they closed the picker or refused.
   */
  open(): Promise<string | null>;
  /** Replaces the opened file as a whole, or not at all. */
  replace(content: Blob): Promise<void>;
  /** Asks for the file again the next time. */
  forget(): Promise<void>;
}

const STORE = "handles";
const database = (): Promise<IDBDatabase> => openDatabase(indexedDB, "slate-page-file", STORE);

async function remembered(key: string): Promise<Handle | null> {
  try {
    const store = (await database()).transaction(STORE, "readonly").objectStore(STORE);
    return ((await requestResult(store.get(key))) as Handle | undefined) ?? null;
  } catch {
    return null;
  }
}

async function remember(key: string, handle: Handle | null): Promise<void> {
  try {
    const transaction = (await database()).transaction(STORE, "readwrite");
    if (handle) transaction.objectStore(STORE).put(handle, key);
    else transaction.objectStore(STORE).delete(key);
    await transactionDone(transaction);
  } catch {
    // Without a database the file is picked again for each update.
  }
}

/** `C:\Users\me\index.html` for `file:///C:/Users/me/index.html`. */
export function pathOf(address: string): string {
  const { host, pathname } = new URL(address);
  const path = decodeURIComponent(pathname);
  if (host) return `\\\\${host}${path.replaceAll("/", "\\")}`;
  return /^\/[a-z]:/i.test(path) ? path.slice(1).replaceAll("/", "\\") : path;
}

export function pageFile(address: string): PageFile {
  const path = pathOf(address);
  const pick = (window as unknown as { showOpenFilePicker?: Picker }).showOpenFilePicker?.bind(window);
  let handle: Handle | null = null;
  return {
    name: path.split(/[\\/]/).at(-1)!,
    path,
    canReplace: pick !== undefined,
    isKnown: async () => (await remembered(path)) !== null,
    async open() {
      handle = await remembered(path);
      try {
        if (!handle) [handle] = await pick!({ id: "slate-page", types: [{ description: "Slate", accept: { "text/html": [".html", ".htm"] } }] });
        if ((await handle.requestPermission({ mode: "readwrite" })) !== "granted") return null;
        const text = await (await handle.getFile()).text();
        await remember(path, handle);
        return text;
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === "AbortError") return null;
        await remember(path, null);
        throw cause;
      }
    },
    async replace(content) {
      const writer = await handle!.createWritable();
      try {
        await writer.write(content);
        await writer.close();
      } catch (cause) {
        await writer.abort().catch(() => {});
        throw cause;
      }
    },
    async forget() {
      handle = null;
      await remember(path, null);
    },
  };
}
