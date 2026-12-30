// Shows two versions of a design next to each other, over each other with a
// slider, or as their difference, with a list of what changed.

import { m } from "../../paraglide/messages.js";
import { createDialog } from "../../ui/dialog.ts";
import { SEGMENTS, SUMMARY } from "../../ui/classes.ts";
import { el } from "../../ui/dom.ts";
import type { DesignDoc } from "../../core/design/model.ts";
import { compareDesigns, type Comparison, type LayerChange, type ScreenChange } from "../../core/editing/compare.ts";
import { createScreenPicture } from "../../canvas/screen-picture.ts";

export interface CompareRequest {
  title: string;
  before: { label: string; doc: DesignDoc };
  after: { label: string; doc: DesignDoc };
  /** Takes the version of a screen into the open design. */
  take?: { label: string; run(change: ScreenChange): void };
  /** Takes one layer change of the picked screen into the open design. */
  takeLayer?: { label: string; run(screen: ScreenChange, change: LayerChange): void };
}

export interface CompareView {
  open(request: CompareRequest): void;
}

type Mode = "beside" | "slider" | "difference";
const MODES: Array<{ id: Mode; label: string }> = [
  { id: "beside", label: m.compare_beside() },
  { id: "slider", label: m.compare_slider() },
  { id: "difference", label: m.compare_difference() },
];
const KIND_LABELS = { added: m.compare_new(), removed: m.compare_removed(), changed: m.compare_changed(), same: m.compare_same() } as const;
const KIND_ORDER = ["changed", "added", "removed", "same"] as const;

export function summaryOf({ screens, tokens }: Comparison): string {
  const parts = KIND_ORDER.filter((kind) => kind !== "same").flatMap((kind) => {
    const count = screens.filter((screen) => screen.kind === kind).length;
    return count > 0 ? [`${count} ${KIND_LABELS[kind].toLowerCase()}`] : [];
  });
  if (tokens.length > 0) parts.push(m.compare_color_count({ count: tokens.length }));
  return parts.length > 0 ? parts.join(", ") : m.compare_no_differences();
}

export function createCompareView(): CompareView {
  const summary = el("span", SUMMARY);
  const modes = el("div", SEGMENTS);
  modes.setAttribute("role", "group");
  modes.setAttribute("aria-label", m.compare_how());
  const slider = el("input", "compare-slider");
  Object.assign(slider, { type: "range", min: "0", max: "100", value: "50" });
  slider.setAttribute("aria-label", m.compare_slider_label());
  const takeLayer = el("button", "btn btn-outline btn-sm");
  const take = el("button", "btn btn-outline btn-sm");
  for (const button of [takeLayer, take]) button.type = "button";

  const list = el(
    "nav",
    "compare-list overflow-auto p-2 border-r border-r-base-300 [&_summary]:pt-2 [&_summary]:pb-1 [&_summary]:px-2 [&_summary]:text-muted [&_summary]:text-sm [&_summary]:cursor-pointer max-[1001px]:flex max-[1001px]:gap-1 max-[1001px]:border-0 max-[1001px]:border-b max-[1001px]:border-b-base-300",
  );
  list.setAttribute("aria-label", m.tab_screens());
  const stage = el(
    "div",
    "compare-stage relative overflow-auto flex items-start justify-center-safe gap-6 pt-3 pb-6 px-6 bg-canvas [&_.empty-note]:self-center data-[mode=slider]:grid data-[mode=slider]:grid-cols-[max-content] data-[mode=difference]:grid data-[mode=difference]:grid-cols-[max-content]",
  );
  const changes = el(
    "aside",
    "compare-changes overflow-auto p-2 border-l border-l-base-300 [&_h3]:my-1.5 [&_h3]:mx-2 [&_h3]:text-sm max-[1001px]:border-0 max-[1001px]:border-t max-[1001px]:border-t-base-300",
  );
  changes.setAttribute("aria-label", m.changes());
  const dialog = createDialog({
    title: "",
    size: "full",
    className:
      "compare [&_.dialog-head_.seg]:ml-auto [&_.dialog-head_.seg_button]:py-1 [&_.dialog-head_.seg_button]:px-2.5 [&_.dialog-head_.seg_button]:whitespace-nowrap [&_.dialog-body]:grid [&_.dialog-body]:p-0 [&_.dialog-body]:border-t [&_.dialog-body]:border-t-base-300 [&_.dialog-body]:overflow-hidden [&_.dialog-body]:grid-cols-[210px_minmax(0,1fr)_260px] max-[1001px]:[&_.dialog-body]:grid-cols-1 max-[1001px]:[&_.dialog-body]:grid-rows-[auto_minmax(0,1fr)_minmax(0,30%)]",
    onClose: () => {
      request = null;
      for (const { pane } of panes) pane.remove();
    },
  });
  dialog.title.after(summary, modes, slider, takeLayer, take);
  dialog.body.append(list, stage, changes);

  const pictures = { before: createScreenPicture(), after: createScreenPicture() };
  const panes = (["before", "after"] as const).map((side) => {
    const pane = el(
      "figure",
      `compare-${side} flex-none m-0 [&_figcaption]:h-6 [&_figcaption]:text-muted [&_figcaption]:text-sm [.compare-stage[data-mode=slider]_&]:[grid-area:1_/_1] [.compare-stage[data-mode=difference]_&]:[grid-area:1_/_1] [.compare-stage[data-mode=difference]_&]:isolation-auto ${side === "after" ? "in-data-[mode=slider]:[&_figcaption]:text-right in-data-[mode=difference]:[&_figcaption]:text-right" : ""}`,
    );
    const caption = el("figcaption");
    const page = el("div", "compare-page relative bg-white ring ring-base-300 [.compare-stage[data-mode=difference]_.compare-after_&]:mix-blend-difference");
    const marks = el(
      "div",
      "absolute inset-0 overflow-hidden pointer-events-none [.compare-stage[data-mode=slider]_&]:hidden [.compare-stage[data-mode=difference]_&]:hidden",
    );
    page.append(pictures[side].element, marks);
    pane.append(caption, page);
    return { side, pane, caption, page, marks };
  });
  const none = el("p", "empty-note pt-0.5 pb-1.5 px-1.5 text-muted text-sm leading-[1.5]");

  let request: CompareRequest | null = null;
  let comparison: Comparison = { screens: [], tokens: [] };
  let current: ScreenChange | null = null;
  let mode: Mode = "beside";
  let picked: LayerChange | null = null;

  const drawStage = (): void => {
    if (!request || !current) {
      none.textContent = m.compare_nothing();
      stage.replaceChildren(none);
      return;
    }
    const shown = panes.filter(({ side }) => current![side]);
    const isPair = shown.length === 2;
    const isOver = isPair && mode !== "beside";
    stage.dataset.mode = isOver ? mode : "beside";
    slider.classList.toggle("hidden", !isPair || mode !== "slider");
    if (stage.children.length !== shown.length || shown.some(({ pane }, index) => stage.children[index] !== pane))
      stage.replaceChildren(...shown.map(({ pane }) => pane));
    const width = Math.max(...shown.map(({ side }) => current![side]!.w));
    const columns = isPair && !isOver ? 2 : 1;
    const scale = Math.min(1, Math.max(0.1, (stage.clientWidth - 48 - 24 * (columns - 1)) / columns / width));
    for (const { side, caption, marks } of shown) {
      const node = current[side]!;
      caption.textContent = request[side].label;
      const layout = pictures[side].draw(request[side].doc, node, scale);
      marks.replaceChildren(
        ...current.layers.flatMap((change) => {
          const layer = change[side];
          const entry = layer && layout.get(layer.id);
          if (!entry) return [];
          const mark = el(
            "span",
            `compare-mark [--mark:var(--warning)] absolute rounded-xs outline-[1.5px] outline-(color:--mark) bg-[color:color-mix(in_srgb,var(--mark)_9%,transparent)] [&.added]:[--mark:#2e8b57] [&.removed]:[--mark:var(--danger)] [&.picked]:[outline-width:3px] [&.picked]:bg-[color:color-mix(in_srgb,var(--mark)_24%,transparent)] ${change.kind}${change === picked ? " picked" : ""}`,
          );
          Object.assign(mark.style, {
            left: `${entry.x * scale}px`,
            top: `${entry.y * scale}px`,
            width: `${entry.w * scale}px`,
            height: `${entry.h * scale}px`,
          });
          return [mark];
        }),
      );
    }
    placeSlider();
    if (picked) stage.querySelector(".compare-mark.picked")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  const placeSlider = (): void => {
    panes[1].page.style.clipPath = stage.dataset.mode === "slider" ? `inset(0 0 0 ${slider.value}%)` : "";
  };

  const syncTake = (): void => {
    takeLayer.textContent = request?.takeLayer?.label ?? "";
    takeLayer.classList.toggle("hidden", !request?.takeLayer || !current || !picked);
    take.classList.toggle("hidden", !request?.take || !current || current.kind === "same");
    takeLayer.disabled = !picked;
  };

  const drawChanges = (): void => {
    changes.replaceChildren();
    if (current) {
      const heading = el("h3", "", current.kind === "changed" ? m.count_changes({ count: current.layers.length }) : KIND_LABELS[current.kind]);
      changes.appendChild(heading);
      for (const change of current.layers.slice(0, 400)) {
        const row = el(
          "button",
          `compare-change w-full rounded-lg bg-transparent text-left text-base hover:bg-base-200 aria-pressed:bg-primary-soft block py-1.25 px-2 [&_strong]:block [&_strong]:font-medium [&_strong]:wrap-anywhere [&_span]:block [&_span]:text-muted [&_span]:text-sm [&_span]:wrap-anywhere ${change.kind}`,
        );
        row.type = "button";
        row.setAttribute("aria-pressed", String(change === picked));
        row.append(
          el("strong", "", change.path),
          ...(change.details.length > 0 ? change.details : [KIND_LABELS[change.kind]]).map((detail) => el("span", "", detail)),
        );
        row.addEventListener("click", () => {
          picked = picked === change ? null : change;
          for (const other of changes.querySelectorAll(".compare-change")) other.setAttribute("aria-pressed", String(other === row && picked !== null));
          syncTake();
          drawStage();
        });
        changes.appendChild(row);
      }
    }
    if (comparison.tokens.length > 0) {
      changes.appendChild(el("h3", "", m.compare_colors()));
      for (const token of comparison.tokens) {
        const row = el("div", "compare-token flex items-center gap-1.25 py-0.75 px-2 text-sm");
        const swatches = [token.before, token.after].map((value) => {
          const swatch = el("i", "flex-none size-3.5 border border-hairline rounded-sm");
          if (value) swatch.style.background = value;
          return swatch;
        });
        row.append(...swatches, el("span", "", `${token.name}: ${token.before ?? m.compare_color_none()} → ${token.after ?? m.compare_color_none()}`));
        changes.appendChild(row);
      }
    }
  };

  const drawList = (): void => {
    const sorted = [...comparison.screens].sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
    const rowOf = (screen: ScreenChange): HTMLElement => {
      const row = el(
        "button",
        "compare-screen w-full rounded-lg bg-transparent text-left text-base flex justify-between gap-2 py-1.25 px-2 [&_span]:overflow-hidden [&_span]:text-ellipsis [&_span]:whitespace-nowrap [&_small]:flex-none [&_small]:text-muted hover:bg-base-200 aria-[current=true]:bg-primary-soft max-[1001px]:[.compare-list_&]:w-auto max-[1001px]:[.compare-list_&]:flex-none",
      );
      row.type = "button";
      row.setAttribute("aria-current", String(screen === current));
      row.append(el("span", "", screen.name), el("small", screen.kind, screen.kind === "changed" ? String(screen.layers.length) : KIND_LABELS[screen.kind]));
      row.addEventListener("click", () => show(screen));
      return row;
    };
    const same = sorted.filter((screen) => screen.kind === "same");
    list.replaceChildren(...sorted.filter((screen) => screen.kind !== "same").map(rowOf));
    if (same.length === 0) return;
    const rest = el("details");
    rest.open = current?.kind === "same";
    rest.append(el("summary", "", m.compare_same_count({ count: same.length })), ...same.map(rowOf));
    list.appendChild(rest);
  };

  const show = (screen: ScreenChange | null): void => {
    current = screen;
    picked = null;
    drawList();
    drawChanges();
    syncTake();
    drawStage();
    stage.scrollTop = 0;
  };

  const refresh = (name?: string): void => {
    if (!request) return;
    comparison = compareDesigns(request.before.doc, request.after.doc);
    summary.textContent = summaryOf(comparison);
    const changed = KIND_ORDER.filter((kind) => kind !== "same").flatMap((kind) => comparison.screens.filter((screen) => screen.kind === kind));
    show(comparison.screens.find((screen) => screen.name === name && screen.kind !== "same") ?? changed[0] ?? null);
  };

  for (const { id, label } of MODES) {
    const button = el("button", "", label);
    button.type = "button";
    button.dataset.mode = id;
    button.addEventListener("click", () => setMode(id));
    modes.appendChild(button);
  }
  const setMode = (next: Mode): void => {
    mode = next;
    for (const button of modes.querySelectorAll<HTMLButtonElement>("button")) {
      button.classList.toggle("active", button.dataset.mode === mode);
      button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
    }
    if (dialog.element.open) drawStage();
  };
  setMode("beside");

  slider.addEventListener("input", placeSlider);
  take.addEventListener("click", () => {
    if (!current || !request?.take) return;
    const { name } = current;
    request.take.run(current);
    refresh(name);
  });
  takeLayer.addEventListener("click", () => {
    if (!current || !picked || !request?.takeLayer) return;
    const { name } = current;
    const change = picked;
    request.takeLayer.run(current, change);
    refresh(name);
  });
  new ResizeObserver(() => {
    if (dialog.element.open) drawStage();
  }).observe(stage);

  return {
    open: (next) => {
      request = next;
      dialog.title.textContent = next.title;
      take.textContent = next.take?.label ?? "";
      takeLayer.textContent = next.takeLayer?.label ?? "";
      if (!dialog.element.open) dialog.open();
      refresh();
    },
  };
}
