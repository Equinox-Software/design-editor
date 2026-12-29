// The bar over the canvas while clicks link layers to a requirement.

import type { Editor } from "../core/state.ts";
import { coverageOf, type Reference } from "../core/tracking.ts";
import { button, el } from "../ui/dom.ts";
import type { Views } from "./views.ts";

export interface Linking {
  /** Shows the canvas, where each click links a layer to the requirement or takes the link away. */
  start(ref: Reference): void;
  render(): void;
}

export function createLinking(editor: Editor, stage: HTMLElement, viewport: HTMLElement, views: Views): Linking {
  const bar = el("div", "linking-bar island hidden");
  bar.setAttribute("role", "status");
  const text = el("span");
  const stop = (): void => {
    editor.setLinking(null);
    views.open("requirements");
  };
  bar.append(text, button("btn btn-primary btn-sm", "Done", stop, "Back to the requirements (Esc)"));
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
      text.replaceChildren("Click the layers or screen titles that cover ", el("b", "", ref), ` ${title}`, el("span", "linking-count", `${count} linked`));
    },
  };
}
