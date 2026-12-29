// Shows two versions of a design next to each other, over each other with a
// slider, or as their difference, with a list of what changed.

import type { DesignDoc } from "./model.ts";
import { compareDesigns, type Comparison, type LayerChange, type ScreenChange } from "./compare.ts";
import { createScreenPicture } from "./screen-picture.ts";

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
  { id: "beside", label: "Side by side" },
  { id: "slider", label: "Slider" },
  { id: "difference", label: "Difference" },
];
const KIND_LABELS = { added: "New", removed: "Removed", changed: "Changed", same: "Unchanged" } as const;
const KIND_ORDER = ["changed", "added", "removed", "same"] as const;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? "" : "s"}`;

export function summaryOf({ screens, tokens }: Comparison): string {
  const parts = KIND_ORDER.filter((kind) => kind !== "same").flatMap((kind) => {
    const count = screens.filter((screen) => screen.kind === kind).length;
    return count > 0 ? [`${count} ${KIND_LABELS[kind].toLowerCase()}`] : [];
  });
  if (tokens.length > 0) parts.push(plural(tokens.length, "color token"));
  return parts.length > 0 ? parts.join(", ") : "No differences";
}

export function createCompareView(): CompareView {
  const dialog = el("dialog", "compare");
  const title = el("h2");
  const summary = el("span", "overview-summary");
  const modes = el("div", "seg");
  modes.setAttribute("role", "group");
  modes.setAttribute("aria-label", "How to compare");
  const slider = el("input", "compare-slider");
  Object.assign(slider, { type: "range", min: "0", max: "100", value: "50" });
  slider.setAttribute("aria-label", "How much of the newer version is shown");
  const takeLayer = el("button", "ghost-btn");
  const take = el("button", "ghost-btn");
  const close = el("button", "primary-btn", "Close");
  for (const button of [takeLayer, take, close]) button.type = "button";
  const head = el("header", "compare-head");
  head.append(title, summary, modes, slider, takeLayer, take, close);

  const list = el("nav", "compare-list");
  list.setAttribute("aria-label", "Screens");
  const stage = el("div", "compare-stage");
  const changes = el("aside", "compare-changes");
  changes.setAttribute("aria-label", "Changes");
  const body = el("div", "compare-body");
  body.append(list, stage, changes);
  dialog.append(head, body);
  document.body.appendChild(dialog);

  const pictures = { before: createScreenPicture(), after: createScreenPicture() };
  const panes = (["before", "after"] as const).map((side) => {
    const pane = el("figure", `compare-pane compare-${side}`);
    const caption = el("figcaption");
    const page = el("div", "compare-page");
    const marks = el("div", "compare-marks");
    page.append(pictures[side].element, marks);
    pane.append(caption, page);
    return { side, pane, caption, page, marks };
  });
  const none = el("p", "empty-note");

  let request: CompareRequest | null = null;
  let comparison: Comparison = { screens: [], tokens: [] };
  let current: ScreenChange | null = null;
  let mode: Mode = "beside";
  let picked: LayerChange | null = null;

  const drawStage = (): void => {
    if (!request || !current) {
      none.textContent = "Nothing differs between the two versions.";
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
          const mark = el("span", `compare-mark ${change.kind}${change === picked ? " picked" : ""}`);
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
      const heading = el("h3", "", current.kind === "changed" ? plural(current.layers.length, "change") : KIND_LABELS[current.kind]);
      changes.appendChild(heading);
      for (const change of current.layers.slice(0, 400)) {
        const row = el("button", `compare-change ${change.kind}`);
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
      changes.appendChild(el("h3", "", "Color tokens"));
      for (const token of comparison.tokens) {
        const row = el("div", "compare-token");
        const swatches = [token.before, token.after].map((value) => {
          const swatch = el("i", "compare-swatch");
          if (value) swatch.style.background = value;
          return swatch;
        });
        row.append(...swatches, el("span", "", `${token.name}: ${token.before ?? "none"} → ${token.after ?? "none"}`));
        changes.appendChild(row);
      }
    }
  };

  const drawList = (): void => {
    const sorted = [...comparison.screens].sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
    const rowOf = (screen: ScreenChange): HTMLElement => {
      const row = el("button", "compare-screen");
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
    rest.append(el("summary", "", `${same.length} unchanged`), ...same.map(rowOf));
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
    if (dialog.open) drawStage();
  };
  setMode("beside");

  slider.addEventListener("input", placeSlider);
  close.addEventListener("click", () => dialog.close());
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
  // Shortcuts of the canvas must not reach the design behind the dialog.
  dialog.addEventListener("keydown", (event) => event.stopPropagation());
  dialog.addEventListener("close", () => {
    request = null;
    for (const { pane } of panes) pane.remove();
  });
  new ResizeObserver(() => {
    if (dialog.open) drawStage();
  }).observe(stage);

  return {
    open: (next) => {
      request = next;
      title.textContent = next.title;
      take.textContent = next.take?.label ?? "";
      takeLayer.textContent = next.takeLayer?.label ?? "";
      if (!dialog.open) dialog.showModal();
      refresh();
    },
  };
}
