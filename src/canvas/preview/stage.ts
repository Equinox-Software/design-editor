// The stage of the preview: one screen at one or several viewports, as large as they fit.

import type { Look } from "../../core/components/looks.ts";
import type { DesignDoc, DesignNode } from "../../core/design/model.ts";
import type { ViewportPreset } from "../../core/geometry/viewport.ts";
import { m } from "../../paraglide/messages.js";
import { levelIcon } from "../../ui/alert.ts";
import { el } from "../../ui/dom.ts";
import { createDeviceView, type DeviceView, type Follow, sizeIn } from "./device-view.ts";
import { browserLineCounter } from "./line-counter.ts";

const DEVICE_GAP = 28;
const CAPTION_HEIGHT = 24;
const SMALLEST_SCALE = 0.05;

export interface PreviewStage {
  /** Shows a frame, or that there is none. */
  render(doc: DesignDoc, frame: DesignNode | null, viewports: readonly ViewportPreset[]): void;
}

/** `info` tells the size and what does not fit. */
export function createStage(stage: HTMLElement, info: HTMLElement, follow: Follow, look: () => Look): PreviewStage {
  const lines = browserLineCounter();
  const views: DeviceView[] = [];
  const empty = el("div", "empty-note pt-0.5 pb-1.5 px-1.5 text-muted text-sm leading-[1.5]", m.preview_empty());

  const arrangeViews = (count: number): void => {
    while (views.length < count) views.push(createDeviceView(follow, lines, look));
    const wanted = views.slice(0, count).map((view) => view.element);
    if (stage.children.length !== wanted.length || wanted.some((element, index) => stage.children[index] !== element)) stage.replaceChildren(...wanted);
  };

  const scaleFor = (sizes: ReadonlyArray<{ w: number; h: number }>): number => {
    const style = getComputedStyle(stage);
    const captions = sizes.length > 1 ? CAPTION_HEIGHT : 0;
    const width = stage.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight) - DEVICE_GAP * (sizes.length - 1);
    const height = stage.clientHeight - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom) - captions;
    const totalWidth = sizes.reduce((total, size) => total + size.w, 0);
    return Math.max(SMALLEST_SCALE, Math.min(1, width / totalWidth, height / Math.max(...sizes.map((size) => size.h))));
  };

  const showInfo = (size: string, scale: number, broken: ReadonlySet<string>): void => {
    const isCut = broken.size > 0;
    info.textContent = `${size}${Math.round(scale * 100)}%${isCut ? ` · ${m.preview_cut_off({ count: broken.size })}` : ""}`;
    info.classList.toggle("warning", isCut);
    if (isCut) info.prepend(levelIcon("warning"));
    info.title = isCut ? m.preview_size_title({ names: [...broken].join(", ") }) : "";
  };

  return {
    render(doc, frame, viewports) {
      if (!frame) {
        stage.replaceChildren(empty);
        info.textContent = "";
        return;
      }
      const titled = viewports.length > 1;
      arrangeViews(viewports.length);
      const sizes = viewports.map((viewport) => sizeIn(frame, viewport));
      const scale = scaleFor(sizes);
      const broken = new Set(viewports.flatMap((viewport, index) => views[index].draw(doc, frame, viewport, scale, titled)));
      showInfo(titled ? "" : `${sizes[0].w} × ${sizes[0].h} · `, scale, broken);
    },
  };
}
