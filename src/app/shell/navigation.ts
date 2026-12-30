// Going to a layer or a screen, from wherever it is named.

import type { Editor } from "../../core/editing/state.ts";
import type { Camera } from "./camera.ts";
import { toast } from "../base/toast.ts";
import type { Views } from "./views.ts";
import { m } from "../base/i18n.ts";
import { findScreenFrame } from "../../core/flow/screens.ts";

export interface Navigation {
  /** Selects a layer and centers it on the canvas. */
  jump(id: string): void;
  /** Shows a screen, in one of its states, on the canvas. */
  toScreen(screen: string, state?: string): void;
}

export function createNavigation(editor: Editor, camera: Camera, views: Views): Navigation {
  const jump = (id: string): void => {
    views.open("canvas");
    editor.select([id]);
    camera.centerOn(id);
    editor.emit();
  };

  const toScreen = (screen: string, state?: string): void => {
    const frame = findScreenFrame(editor.doc, screen, state);
    if (frame) jump(frame.id);
    else toast(m.preview_no_frame({ name: state ? `${screen} · ${state}` : screen }), "warning");
  };

  window.addEventListener("editor:jump", (event) => jump((event as CustomEvent<{ id: string }>).detail.id));
  window.addEventListener("editor:navigate", (event) => {
    const { screen, state } = (event as CustomEvent<{ screen: string; state?: string }>).detail;
    toScreen(screen, state);
  });

  return { jump, toScreen };
}
