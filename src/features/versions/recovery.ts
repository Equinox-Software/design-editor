// Periodic recovery snapshots of the open design, kept in browser storage
// separately from the autosaved current document. IndexedDB first, with a
// compact localStorage fallback; listing and pruning are fully testable.

import { m } from "../../paraglide/messages.js";
import { safeLocalStorage, type AsyncKeyValue, type StorageLike } from "../../platform/design-storage.ts";

export interface RecoverySnapshot {
  id: string;
  time: number;
  name: string;
  label: string;
  text: string;
}

export interface RecoveryOptions {
  backend?: AsyncKeyValue | null;
  local?: StorageLike | null;
  /** How many snapshots to keep (default 6). */
  limit?: number;
  /** Minimum time between automatic snapshots in ms (default two minutes). */
  intervalMs?: number;
  keyPrefix?: string;
  fallbackKey?: string;
  now?: () => number;
}

export interface RecoveryStore {
  /** Snapshots newest first. */
  list(): Promise<RecoverySnapshot[]>;
  /** Saves a snapshot when the interval has passed (or `force` is true). */
  record(text: string, info: { name: string; label: string }, force?: boolean): Promise<RecoverySnapshot | null>;
  restore(id: string): Promise<RecoverySnapshot | null>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
}

function parseSnapshot(raw: string): RecoverySnapshot | null {
  try {
    const value = JSON.parse(raw) as Partial<RecoverySnapshot>;
    if (typeof value.id !== "string" || typeof value.time !== "number" || typeof value.text !== "string") return null;
    return {
      id: value.id,
      time: value.time,
      name: typeof value.name === "string" ? value.name : m.history_untitled(),
      label: typeof value.label === "string" ? value.label : m.history_snapshot(),
      text: value.text,
    };
  } catch {
    return null;
  }
}

const newestFirst = (a: RecoverySnapshot, b: RecoverySnapshot): number => b.time - a.time || b.id.localeCompare(a.id);

export function createRecoveryStore(options: RecoveryOptions = {}): RecoveryStore {
  const local = options.local === undefined ? safeLocalStorage() : options.local;
  const backend = options.backend ?? null;
  const limit = Math.max(1, Math.trunc(options.limit ?? 6));
  const intervalMs = Math.max(0, options.intervalMs ?? 120_000);
  const prefix = options.keyPrefix ?? "recovery:";
  const fallbackKey = options.fallbackKey ?? "slate.recovery";
  const clock = options.now ?? (() => Date.now());
  let lastRecorded: number | null = null;
  let counter = 0;
  let backendFailed = false;

  const readLocal = (): RecoverySnapshot[] => {
    if (!local) return [];
    try {
      const parsed = JSON.parse(local.getItem(fallbackKey) ?? "[]") as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed
        .map((entry) => (typeof entry === "string" ? parseSnapshot(entry) : parseSnapshot(JSON.stringify(entry))))
        .filter((entry): entry is RecoverySnapshot => entry !== null)
        .sort(newestFirst)
        .slice(0, limit);
    } catch {
      return [];
    }
  };

  const writeLocal = (snapshots: RecoverySnapshot[]): boolean => {
    if (!local) return false;
    try {
      local.setItem(fallbackKey, JSON.stringify(snapshots.slice(0, limit)));
      return true;
    } catch {
      return false;
    }
  };

  const listBackend = async (): Promise<RecoverySnapshot[] | null> => {
    if (!backend || backendFailed) return null;
    try {
      const keys = (await backend.keys()).filter((key) => key.startsWith(prefix));
      const rows = await Promise.all(keys.map((key) => backend.get(key)));
      return rows
        .map((raw) => (raw === null ? null : parseSnapshot(raw)))
        .filter((entry): entry is RecoverySnapshot => entry !== null)
        .sort(newestFirst)
        .slice(0, limit);
    } catch {
      backendFailed = true;
      return null;
    }
  };

  const deleteBackend = async (id: string): Promise<void> => {
    if (!backend || backendFailed) return;
    try {
      await backend.delete(`${prefix}${id}`);
    } catch {
      backendFailed = true;
    }
  };

  const pruneBackend = async (): Promise<void> => {
    if (!backend || backendFailed) return;
    try {
      const snapshots = await listBackend();
      if (!snapshots) return;
      const keys = (await backend.keys()).filter((key) => key.startsWith(prefix));
      const kept = new Set(snapshots.map((snapshot) => `${prefix}${snapshot.id}`));
      for (const key of keys) if (!kept.has(key)) await backend.delete(key);
    } catch {
      backendFailed = true;
    }
  };

  return {
    async list() {
      const fromBackend = await listBackend();
      if (fromBackend !== null) return fromBackend;
      return readLocal();
    },
    async record(text, info, force = false) {
      const now = clock();
      if (!force && lastRecorded !== null && now - lastRecorded < intervalMs) return null;
      const snapshot: RecoverySnapshot = {
        id: `s${now.toString(36)}-${(counter++).toString(36)}`,
        time: now,
        name: info.name || m.history_untitled(),
        label: info.label || m.history_snapshot(),
        text,
      };
      let saved = false;
      if (backend && !backendFailed) {
        try {
          await backend.set(`${prefix}${snapshot.id}`, JSON.stringify(snapshot));
          saved = true;
          await pruneBackend();
        } catch {
          backendFailed = true;
        }
      }
      if (!saved) {
        const snapshots = [snapshot, ...readLocal().filter((entry) => entry.id !== snapshot.id)].sort(newestFirst);
        saved = writeLocal(snapshots);
      }
      if (!saved) return null;
      lastRecorded = now;
      return snapshot;
    },
    async restore(id) {
      const fromBackend = await listBackend();
      const snapshots = fromBackend ?? readLocal();
      return snapshots.find((snapshot) => snapshot.id === id) ?? null;
    },
    async remove(id) {
      await deleteBackend(id);
      if (local) {
        const remaining = readLocal().filter((snapshot) => snapshot.id !== id);
        if (remaining.length > 0) writeLocal(remaining);
        else {
          try {
            local.removeItem(fallbackKey);
          } catch {
            // Ignore a storage that no longer works.
          }
        }
      }
    },
    async clear() {
      if (backend) {
        try {
          const keys = (await backend.keys()).filter((key) => key.startsWith(prefix));
          for (const key of keys) await backend.delete(key);
        } catch {
          backendFailed = true;
        }
      }
      if (local) {
        try {
          local.removeItem(fallbackKey);
        } catch {
          // Ignore.
        }
      }
    },
  };
}
