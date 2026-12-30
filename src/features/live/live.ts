// The Live tab: opens a running web app in an iframe and edits its UI in
// place. Every style change is applied live and can be copied back as CSS for
// the project.

import { m } from "../../paraglide/messages.js";
import { overridesToCss } from "../../shared/live-protocol.ts";
import { say, type Level } from "../../ui/alert.ts";
import { emptyState } from "../../ui/empty.ts";
import { skeleton } from "../../ui/skeleton.ts";
import { loadPictures } from "./capture/load-pictures.ts";
import { type CaptureElements, createCaptureControls } from "./live-capture-controls.ts";
import { createConnection } from "./live-connection.ts";
import { showBridgeHint } from "./live-hint.ts";
import { createStylePanel, type StylePanelElements } from "./live-styles.ts";
import { normalizeLiveUrl, rememberLiveUrl, storedLiveUrl } from "./live-url.ts";

export interface LiveViewElements extends StylePanelElements, CaptureElements {
  frame: HTMLIFrameElement;
  form: HTMLFormElement;
  url: HTMLInputElement;
  reload: HTMLButtonElement;
  pick: HTMLButtonElement;
  status: HTMLElement;
  hint: HTMLElement;
  copy: (text: string, label: string) => void;
  /** Covers the page until it is there. */
  loading: HTMLElement;
}

export interface LiveView {
  show(): void;
  open(url: string): void;
}

export function createLiveView(elements: LiveViewElements): LiveView {
  let isPicking = true;

  const setStatus = (text: string, level: Level | null = null): void => say(elements.status, text, level);

  /** Covers the page, or uncovers it with null. */
  const cover = (content: HTMLElement | null): void => {
    if (content) elements.loading.replaceChildren(content);
    elements.loading.classList.toggle("hidden", content === null);
  };

  const styles = createStylePanel(elements, {
    apply: (prop, value) => connection.client?.applyStyle(prop, value),
    clear: (prop, selector) => connection.client?.clearStyle(prop, selector),
  });

  const connection = createConnection(elements.frame, {
    loaded() {
      cover(null);
      capture.sync();
      styles.clear();
    },
    onReady(via) {
      capture.sync();
      setStatus(via === "direct" ? m.live_connected() : m.live_connected_bridge(), "success");
      elements.hint.classList.add("hidden");
      connection.client?.pick(isPicking);
      connection.client?.dots(elements.dots.checked);
    },
    unreachable: () => setStatus(m.live_unreachable(), "error"),
    waiting() {
      showBridgeHint(elements.hint, elements.copy);
      setStatus(m.live_bridge_waiting());
    },
    missing: (isLocal) => setStatus(isLocal ? m.live_left() : m.live_bridge_missing(), "warning"),
    onSelect: styles.select,
    onOverrides: styles.update,
    onCapture: (page) => void loadPictures(page, connection.readPicture).then(() => capture.measured(page)),
  });

  const setPicking = (enabled: boolean): void => {
    isPicking = enabled;
    elements.pick.classList.toggle("active", enabled);
    elements.pick.setAttribute("aria-pressed", String(enabled));
    connection.client?.pick(enabled);
  };

  const capture = createCaptureControls(elements, elements.frame.parentElement!, {
    setStatus,
    showConnection: () => setStatus(connection.isConnected ? m.live_connected() : ""),
    isConnected: () => connection.isConnected,
    measure: (isWhole) => connection.client?.capture(isWhole),
    showDots: (enabled) => {
      if (connection.isConnected) connection.client?.dots(enabled);
    },
    recordingStarts() {
      if (elements.dots.checked) connection.client?.dots(true);
      // Picking would take the clicks away from the page.
      setPicking(false);
    },
  });

  const open = (raw: string): void => {
    const url = normalizeLiveUrl(raw);
    if (!url) {
      setStatus(m.live_need_url(), "warning");
      elements.url.focus();
      return;
    }
    elements.url.value = url;
    rememberLiveUrl(url);
    capture.stop();
    connection.client?.dots(false);
    const isLocal = connection.open(url);
    capture.sync();
    styles.clear();
    setStatus(isLocal ? m.live_opening_local() : m.live_opening());
    cover(skeleton("web-page", m.live_loading({ host: new URL(url).host })));
  };

  elements.form.addEventListener("submit", (event) => {
    event.preventDefault();
    open(elements.url.value);
  });
  elements.reload.addEventListener("click", () => {
    if (connection.url) open(connection.url);
  });
  elements.pick.addEventListener("click", () => setPicking(!isPicking));
  elements.copyCss.addEventListener("click", () => elements.copy(overridesToCss(styles.overrides), "CSS"));
  elements.resetAll.addEventListener("click", () => connection.client?.reset());

  const saved = storedLiveUrl();
  if (saved) elements.url.value = saved;
  setPicking(true);
  capture.sync();

  return {
    open,
    show() {
      // Until a page is opened, its place says what the view is for.
      if (!connection.isOpen) cover(emptyState("pointer", m.live_empty_title(), m.live_empty_text()));
      if (!elements.url.value) elements.url.focus();
    },
  };
}
