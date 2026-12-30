// Browser persistence for the current design: IndexedDB first (large designs
// and embedded pictures fit there), with localStorage as a small fallback and
// one-time migration source. Pure promises + injected interfaces, so tests run
// without a real browser database.

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface AsyncKeyValue {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

export function safeLocalStorage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function openDatabase(factory: IDBFactory, dbName: string, storeName: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request = factory.open(dbName, 1);
    } catch (error) {
      reject(error);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(storeName)) db.createObjectStore(storeName);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB could not be opened"));
    request.onblocked = () => reject(new Error("IndexedDB is blocked"));
  });
}

export function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

export function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction was aborted"));
  });
}

/** A small async key-value store on IndexedDB; null when IndexedDB is unavailable. */
export function indexedDbKeyValue(factory: IDBFactory | undefined, dbName = "slate", storeName = "kv"): AsyncKeyValue | null {
  if (!factory) return null;
  let opening: Promise<IDBDatabase> | null = null;
  const db = (): Promise<IDBDatabase> => {
    if (!opening) {
      opening = openDatabase(factory, dbName, storeName);
      opening.catch(() => {
        opening = null;
      });
    }
    return opening;
  };
  return {
    async get(key) {
      const database = await db();
      const tx = database.transaction(storeName, "readonly");
      const value = await requestResult(tx.objectStore(storeName).get(key));
      return typeof value === "string" ? value : null;
    },
    async set(key, value) {
      const database = await db();
      const tx = database.transaction(storeName, "readwrite");
      tx.objectStore(storeName).put(value, key);
      await transactionDone(tx);
    },
    async delete(key) {
      const database = await db();
      const tx = database.transaction(storeName, "readwrite");
      tx.objectStore(storeName).delete(key);
      await transactionDone(tx);
    },
    async keys() {
      const database = await db();
      const tx = database.transaction(storeName, "readonly");
      const keys = await requestResult(tx.objectStore(storeName).getAllKeys());
      return keys.filter((key): key is string => typeof key === "string");
    },
  };
}

export interface DesignStorageOptions {
  local?: StorageLike | null;
  /** Async backend (IndexedDB); pass null to force the localStorage fallback. */
  backend?: AsyncKeyValue | null;
  key?: string;
  fallbackKey?: string;
}

export type DesignStorageSource = "indexeddb" | "localstorage" | null;

export interface DesignStorage {
  /** Reads the saved design, migrating a legacy localStorage copy to IndexedDB. */
  load(): Promise<{ text: string | null; source: DesignStorageSource }>;
  /** Saves the design; throws only when both IndexedDB and localStorage fail. */
  save(text: string): Promise<Exclude<DesignStorageSource, null>>;
  clear(): Promise<void>;
}

export function createDesignStorage(options: DesignStorageOptions = {}): DesignStorage {
  const local = options.local === undefined ? safeLocalStorage() : options.local;
  const backend = options.backend === undefined ? indexedDbKeyValue(typeof indexedDB === "undefined" ? undefined : indexedDB) : options.backend;
  const key = options.key ?? "doc";
  const fallbackKey = options.fallbackKey ?? "slate.doc";

  const readLocal = (): string | null => {
    if (!local) return null;
    try {
      return local.getItem(fallbackKey);
    } catch {
      return null;
    }
  };
  const removeLocal = (): void => {
    if (!local) return;
    try {
      local.removeItem(fallbackKey);
    } catch {
      // A storage that cannot remove the old copy still keeps working.
    }
  };

  return {
    async load() {
      const legacy = readLocal();
      if (backend) {
        try {
          const stored = await backend.get(key);
          if (stored !== null) {
            if (legacy !== null) removeLocal();
            return { text: stored, source: "indexeddb" };
          }
          if (legacy !== null) {
            try {
              await backend.set(key, legacy);
              removeLocal();
            } catch {
              // Migration failed; keep the localStorage copy as the fallback.
            }
            return { text: legacy, source: "localstorage" };
          }
          return { text: null, source: null };
        } catch {
          // IndexedDB failed; fall through to localStorage.
        }
      }
      return { text: legacy, source: legacy === null ? null : "localstorage" };
    },
    async save(text) {
      if (backend) {
        try {
          await backend.set(key, text);
          removeLocal();
          return "indexeddb";
        } catch {
          // Quota or unavailable database: try the small localStorage fallback.
        }
      }
      if (!local) throw new Error("browser storage is not available");
      local.setItem(fallbackKey, text);
      return "localstorage";
    },
    async clear() {
      if (backend) {
        try {
          await backend.delete(key);
        } catch {
          // Ignore a backend that is no longer available.
        }
      }
      removeLocal();
    },
  };
}
