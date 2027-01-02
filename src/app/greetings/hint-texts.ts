// What the hints say, and what in the page each of them points at.

import { showsShortcuts } from "../../ui/shortcut-label.ts";
import { m } from "../base/i18n.ts";

export type FeatureHintId = "screens" | "icons" | "live" | "checks" | "preview";

export interface FeatureHint {
  label: () => string;
  title: () => string;
  copy: () => string;
  /** Selectors, the best place first. */
  targets: string[];
}

export const FEATURE_HINTS: Record<FeatureHintId, FeatureHint> = {
  screens: {
    label: m.hint_screens_label,
    title: m.hint_screens_title,
    copy: () => (showsShortcuts() ? m.hint_screens_copy() : m.hint_screens_copy_touch()),
    targets: ["#screens-panel .flow-chart-switch", "#screens-panel .screens-actions", "#screens-panel .code-head"],
  },
  icons: {
    label: m.hint_icons_label,
    title: m.hint_icons_title,
    copy: m.hint_icons_copy,
    targets: ["#icons-body .icons-toolbar", "#icons-panel .code-head"],
  },
  live: { label: m.hint_live_label, title: m.hint_live_title, copy: m.hint_live_copy, targets: ["#live-form", "#live-panel .code-head"] },
  checks: {
    label: m.hint_checks_label,
    title: m.hint_checks_title,
    copy: m.hint_checks_copy,
    targets: ["#checks-body .checks-overview", "#checks-body .check-group", "#checks-panel .checks-head"],
  },
  preview: {
    label: m.hint_preview_label,
    title: m.hint_preview_title,
    copy: m.hint_preview_copy,
    targets: ["#preview-controls", "#preview-close"],
  },
};

export const isFeatureHint = (id: string): id is FeatureHintId => Object.hasOwn(FEATURE_HINTS, id);

/** The element a hint points at; null while none of them is there. */
export const hintTarget = (id: FeatureHintId): HTMLElement | null =>
  FEATURE_HINTS[id].targets.map((selector) => document.querySelector<HTMLElement>(selector)).find((element) => element !== null) ?? null;
