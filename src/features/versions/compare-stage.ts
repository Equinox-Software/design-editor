// Two versions of a screen next to each other, over each other with a slider, or as their difference.

import { createScreenPicture } from "../../canvas/screen-picture.ts";
import type { DesignDoc } from "../../core/design/model.ts";
import type { LayerChange, ScreenChange } from "../../core/editing/compare.ts";
import { m } from "../../paraglide/messages.js";
import { el } from "../../ui/dom.ts";
import { segments } from "../../ui/segments.ts";

type Side = "before" | "after";
type Mode = "beside" | "slider" | "difference";

export type ComparedVersions = Record<Side, { label: string; doc: DesignDoc }>;

export interface CompareStage {
  element: HTMLElement;
  /** The choice of how to compare, and the slider that belongs to one of them. */
  controls: HTMLElement[];
  /** Draws both versions of a screen with marks on what changed; without a screen it says that there is nothing. */
  show(versions: ComparedVersions, screen: ScreenChange | null, picked: LayerChange | null): void;
  clear(): void;
}

const MODES: Array<{ id: Mode; label: string }> = [
  { id: "beside", label: m.compare_beside() },
  { id: "slider", label: m.compare_slider() },
  { id: "difference", label: m.compare_difference() },
];
const STAGE_PADDING = 48;
const PANE_GAP = 24;
const MIN_SCALE = 0.1;

const STAGE =
  "compare-stage relative overflow-auto flex items-start justify-center-safe gap-6 pt-3 pb-6 px-6 bg-canvas [&_.empty-note]:self-center data-[mode=slider]:grid data-[mode=slider]:grid-cols-[max-content] data-[mode=difference]:grid data-[mode=difference]:grid-cols-[max-content]";
const PANE =
  "flex-none m-0 [&_figcaption]:h-6 [&_figcaption]:text-muted [&_figcaption]:text-sm [.compare-stage[data-mode=slider]_&]:[grid-area:1_/_1] [.compare-stage[data-mode=difference]_&]:[grid-area:1_/_1] [.compare-stage[data-mode=difference]_&]:isolation-auto";
const PANE_AFTER = "in-data-[mode=slider]:[&_figcaption]:text-right in-data-[mode=difference]:[&_figcaption]:text-right";
const PAGE = "compare-page relative bg-white ring ring-base-300 [.compare-stage[data-mode=difference]_.compare-after_&]:mix-blend-difference";
const MARKS =
  "absolute inset-0 overflow-hidden pointer-events-none [.compare-stage[data-mode=slider]_&]:hidden [.compare-stage[data-mode=difference]_&]:hidden";
const MARK =
  "compare-mark [--mark:var(--warning)] absolute rounded-xs outline-[1.5px] outline-(color:--mark) bg-[color:color-mix(in_srgb,var(--mark)_9%,transparent)] [&.added]:[--mark:#2e8b57] [&.removed]:[--mark:var(--danger)] [&.picked]:[outline-width:3px] [&.picked]:bg-[color:color-mix(in_srgb,var(--mark)_24%,transparent)]";

interface Pane {
  side: Side;
  element: HTMLElement;
  caption: HTMLElement;
  page: HTMLElement;
  marks: HTMLElement;
  picture: ReturnType<typeof createScreenPicture>;
}

function createPane(side: Side): Pane {
  const element = el("figure", `compare-${side} ${PANE} ${side === "after" ? PANE_AFTER : ""}`);
  const caption = el("figcaption");
  const page = el("div", PAGE);
  const marks = el("div", MARKS);
  const picture = createScreenPicture();
  page.append(picture.element, marks);
  element.append(caption, page);
  return { side, element, caption, page, marks, picture };
}

function drawPane({ side, caption, marks, picture }: Pane, versions: ComparedVersions, screen: ScreenChange, picked: LayerChange | null, scale: number): void {
  const { label, doc } = versions[side];
  caption.textContent = label;
  const layout = picture.draw(doc, screen[side]!, scale);
  marks.replaceChildren(
    ...screen.layers.flatMap((change) => {
      const layer = change[side];
      const place = layer && layout.get(layer.id);
      if (!place) return [];
      const mark = el("span", `${MARK} ${change.kind}${change === picked ? " picked" : ""}`);
      Object.assign(mark.style, {
        left: `${place.x * scale}px`,
        top: `${place.y * scale}px`,
        width: `${place.w * scale}px`,
        height: `${place.h * scale}px`,
      });
      return [mark];
    }),
  );
}

export function createCompareStage(): CompareStage {
  const element = el("div", STAGE);
  const slider = el("input", "compare-slider");
  Object.assign(slider, { type: "range", min: "0", max: "100", value: "50" });
  slider.setAttribute("aria-label", m.compare_slider_label());
  const none = el("p", "empty-note pt-0.5 pb-1.5 px-1.5 text-muted text-sm leading-[1.5]");
  const panes = [createPane("before"), createPane("after")];
  let mode: Mode = "beside";
  /** What is drawn; null while nothing is compared. */
  let shown: Parameters<CompareStage["show"]> | null = null;

  const placeSlider = (): void => {
    panes[1].page.style.clipPath = element.dataset.mode === "slider" ? `inset(0 0 0 ${slider.value}%)` : "";
  };

  const draw = (): void => {
    if (!shown) return;
    const [versions, screen, picked] = shown;
    if (!screen) {
      none.textContent = m.compare_nothing();
      element.replaceChildren(none);
      return;
    }
    const drawn = panes.filter(({ side }) => screen[side]);
    const isPair = drawn.length === 2;
    const isOver = isPair && mode !== "beside";
    element.dataset.mode = isOver ? mode : "beside";
    slider.classList.toggle("hidden", !isPair || mode !== "slider");
    if (element.children.length !== drawn.length || drawn.some((pane, index) => element.children[index] !== pane.element))
      element.replaceChildren(...drawn.map((pane) => pane.element));
    const width = Math.max(...drawn.map(({ side }) => screen[side]!.w));
    const columns = isPair && !isOver ? 2 : 1;
    const scale = Math.min(1, Math.max(MIN_SCALE, (element.clientWidth - STAGE_PADDING - PANE_GAP * (columns - 1)) / columns / width));
    for (const pane of drawn) drawPane(pane, versions, screen, picked, scale);
    placeSlider();
    if (picked) element.querySelector(".compare-mark.picked")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  const modes = segments(m.compare_how(), MODES, mode, (next) => {
    mode = next;
    modes.show(next);
    draw();
  });
  slider.addEventListener("input", placeSlider);
  new ResizeObserver(draw).observe(element);

  return {
    element,
    controls: [modes.element, slider],
    show(...next) {
      shown = next;
      draw();
    },
    clear() {
      shown = null;
      for (const pane of panes) pane.element.remove();
    },
  };
}
