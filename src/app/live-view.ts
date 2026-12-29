// The view of a running app, whose pages can be taken into the design.

import type { Editor } from "../core/state.ts";
import { captureIntoDesign } from "../features/live/live-capture.ts";
import { pageMockImage } from "../features/live/live-shot.ts";
import { createLiveView as createLive, type LiveView } from "../features/live/live.ts";
import { errorMessage } from "../shared/text.ts";
import { copyText, downloadMockPng } from "./downloads.ts";
import { $ } from "./page.ts";
import { toast } from "./toast.ts";

/** `show` brings a captured screen into sight. */
export function createLiveView(editor: Editor, show: (id: string) => void): LiveView {
  /** Adds the page of the Live tab to the design, or updates its earlier captured screen. */
  function addCapturedScreen(page: unknown): void {
    const state: { result: ReturnType<typeof captureIntoDesign> } = { result: null };
    editor.update((doc) => {
      state.result = captureIntoDesign(doc, page);
    });
    const result = state.result;
    if (!result) {
      toast("There was nothing on the page to capture", "warning");
      return;
    }
    const { screen, updated } = result;
    show(screen.id);
    const isCut = (page as { isCut?: unknown }).isCut === true;
    if (updated) toast("Updated the captured screen from the live page", "success");
    else toast(isCut ? "Captured the page, without its last layers - it has too many" : "Captured the page as a screen", isCut ? "warning" : "success");
  }

  const liveView = createLive({
    frame: $<HTMLIFrameElement>("#live-frame"),
    form: $<HTMLFormElement>("#live-form"),
    url: $<HTMLInputElement>("#live-url"),
    reload: $<HTMLButtonElement>("#live-reload"),
    pick: $<HTMLButtonElement>("#live-pick"),
    status: $("#live-status"),
    hint: $("#live-hint"),
    selection: $("#live-selection"),
    controls: $("#live-controls"),
    overrides: $("#live-overrides"),
    copyCss: $<HTMLButtonElement>("#live-copy-css"),
    resetAll: $<HTMLButtonElement>("#live-reset"),
    capture: $<HTMLButtonElement>("#live-capture"),
    captureMenu: $<HTMLButtonElement>("#live-capture-menu"),
    capturePopover: $("#live-capture-popover"),
    captureFull: $<HTMLButtonElement>('#live-capture-popover [data-capture="full"]'),
    captureBox: $<HTMLButtonElement>('#live-capture-popover [data-capture="box"]'),
    record: $<HTMLButtonElement>('#live-capture-popover [data-capture="record"]'),
    dots: $<HTMLInputElement>("#live-dots"),
    recording: $<HTMLButtonElement>("#live-recording"),
    loading: $("#live-loading"),
    boxOverlay: $("#live-box-overlay"),
    boxSelection: $("#live-box-selection"),
    captured: addCapturedScreen,
    screenshot: (page, area) => {
      const image = pageMockImage(page, editor.doc, area);
      if (!image) {
        toast("There was nothing on the page to capture", "warning");
        return;
      }
      const file = `${editor.doc.name || "live"}-${area ? "region" : "screenshot"}`;
      void downloadMockPng(image, file, area ? 2 : 1).then(
        () => toast(`Saved ${file}.png`, "success"),
        (error) => toast(`Could not save the screenshot: ${errorMessage(error)}`, "error"),
      );
    },
    copy: copyText,
  });
  return liveView;
}
