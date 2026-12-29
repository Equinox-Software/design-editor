import { describe, expect, test } from "bun:test";
import { createDesignStorage, type AsyncKeyValue, type StorageLike } from "../../src/platform/design-storage.ts";

class MemoryLocal implements StorageLike {
  items = new Map<string, string>();
  failSet = false;
  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    if (this.failSet) throw new Error("quota exceeded");
    this.items.set(key, value);
  }
  removeItem(key: string): void {
    this.items.delete(key);
  }
}

function memoryBackend() {
  const items = new Map<string, string>();
  const backend: AsyncKeyValue & { items: Map<string, string>; failSet: boolean; failGet: boolean } = {
    items,
    failSet: false,
    failGet: false,
    async get(key) {
      if (backend.failGet) throw new Error("db unavailable");
      return items.get(key) ?? null;
    },
    async set(key, value) {
      if (backend.failSet) throw new Error("quota exceeded");
      items.set(key, value);
    },
    async delete(key) {
      items.delete(key);
    },
    async keys() {
      return [...items.keys()];
    },
  };
  return backend;
}

describe("design storage", () => {
  test("saves to IndexedDB and clears the legacy localStorage copy", async () => {
    const local = new MemoryLocal();
    const backend = memoryBackend();
    local.items.set("slate.doc", "old");
    const storage = createDesignStorage({ local, backend, key: "doc", fallbackKey: "slate.doc" });

    expect(await storage.save('name "Big"')).toBe("indexeddb");
    expect(backend.items.get("doc")).toBe('name "Big"');
    expect(local.items.has("slate.doc")).toBe(false);
    expect(await storage.load()).toEqual({ text: 'name "Big"', source: "indexeddb" });
  });

  test("migrates a legacy localStorage design into IndexedDB on load", async () => {
    const local = new MemoryLocal();
    const backend = memoryBackend();
    local.items.set("slate.doc", 'name "Legacy"');
    const storage = createDesignStorage({ local, backend });

    expect(await storage.load()).toEqual({ text: 'name "Legacy"', source: "localstorage" });
    expect(backend.items.get("doc")).toBe('name "Legacy"');
    expect(local.items.has("slate.doc")).toBe(false);
    expect(await storage.load()).toEqual({ text: 'name "Legacy"', source: "indexeddb" });
  });

  test("IndexedDB wins over a stale fallback copy", async () => {
    const local = new MemoryLocal();
    const backend = memoryBackend();
    backend.items.set("doc", 'name "New"');
    local.items.set("slate.doc", 'name "Old"');
    const storage = createDesignStorage({ local, backend });
    expect(await storage.load()).toEqual({ text: 'name "New"', source: "indexeddb" });
    expect(local.items.has("slate.doc")).toBe(false);
  });

  test("falls back to localStorage when IndexedDB fails", async () => {
    const local = new MemoryLocal();
    const backend = memoryBackend();
    backend.failSet = true;
    const storage = createDesignStorage({ local, backend });

    expect(await storage.save('name "Fallback"')).toBe("localstorage");
    expect(local.items.get("slate.doc")).toBe('name "Fallback"');
    backend.failGet = true;
    expect(await storage.load()).toEqual({ text: 'name "Fallback"', source: "localstorage" });
  });

  test("works with only localStorage and reports when both storages fail", async () => {
    const local = new MemoryLocal();
    const localOnly = createDesignStorage({ local, backend: null });
    expect(await localOnly.save('name "Small"')).toBe("localstorage");
    expect(await localOnly.load()).toEqual({ text: 'name "Small"', source: "localstorage" });

    const backend = memoryBackend();
    backend.failSet = true;
    local.failSet = true;
    const broken = createDesignStorage({ local, backend });
    await expect(broken.save('name "Too big"')).rejects.toThrow(/quota/);
  });

  test("clear removes both copies", async () => {
    const local = new MemoryLocal();
    const backend = memoryBackend();
    const storage = createDesignStorage({ local, backend });
    await storage.save("one");
    local.items.set("slate.doc", "stale");
    await storage.clear();
    expect(backend.items.size).toBe(0);
    expect(local.items.size).toBe(0);
    expect(await storage.load()).toEqual({ text: null, source: null });
  });
});
