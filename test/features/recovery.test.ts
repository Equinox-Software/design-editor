import { describe, expect, test } from "bun:test";
import { createRecoveryStore } from "../../src/features/versions/recovery.ts";
import type { AsyncKeyValue, StorageLike } from "../../src/platform/design-storage.ts";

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
  const backend: AsyncKeyValue & { items: Map<string, string>; failSet: boolean; failGet: boolean; failKeys: boolean } = {
    items,
    failSet: false,
    failGet: false,
    failKeys: false,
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
      if (backend.failKeys) throw new Error("db unavailable");
      return [...items.keys()];
    },
  };
  return backend;
}

describe("recovery snapshots", () => {
  test("records at most once per interval unless forced", async () => {
    let now = 1_000;
    const backend = memoryBackend();
    const store = createRecoveryStore({ backend, local: null, intervalMs: 200, now: () => now });
    const first = await store.record('name "One"', { name: "One", label: "Changed fill" });
    expect(first).toMatchObject({ name: "One", label: "Changed fill", text: 'name "One"', time: 1_000 });
    now += 100;
    expect(await store.record('name "Two"', { name: "Two", label: "Edited text" })).toBeNull();
    now += 100;
    const third = await store.record('name "Three"', { name: "Three", label: "Moved 2 layers" });
    expect(third?.time).toBe(1_200);
    const forced = await store.record('name "Four"', { name: "Four", label: "Forced" }, true);
    expect(forced?.text).toBe('name "Four"');
    const snapshots = await store.list();
    expect(snapshots.map((snapshot) => snapshot.text)).toEqual(['name "Four"', 'name "Three"', 'name "One"']);
  });

  test("prunes old snapshots past the limit", async () => {
    let now = 0;
    const backend = memoryBackend();
    const store = createRecoveryStore({ backend, local: null, limit: 2, intervalMs: 0, now: () => (now += 10) });
    for (let index = 1; index <= 5; index += 1) await store.record(`doc ${index}`, { name: "Doc", label: `Step ${index}` });
    const snapshots = await store.list();
    expect(snapshots.map((snapshot) => snapshot.label)).toEqual(["Step 5", "Step 4"]);
    expect(backend.items.size).toBe(2);
  });

  test("restores a snapshot by id and removes it", async () => {
    let now = 0;
    const store = createRecoveryStore({ backend: memoryBackend(), local: null, intervalMs: 0, now: () => (now += 10) });
    const first = await store.record('name "One"', { name: "One", label: "First" });
    const second = await store.record('name "Two"', { name: "Two", label: "Second" });
    expect(await store.restore(first!.id)).toMatchObject({ label: "First", text: 'name "One"' });
    expect(await store.restore("missing")).toBeNull();
    await store.remove(second!.id);
    expect((await store.list()).map((snapshot) => snapshot.label)).toEqual(["First"]);
    await store.clear();
    expect(await store.list()).toEqual([]);
  });

  test("falls back to localStorage when IndexedDB fails", async () => {
    let now = 0;
    const local = new MemoryLocal();
    const backend = memoryBackend();
    backend.failSet = true;
    const store = createRecoveryStore({ backend, local, intervalMs: 0, now: () => (now += 10), fallbackKey: "test.recovery" });
    const snapshot = await store.record('name "Fallback"', { name: "Fallback", label: "Edited text" });
    expect(snapshot).not.toBeNull();
    expect(JSON.parse(local.items.get("test.recovery") ?? "[]")[0].text).toBe('name "Fallback"');
    const listed = await store.list();
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({ label: "Edited text", text: 'name "Fallback"' });
  });
});
