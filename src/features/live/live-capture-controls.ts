// The controls that take something of the page along: as layers, a screenshot or a video.

import { m } from "../../paraglide/messages.js";
import type { Level } from "../../ui/alert.ts";
import { createBoxPicker } from "./live-box.ts";
import { createPageRecorder } from "./live-recorder.ts";
import type { CaptureArea } from "./live-shot.ts";

export interface CaptureElements {
  capture: HTMLButtonElement;
  captureMenu: HTMLButtonElement;
  capturePopover: HTMLElement;
  captureFull: HTMLButtonElement;
  captureBox: HTMLButtonElement;
  record: HTMLButtonElement;
  dots: HTMLInputElement;
  recording: HTMLElement;
  boxOverlay: HTMLElement;
  boxSelection: HTMLElement;
  /** Receives the page as measured, unchecked when it is of another origin. */
  captured: (page: unknown) => void;
  /** Saves the page, or a rectangle of it, as a screenshot. */
  screenshot: (page: unknown, area: CaptureArea | null) => void;
}

export interface CaptureHooks {
  setStatus(text: string, level?: Level | null): void;
  /** Tells again how the page is reached. */
  showConnection(): void;
  isConnected(): boolean;
  /** Measures the page, or only what its window shows. */
  measure(isWhole: boolean): void;
  showDots(enabled: boolean): void;
  /** Runs right before a recording starts. */
  recordingStarts(): void;
}

export interface CaptureControls {
  /** Follows whether there is a page to take something from. */
  sync(): void;
  /** Receives what `measure` asked for. */
  measured(page: unknown): void;
  /** Ends everything that is going on with the page. */
  stop(): void;
}

/** How far a captured page was scrolled; the page may be a stranger's, so nothing is taken for granted. */
function scrollOf(page: unknown): { scrollX: number; scrollY: number } {
  const given = (page !== null && typeof page === "object" ? page : {}) as Record<string, unknown>;
  const read = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);
  return { scrollX: read(given.scrollX), scrollY: read(given.scrollY) };
}

const formatClock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

interface Popover {
  readonly isOpen: boolean;
  setOpen(open: boolean): void;
}

/** Opens with its button and closes with a press beside it. */
function createPopover(popover: HTMLElement, opener: HTMLButtonElement): Popover {
  const isOpen = (): boolean => !popover.classList.contains("hidden");
  const setOpen = (open: boolean): void => {
    popover.classList.toggle("hidden", !open);
    opener.setAttribute("aria-expanded", String(open));
  };
  opener.addEventListener("click", () => setOpen(!isOpen()));
  document.addEventListener("pointerdown", (event) => {
    const target = event.target as Node;
    if (isOpen() && !popover.contains(target) && !opener.contains(target)) setOpen(false);
  });
  return {
    get isOpen() {
      return isOpen();
    },
    setOpen,
  };
}

/** `page` is the element that is recorded. */
export function createCaptureControls(elements: CaptureElements, page: HTMLElement, hooks: CaptureHooks): CaptureControls {
  const menu = createPopover(elements.capturePopover, elements.captureMenu);
  /** What the measured page is for. */
  let purpose: ((page: unknown) => void) | null = null;

  const measureFor = (use: (page: unknown) => void, isWhole = true): void => {
    purpose = use;
    hooks.measure(isWhole);
  };

  const box = createBoxPicker(elements.boxOverlay, elements.boxSelection, (area) => {
    if (!area) {
      hooks.setStatus(m.live_box_small());
      return;
    }
    hooks.setStatus(m.live_box_capturing());
    measureFor((measured) => {
      hooks.showConnection();
      const { scrollX, scrollY } = scrollOf(measured);
      elements.screenshot(measured, { ...area, x: area.x + scrollX, y: area.y + scrollY });
    }, false);
  });

  const syncButtons = (): void => {
    const isConnected = hooks.isConnected();
    const isBusy = recorder.seconds !== null;
    elements.capture.disabled = !isConnected;
    elements.record.disabled = !isConnected;
    elements.captureFull.disabled = !isConnected || isBusy;
    elements.captureBox.disabled = !isConnected || isBusy;
  };

  const showRecording = (): void => {
    const { seconds } = recorder;
    syncButtons();
    elements.record.textContent = seconds === null ? m.capture_record() : m.live_stop_video();
    elements.recording.classList.toggle("hidden", seconds === null);
    if (seconds !== null) elements.recording.textContent = m.live_stop_clock({ time: formatClock(seconds) });
  };

  const recorder = createPageRecorder(page, { setStatus: hooks.setStatus, starting: hooks.recordingStarts, changed: showRecording });

  const run = (action: () => void) => (): void => {
    menu.setOpen(false);
    action();
  };
  elements.capture.addEventListener("click", () => measureFor(elements.captured));
  elements.captureFull.addEventListener(
    "click",
    run(() => {
      hooks.setStatus(m.live_capturing());
      measureFor((measured) => {
        hooks.showConnection();
        elements.screenshot(measured, null);
      });
    }),
  );
  elements.captureBox.addEventListener(
    "click",
    run(() => {
      box.start();
      hooks.setStatus(m.live_box_drag());
    }),
  );
  elements.record.addEventListener(
    "click",
    run(() => {
      if (recorder.seconds === null) void recorder.start();
      else recorder.stop(true);
    }),
  );
  elements.recording.addEventListener("click", () => recorder.stop(true));
  elements.dots.addEventListener("change", () => hooks.showDots(elements.dots.checked));
  elements.dots.closest("label")?.replaceChildren(elements.dots, ` ${m.live_show_dots()}`);

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (box.isOpen) {
      box.cancel();
      hooks.showConnection();
    } else if (menu.isOpen) {
      menu.setOpen(false);
      elements.captureMenu.focus();
    }
  });

  return {
    sync() {
      syncButtons();
      if (!hooks.isConnected()) menu.setOpen(false);
    },
    measured(measured) {
      const use = purpose ?? elements.captured;
      purpose = null;
      use(measured);
    },
    stop() {
      recorder.stop(false);
      box.cancel();
      purpose = null;
    },
  };
}
