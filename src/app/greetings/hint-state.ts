// Which hints this browser has shown.

import { safeLocalStorage, type StorageLike } from "../../platform/design-storage.ts";
import { readStored, writeStored } from "../../platform/stored-value.ts";
import { FEATURE_HINTS, type FeatureHintId } from "./hint-texts.ts";

export const HINTS_STORAGE_KEY = "slate.hints.v1";

export interface FeatureHintState {
  skipped: boolean;
  seen: string[];
}

export function loadHintState(storage: StorageLike | null = safeLocalStorage()): FeatureHintState {
  const stored = readStored(HINTS_STORAGE_KEY, storage) as Partial<FeatureHintState> | null;
  const seen = Array.isArray(stored?.seen) ? stored.seen : [];
  return { skipped: stored?.skipped === true, seen: Object.keys(FEATURE_HINTS).filter((id) => seen.includes(id)) };
}

export function markHintSeen(id: FeatureHintId, storage: StorageLike | null = safeLocalStorage()): void {
  const state = loadHintState(storage);
  if (!state.seen.includes(id)) writeStored(HINTS_STORAGE_KEY, { ...state, seen: [...state.seen, id] }, storage);
}

export function skipAllHints(storage: StorageLike | null = safeLocalStorage()): void {
  writeStored(HINTS_STORAGE_KEY, { ...loadHintState(storage), skipped: true }, storage);
}

export function resetHints(storage: StorageLike | null = safeLocalStorage()): void {
  writeStored(HINTS_STORAGE_KEY, { skipped: false, seen: [] }, storage);
}
