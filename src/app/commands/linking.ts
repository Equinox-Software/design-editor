// The bar over the canvas while clicks link layers to a requirement.

import type { Editor } from "../../core/editing/state.ts";
import { coverageOf, type Reference } from "../../core/flow/tracking.ts";
import { button, el } from "../../ui/dom.ts";
import type { Views } from "../shell/views.ts";
import { m } from "../base/i18n.ts";

export interface Linking {
  /** Shows the canvas, where each click links a layer to the requirement or takes the link away. */
  start(ref: Reference): void;
  render(): void;
}

export function createLinking(editor: Editor, stage: HTMLElement, viewport: HTMLElement, views: Views): Linking {
  const bar = el(
    "div",
    "island hidden absolute bottom-3 left-1/2 z-30 flex items-center gap-3 max-w-[min(680px,calc(100%_-_32px))] py-2 pr-2 pl-3.5 text-base -translate-x-1/2 [#stage:not([data-view=canvas])_&]:hidden bg-base-100 border border-field-line rounded-xl shadow-island",
  );
  bar.setAttribute("role", "status");
  const text = el("span");
  const stop = (): void => {
    editor.setLinking(null);
    views.open("requirements");
  };
  bar.append(text, button("btn btn-primary btn-sm", m.ui_done(), stop, m.app_linking_done_title()));
  stage.append(bar);

  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || editor.linking === null) return;
      event.stopImmediatePropagation();
      stop();
    },
    true,
  );

  return {
    start(ref) {
      views.open("canvas");
      editor.select([]);
      editor.setLinking(ref);
    },
    render() {
      if (editor.linking !== null && !views.isOpen("canvas")) editor.linking = null;
      const ref = editor.linking;
      bar.classList.toggle("hidden", ref === null);
      viewport.classList.toggle("is-linking", ref !== null);
      if (ref === null) return;
      const title = editor.requirements().find((item) => item.ref === ref)?.title ?? "";
      const count = coverageOf(editor.doc).get(ref)?.length ?? 0;
      text.replaceChildren(
        m.app_linking_before(),
        el("b", "", ref),
        ` ${title}`,
        el("span", "ml-2.5 text-muted whitespace-nowrap", m.app_linking_count({ count })),
      );
    },
  };
}
