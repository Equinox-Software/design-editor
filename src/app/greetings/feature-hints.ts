// Contextual, skippable hints the first time a feature view or preview opens.

import { safeLocalStorage, type StorageLike } from "../../platform/design-storage.ts";
import { showHintCard } from "./hint-card.ts";
import { loadHintState, markHintSeen, resetHints, skipAllHints } from "./hint-state.ts";
import { FEATURE_HINTS, type FeatureHintId, hintTarget } from "./hint-texts.ts";

export interface FeatureHints {
  /** Shows the hint for a feature the first time it is opened. */
  visit(id: FeatureHintId): void;
  /** Closes the visible hint, optionally only when it belongs to `id`. */
  close(id?: FeatureHintId): void;
  /** Clears what was seen and skipped, so hints show again. */
  reset(): void;
}

export function createFeatureHints({ storage = safeLocalStorage() }: { storage?: StorageLike | null } = {}): FeatureHints {
  let open: { id: FeatureHintId; remove(): void } | null = null;

  const close = (id?: FeatureHintId): void => {
    if (!open || (id && open.id !== id)) return;
    open.remove();
    open = null;
  };

  return {
    visit(id) {
      if (open?.id === id) return;
      close();
      const { skipped, seen } = loadHintState(storage);
      const target = skipped || seen.includes(id) ? null : hintTarget(id);
      if (!target) return;
      markHintSeen(id, storage);
      const skipAll = (): void => {
        skipAllHints(storage);
        close(id);
      };
      open = { id, remove: showHintCard(id, FEATURE_HINTS[id], target, () => close(id), skipAll) };
    },
    close,
    reset() {
      close();
      resetHints(storage);
    },
  };
}
