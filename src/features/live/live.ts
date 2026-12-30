// The Live tab: opens a running web app in an iframe and edits its UI in
// place. Local addresses are proxied through the editor server, so their DOM
// is reachable directly; other origins join through the bridge script over
// postMessage. Every style change is applied live and can be copied back as
// CSS for the project.

import { m } from "../../paraglide/messages.js";
import { emptyState } from "../../ui/empty.ts";
import { skeleton } from "../../ui/skeleton.ts";
import { say, type Level } from "../../ui/alert.ts";
import { isLoopbackHostname, overridesToCss } from "../../shared/live-protocol.ts";
import { createBoxPicker } from "./live-box.ts";
import { loadPictures } from "./capture/load-pictures.ts";
import { createBridgeClient, createDirectClient, type LiveClient, type LiveClientHandlers } from "./live-client.ts";
import { showBridgeHint } from "./live-hint.ts";
import { createPageRecorder } from "./live-recorder.ts";
import type { CaptureArea } from "./live-shot.ts";
import { createStylePanel, type StylePanelElements } from "./live-styles.ts";
import { normalizeLiveUrl, rememberLiveUrl, storedLiveUrl } from "./live-url.ts";

export interface LiveViewElements extends StylePanelElements {
  frame: HTMLIFrameElement;
  form: HTMLFormElement;
  url: HTMLInputElement;
  reload: HTMLButtonElement;
  pick: HTMLButtonElement;
  status: HTMLElement;
  hint: HTMLElement;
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
  copy: (text: string, label: string) => void;
  /** Receives the page as measured, unchecked when it is of another origin. */
  captured: (page: unknown) => void;
  /** Covers the page until it is there. */
  loading: HTMLElement;
  /** Saves the page, or a rectangle of it, as a screenshot. */
  screenshot: (page: unknown, area: CaptureArea | null) => void;
}

export interface LiveView {
  show(): void;
  open(url: string): void;
}

/** How far a captured page was scrolled; the page may be a stranger's, so nothing is taken for granted. */
function scrollOf(page: unknown): { scrollX: number; scrollY: number } {
  const given = (page !== null && typeof page === "object" ? page : {}) as Record<string, unknown>;
  const read = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);
  return { scrollX: read(given.scrollX), scrollY: read(given.scrollY) };
}

export function createLiveView(elements: LiveViewElements): LiveView {
  let client: LiveClient | null = null;
  let currentUrl: string | null = null;
  let proxyOrigin: string | null = null;
  let direct = false;
  let connected = false;
  let picking = true;
  let connectTimer: number | null = null;
  let pendingCapture: ((page: unknown) => void) | null = null;

  const setStatus = (text: string, level: Level | null = null): void => say(elements.status, text, level);

  const proxyUrlFor = (href: string): string => new URL(`api/live/proxy?url=${encodeURIComponent(href)}`, document.baseURI).href;

  /** The app's own address of the page it shows now; null when the editor cannot tell. */
  const shownUrl = (): string | null => {
    if (!direct || !connected || !proxyOrigin) return null;
    try {
      const { pathname, search, hash } = elements.frame.contentWindow!.location;
      return `${proxyOrigin}${pathname}${search}${hash}`;
    } catch {
      return null;
    }
  };

  /** Reads a picture of the opened app through the proxy, which is the only address the editor may read. */
  const readPicture = async (address: string): Promise<string | null> => {
    if (new URL(address).origin !== proxyOrigin) return null;
    const response = await fetch(proxyUrlFor(address));
    if (!response.ok) return null;
    const blob = await response.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  };

  const styles = createStylePanel(elements, {
    apply: (prop, value) => client?.applyStyle(prop, value),
    clear: (prop, selector) => client?.clearStyle(prop, selector),
  });

  const setCaptureControls = (enabled: boolean): void => {
    elements.capture.disabled = !enabled;
    elements.captureFull.disabled = !enabled || recorder.seconds !== null;
    elements.captureBox.disabled = !enabled || recorder.seconds !== null;
    elements.record.disabled = !enabled;
    if (!enabled) setCaptureOpen(false);
  };

  const setCaptureOpen = (open: boolean): void => {
    elements.capturePopover.classList.toggle("hidden", !open);
    elements.captureMenu.setAttribute("aria-expanded", String(open));
  };

  const markReady = (via: "direct" | "bridge"): void => {
    connected = true;
    setCaptureControls(true);
    if (connectTimer !== null) {
      window.clearTimeout(connectTimer);
      connectTimer = null;
    }
    setStatus(via === "direct" ? m.live_connected() : m.live_connected_bridge(), "success");
    elements.hint.classList.add("hidden");
    client?.pick(picking);
    client?.dots(elements.dots.checked);
  };

  const handlers: LiveClientHandlers = {
    onReady: markReady,
    onSelect: styles.select,
    onOverrides: styles.update,
    onCapture: (page) =>
      void loadPictures(page, readPicture).then(() => {
        const action = pendingCapture ?? elements.captured;
        pendingCapture = null;
        action(page);
      }),
  };

  const requestCapture = (action: (page: unknown) => void, isWhole = true): void => {
    if (!client) return;
    pendingCapture = action;
    client.capture(isWhole);
  };

  const showIdle = (): void => setStatus(connected ? m.live_connected() : "");

  const box = createBoxPicker(elements.boxOverlay, elements.boxSelection, (area) => {
    if (!area) return setStatus(m.live_box_small());
    setStatus(m.live_box_capturing());
    requestCapture((page) => {
      showIdle();
      const { scrollX, scrollY } = scrollOf(page);
      elements.screenshot(page, { ...area, x: area.x + scrollX, y: area.y + scrollY });
    }, false);
  });

  const formatClock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  const recorder = createPageRecorder(elements.frame.parentElement!, {
    setStatus,
    starting() {
      if (elements.dots.checked) client?.dots(true);
      // Picking would take the clicks away from the page.
      setPicking(false);
    },
    changed() {
      const { seconds } = recorder;
      const isRecording = seconds !== null;
      elements.record.textContent = isRecording ? m.live_stop_video() : m.capture_record();
      elements.captureFull.disabled = !connected || isRecording;
      elements.captureBox.disabled = !connected || isRecording;
      elements.recording.classList.toggle("hidden", !isRecording);
      if (isRecording) elements.recording.textContent = m.live_stop_clock({ time: formatClock(seconds) });
    },
  });

  elements.captureMenu.addEventListener("click", () => {
    setCaptureOpen(elements.capturePopover.classList.contains("hidden"));
  });
  document.addEventListener("pointerdown", (event) => {
    const target = event.target as Node;
    if (!elements.capturePopover.classList.contains("hidden") && !elements.capturePopover.contains(target) && !elements.captureMenu.contains(target))
      setCaptureOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (box.isOpen) {
      box.cancel();
      showIdle();
    } else if (!elements.capturePopover.classList.contains("hidden")) {
      setCaptureOpen(false);
      elements.captureMenu.focus();
    }
  });
  elements.captureFull.addEventListener("click", () => {
    setCaptureOpen(false);
    setStatus(m.live_capturing());
    requestCapture((page) => {
      showIdle();
      elements.screenshot(page, null);
    });
  });
  elements.captureBox.addEventListener("click", () => {
    setCaptureOpen(false);
    box.start();
    setStatus(m.live_box_drag());
  });
  elements.record.addEventListener("click", () => {
    setCaptureOpen(false);
    if (recorder.seconds === null) void recorder.start();
    else recorder.stop(true);
  });
  elements.recording.addEventListener("click", () => recorder.stop(true));
  elements.dots.addEventListener("change", () => {
    if (client && connected) client.dots(elements.dots.checked);
  });

  elements.dots.closest("label")?.replaceChildren(elements.dots, ` ${m.live_show_dots()}`);

  /** Until a page is opened, its place says what the view is for. */
  const showStart = (): void => {
    if (currentUrl) return;
    elements.loading.replaceChildren(emptyState("pointer", m.live_empty_title(), m.live_empty_text()));
    elements.loading.classList.remove("hidden");
  };

  const teardown = (): void => {
    recorder.stop(false);
    box.cancel();
    client?.dots(false);
    client?.destroy();
    client = null;
    connected = false;
    pendingCapture = null;
    setCaptureControls(false);
    styles.clear();
    if (connectTimer !== null) {
      window.clearTimeout(connectTimer);
      connectTimer = null;
    }
  };

  const open = (raw: string): void => {
    const url = normalizeLiveUrl(raw);
    if (!url) {
      setStatus(m.live_need_url(), "warning");
      elements.url.focus();
      return;
    }
    elements.url.value = url;
    rememberLiveUrl(url);
    teardown();
    currentUrl = url;
    const target = new URL(url);
    direct = isLoopbackHostname(target.hostname);
    proxyOrigin = target.origin;
    setStatus(direct ? m.live_opening_local() : m.live_opening());
    elements.loading.replaceChildren(skeleton("web-page", m.live_loading({ host: target.host })));
    elements.loading.classList.remove("hidden");
    elements.frame.src = direct ? proxyUrlFor(url) : url;
  };

  const connect = (): void => {
    if (!currentUrl) return;
    elements.loading.classList.add("hidden");
    connected = false;
    setCaptureControls(false);
    styles.clear();
    if (direct) {
      const win = elements.frame.contentWindow;
      try {
        const doc = win?.document;
        if (!win || !doc?.body) throw new Error("no document");
        if (doc.body.dataset.slateLiveError) {
          setStatus(m.live_unreachable(), "error");
          return;
        }
        client?.destroy();
        client = createDirectClient(
          win,
          handlers,
          (href) => {
            try {
              if (new URL(href).origin !== proxyOrigin) return null;
              return proxyUrlFor(href);
            } catch {
              return null;
            }
          },
          shownUrl,
        );
        markReady("direct");
        return;
      } catch {
        // The page navigated somewhere the editor cannot reach - try the bridge.
      }
    }
    client?.destroy();
    client = createBridgeClient(elements.frame, window, handlers);
    showBridgeHint(elements.hint, elements.copy);
    setStatus(m.live_bridge_waiting());
    if (connectTimer !== null) window.clearTimeout(connectTimer);
    connectTimer = window.setTimeout(() => {
      if (!connected) setStatus(direct ? m.live_left() : m.live_bridge_missing(), "warning");
    }, 900);
  };

  const setPicking = (enabled: boolean): void => {
    picking = enabled;
    elements.pick.classList.toggle("active", enabled);
    elements.pick.setAttribute("aria-pressed", String(enabled));
    client?.pick(enabled);
  };

  elements.frame.addEventListener("load", connect);
  elements.form.addEventListener("submit", (event) => {
    event.preventDefault();
    open(elements.url.value);
  });
  elements.reload.addEventListener("click", () => {
    const url = shownUrl() ?? currentUrl;
    if (url) open(url);
  });
  elements.capture.addEventListener("click", () => requestCapture(elements.captured));
  elements.pick.addEventListener("click", () => setPicking(!picking));
  elements.copyCss.addEventListener("click", () => elements.copy(overridesToCss(styles.overrides), "CSS"));
  elements.resetAll.addEventListener("click", () => client?.reset());

  const saved = storedLiveUrl();
  if (saved) elements.url.value = saved;
  setPicking(true);
  setCaptureControls(false);

  return {
    open,
    show(): void {
      showStart();
      if (!elements.url.value) elements.url.focus();
    },
  };
}
