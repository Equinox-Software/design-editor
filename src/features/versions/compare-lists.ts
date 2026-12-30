// The lists beside the pictures: the screens of both versions, and what changed in the chosen one.

import type { Comparison, LayerChange, ScreenChange } from "../../core/editing/compare.ts";
import { m } from "../../paraglide/messages.js";
import { button, el } from "../../ui/dom.ts";
import { DIFFERENT_KINDS, KIND_LABELS } from "./comparison-words.ts";

const MAX_CHANGES = 400;

const SCREEN =
  "compare-screen w-full rounded-lg bg-transparent text-left text-base flex justify-between gap-2 py-1.25 px-2 [&_span]:overflow-hidden [&_span]:text-ellipsis [&_span]:whitespace-nowrap [&_small]:flex-none [&_small]:text-muted hover:bg-base-200 aria-[current=true]:bg-primary-soft max-[1001px]:[.compare-list_&]:w-auto max-[1001px]:[.compare-list_&]:flex-none";
const CHANGE =
  "compare-change w-full rounded-lg bg-transparent text-left text-base hover:bg-base-200 aria-pressed:bg-primary-soft block py-1.25 px-2 [&_strong]:block [&_strong]:font-medium [&_strong]:wrap-anywhere [&_span]:block [&_span]:text-muted [&_span]:text-sm [&_span]:wrap-anywhere";

/** What changed most comes first, the screens that are the same are folded away. */
export function screenRows({ screens }: Comparison, current: ScreenChange | null, choose: (screen: ScreenChange) => void): HTMLElement[] {
  const rowOf = (screen: ScreenChange): HTMLElement => {
    const row = button(SCREEN, "", () => choose(screen));
    row.setAttribute("aria-current", String(screen === current));
    row.append(el("span", "", screen.name), el("small", screen.kind, screen.kind === "changed" ? String(screen.layers.length) : KIND_LABELS[screen.kind]));
    return row;
  };
  const rowsOf = (kind: ScreenChange["kind"]): HTMLElement[] => screens.filter((screen) => screen.kind === kind).map(rowOf);
  const same = rowsOf("same");
  const different = DIFFERENT_KINDS.flatMap(rowsOf);
  if (same.length === 0) return different;
  const rest = el("details");
  rest.open = current?.kind === "same";
  rest.append(el("summary", "", m.compare_same_count({ count: same.length })), ...same);
  return [...different, rest];
}

/** `pick` is called with a change, or null when it was picked already. */
export function layerRows({ kind, layers }: ScreenChange, pick: (change: LayerChange | null) => void): HTMLElement[] {
  const rows = layers.slice(0, MAX_CHANGES).map((change) => {
    const row = button(`${CHANGE} ${change.kind}`, "", () => {
      const isPicked = row.getAttribute("aria-pressed") !== "true";
      for (const other of rows) other.setAttribute("aria-pressed", String(other === row && isPicked));
      pick(isPicked ? change : null);
    });
    row.setAttribute("aria-pressed", "false");
    const details = change.details.length > 0 ? change.details : [KIND_LABELS[change.kind]];
    row.append(el("strong", "", change.path), ...details.map((detail) => el("span", "", detail)));
    return row;
  });
  return [el("h3", "", kind === "changed" ? m.count_changes({ count: layers.length }) : KIND_LABELS[kind]), ...rows];
}

function swatch(color: string | null): HTMLElement {
  const node = el("i", "flex-none size-3.5 border border-hairline rounded-sm");
  if (color) node.style.background = color;
  return node;
}

export function colorRows({ tokens }: Comparison): HTMLElement[] {
  if (tokens.length === 0) return [];
  const rows = tokens.map(({ name, before, after }) => {
    const row = el("div", "compare-token flex items-center gap-1.25 py-0.75 px-2 text-sm");
    row.append(swatch(before), swatch(after), el("span", "", `${name}: ${before ?? m.compare_color_none()} → ${after ?? m.compare_color_none()}`));
    return row;
  });
  return [el("h3", "", m.compare_colors()), ...rows];
}
