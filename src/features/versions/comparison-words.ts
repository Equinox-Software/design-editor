// The words for what is different between two designs.

import type { Comparison, LayerChange, ScreenChange } from "../../core/editing/compare.ts";
import { m } from "../../paraglide/messages.js";

export const KIND_LABELS = { added: m.compare_new(), removed: m.compare_removed(), changed: m.compare_changed(), same: m.compare_same() } as const;
export const DIFFERENT_KINDS = ["changed", "added", "removed"] as const;

export function summaryOf({ screens, tokens }: Comparison): string {
  const parts = DIFFERENT_KINDS.flatMap((kind) => {
    const count = screens.filter((screen) => screen.kind === kind).length;
    return count > 0 ? [`${count} ${KIND_LABELS[kind].toLowerCase()}`] : [];
  });
  if (tokens.length > 0) parts.push(m.compare_color_count({ count: tokens.length }));
  return parts.length > 0 ? parts.join(", ") : m.compare_no_differences();
}

const layerLine = ({ kind, path, details }: LayerChange): string =>
  kind === "added"
    ? m.versions_layer_added({ layer: path })
    : kind === "removed"
      ? m.versions_layer_removed({ layer: path })
      : `${path}: ${details.join(", ")}`;

/** What a version changed, one line per layer, the most telling first. */
export function changeLines({ screens, tokens }: Comparison): string[] {
  const own = (kind: ScreenChange["kind"], text: (screen: { screen: string }) => string): string[] =>
    screens.filter((screen) => screen.kind === kind).map(({ name }) => text({ screen: name }));
  return [
    ...own("added", m.versions_screen_added),
    ...own("removed", m.versions_screen_removed),
    ...screens
      .filter(({ kind }) => kind === "changed")
      .flatMap(({ name, layers }) => layers.map((layer) => (layer.path === name ? layerLine(layer) : `${name} › ${layerLine(layer)}`))),
    ...tokens.map(({ name, before, after }) =>
      before === null
        ? m.versions_color_added({ token: name })
        : after === null
          ? m.versions_color_removed({ token: name })
          : m.versions_color_changed({ token: name, before, after }),
    ),
  ];
}
