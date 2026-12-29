// The Live tab: opens a running web app in an iframe and edits its UI in
// place. Local addresses are proxied through the editor server, so their DOM
// is reachable directly; other origins join through the bridge script over
// postMessage. Every style change is applied live and can be copied back as
// CSS for the project.

import { skeleton } from "../../ui/skeleton.ts";
import { say, type Level } from "../../ui/alert.ts";
import { loadPictures } from "./live-capture.ts";
import {
  LIVE_CHANNEL,
  LIVE_STYLE_GROUPS,
  isLiveEvent,
  isLoopbackHostname,
  overridesToCss,
  type LiveCommand,
  type LiveElementInfo,
  type LiveOverride,
} from "../../shared/live-protocol.ts";
import { installLiveBridge } from "./live-bridge.ts";
import type { CaptureArea } from "./live-shot.ts";
import { safeLocalStorage } from "../../platform/design-storage.ts";

const LIVE_URL_KEY = "slate.live.url";

function storedLiveUrl(): string | null {
  try {
    return safeLocalStorage()?.getItem(LIVE_URL_KEY) ?? null;
  } catch {
    return null;
  }
}

function rememberLiveUrl(url: string): void {
  try {
    safeLocalStorage()?.setItem(LIVE_URL_KEY, url);
  } catch {
    // Storage may be full or unavailable; the Live tab still opens the URL.
  }
}

/** Accepts "localhost:5173" as well as full URLs; only http(s) makes sense. */
export function normalizeLiveUrl(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : raw.startsWith("//") ? `http:${raw}` : `http://${raw}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname) return null;
    return url.href;
  } catch {
    return null;
  }
}

/** "#rrggbb" for a CSS color the color input understands, else null. */
export function toHexColor(value: string): string | null {
  const trimmed = value.trim();
  const rgb = trimmed.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  if (rgb) {
    const hex = (part: string): string => Math.min(255, Number(part)).toString(16).padStart(2, "0");
    return `#${hex(rgb[1])}${hex(rgb[2])}${hex(rgb[3])}`;
  }
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const [r, g, b] = trimmed.slice(1);
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return null;
}

export interface LiveClientHandlers {
  onReady(via: "direct" | "bridge"): void;
  onSelect(info: LiveElementInfo | null, styles: Record<string, string>, overrides: LiveOverride[]): void;
  onOverrides(overrides: LiveOverride[]): void;
  onCapture?(page: unknown): void;
}

export interface LiveClient {
  pick(enabled: boolean): void;
  applyStyle(prop: string, value: string): void;
  clearStyle(prop: string, selector?: string): void;
  reset(): void;
  /** Asks for the page as layers; the answer goes to `onCapture`. */
  capture(): void;
  /** Shows or hides the in-page press, hold and key markers. */
  dots(enabled: boolean): void;
  destroy(): void;
}

/** Drives the bridge installed straight into a same-origin page. */
export function createDirectClient(
  win: Window,
  handlers: LiveClientHandlers,
  linkProxy?: (href: string) => string | null,
): LiveClient {
  const bridge = installLiveBridge(win, {
    linkProxy,
    handlers: {
      onSelect: (info, styles, overrides) => handlers.onSelect(info, styles, overrides),
      onOverrides: (overrides) => handlers.onOverrides(overrides),
    },
  });
  return {
    pick: (enabled) => bridge.pick(enabled),
    applyStyle: (prop, value) => bridge.applyStyle(prop, value),
    clearStyle: (prop, selector) => bridge.clearStyle(prop, selector),
    reset: () => bridge.reset(),
    capture: () => handlers.onCapture?.(bridge.capture()),
    dots: (enabled) => bridge.dots(enabled),
    destroy: () => bridge.destroy(),
  };
}

/** Drives a page that loaded the bridge script, over postMessage. */
export function createBridgeClient(frame: HTMLIFrameElement, win: Window, handlers: LiveClientHandlers): LiveClient {
  const send = (command: LiveCommand): void => {
    frame.contentWindow?.postMessage(command, "*");
  };
  const listener = (event: MessageEvent): void => {
    if (event.source !== frame.contentWindow || !isLiveEvent(event.data)) return;
    const data = event.data;
    if (data.type === "ready") handlers.onReady("bridge");
    else if (data.type === "selected") handlers.onSelect(data.info, data.styles, data.overrides);
    else if (data.type === "overrides") handlers.onOverrides(data.overrides);
    else if (data.type === "captured") handlers.onCapture?.(data.page);
  };
  win.addEventListener("message", listener);
  send({ channel: LIVE_CHANNEL, type: "hello" });
  return {
    pick: (enabled) => send({ channel: LIVE_CHANNEL, type: "pick", enabled }),
    applyStyle: (prop, value) => send({ channel: LIVE_CHANNEL, type: "style", prop, value }),
    clearStyle: (prop, selector) => send({ channel: LIVE_CHANNEL, type: "clear", prop, selector }),
    reset: () => send({ channel: LIVE_CHANNEL, type: "reset" }),
    capture: () => send({ channel: LIVE_CHANNEL, type: "capture" }),
    dots: (enabled) => send({ channel: LIVE_CHANNEL, type: "dots", enabled }),
    destroy: () => win.removeEventListener("message", listener),
  };
}

export interface LiveViewElements {
  frame: HTMLIFrameElement;
  form: HTMLFormElement;
  url: HTMLInputElement;
  reload: HTMLButtonElement;
  pick: HTMLButtonElement;
  status: HTMLElement;
  hint: HTMLElement;
  selection: HTMLElement;
  controls: HTMLElement;
  overrides: HTMLElement;
  copyCss: HTMLButtonElement;
  resetAll: HTMLButtonElement;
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

/** Records only an element of this tab, where the browser can (Chromium). */
async function cropToElement(track: MediaStreamTrack | undefined, element: HTMLElement): Promise<void> {
  const { CropTarget } = window as unknown as { CropTarget?: { fromElement(element: Element): Promise<unknown> } };
  const croppable = track as (MediaStreamTrack & { cropTo?: (target: unknown) => Promise<void> }) | undefined;
  if (!CropTarget || !croppable?.cropTo) return;
  // Rejects when another tab or a window was chosen, which is then recorded whole.
  await CropTarget.fromElement(element).then((target) => croppable.cropTo!(target)).catch(() => undefined);
}

interface ActiveRecording {
  recorder: MediaRecorder;
  stream: MediaStream;
  chunks: Blob[];
  timer: number;
  saved: boolean;
}

export function createLiveView(elements: LiveViewElements): LiveView {
  let client: LiveClient | null = null;
  let currentUrl: string | null = null;
  let proxyOrigin: string | null = null;
  let direct = false;
  let connected = false;
  let picking = true;
  let selection: { info: LiveElementInfo; styles: Record<string, string> } | null = null;
  let applied: LiveOverride[] = [];
  let connectTimer: number | null = null;
  const rows = new Map<string, HTMLElement>();
  let pendingCapture: ((page: unknown) => void) | null = null;
  let boxMode: { startX: number; startY: number } | null = null;
  let recording: ActiveRecording | null = null;
  let recordClock = 0;

  const setStatus = (text: string, level: Level | null = null): void => say(elements.status, text, level);

  const proxyUrlFor = (href: string): string => new URL(`api/live/proxy?url=${encodeURIComponent(href)}`, document.baseURI).href;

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

  const overriddenFor = (prop: string): LiveOverride | undefined =>
    applied.find((override) => override.prop === prop && override.selector === selection?.info.selector);

  const syncRows = (): void => {
    for (const [prop, row] of rows) {
      const override = overriddenFor(prop);
      row.querySelector(".live-clear")?.classList.toggle("hidden", !override);
      const input = row.querySelector<HTMLInputElement>("input[type=text]");
      if (input && document.activeElement !== input) input.value = override?.value ?? "";
    }
  };

  const renderOverrides = (): void => {
    elements.copyCss.disabled = applied.length === 0;
    elements.resetAll.disabled = applied.length === 0;
    elements.overrides.replaceChildren();
    if (applied.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-note";
      empty.textContent = "No changes yet - edit a style to see it here.";
      elements.overrides.appendChild(empty);
      return;
    }
    const groups = new Map<string, LiveOverride[]>();
    for (const override of applied) {
      const list = groups.get(override.selector) ?? [];
      list.push(override);
      groups.set(override.selector, list);
    }
    for (const [selector, list] of groups) {
      const group = document.createElement("div");
      group.className = "live-override-group";
      const title = document.createElement("code");
      title.className = "live-override-selector";
      title.textContent = selector;
      group.appendChild(title);
      for (const override of list) {
        const chip = document.createElement("div");
        chip.className = "live-override";
        const declaration = document.createElement("span");
        declaration.textContent = `${override.prop}: ${override.value}`;
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "live-clear";
        remove.textContent = "×";
        remove.title = "Remove this change";
        remove.addEventListener("click", () => client?.clearStyle(override.prop, override.selector));
        chip.append(declaration, remove);
        group.appendChild(chip);
      }
      elements.overrides.appendChild(group);
    }
  };

  const styleRow = (prop: string, label: string, kind: string | undefined, computed: string): HTMLElement => {
    const override = overriddenFor(prop);
    const row = document.createElement("div");
    row.className = "live-row";
    row.dataset.prop = prop;
    const name = document.createElement("label");
    name.textContent = label;
    const input = document.createElement("input");
    input.type = "text";
    input.spellcheck = false;
    input.value = override?.value ?? "";
    input.placeholder = computed || "auto";
    input.addEventListener("input", () => client?.applyStyle(prop, input.value));
    row.append(name, input);
    if (kind === "color") {
      const swatch = document.createElement("input");
      swatch.type = "color";
      swatch.value = toHexColor(override?.value ?? computed) ?? "#000000";
      swatch.addEventListener("input", () => {
        input.value = swatch.value;
        client?.applyStyle(prop, swatch.value);
      });
      row.appendChild(swatch);
    }
    const clear = document.createElement("button");
    clear.type = "button";
    clear.className = "live-clear";
    clear.textContent = "×";
    clear.title = `Clear ${prop}`;
    clear.classList.toggle("hidden", !override);
    clear.addEventListener("click", () => client?.clearStyle(prop, selection?.info.selector));
    row.appendChild(clear);
    return row;
  };

  const renderSelection = (): void => {
    elements.controls.replaceChildren();
    rows.clear();
    if (!selection) {
      elements.selection.textContent = "Click an element in the page to edit it.";
      return;
    }
    const { info, styles } = selection;
    elements.selection.replaceChildren();
    const head = document.createElement("div");
    head.className = "live-element";
    const tag = document.createElement("strong");
    tag.textContent = `<${info.tag}${info.id ? `#${info.id}` : ""}${info.classes.map((name) => `.${name}`).join("")}>`;
    const meta = document.createElement("span");
    meta.className = "live-element-meta";
    meta.textContent = `${Math.round(info.rect.w)} × ${Math.round(info.rect.h)}`;
    head.append(tag, meta);
    const path = document.createElement("code");
    path.className = "live-selector";
    path.textContent = info.selector;
    path.title = info.text;
    elements.selection.append(head, path);

    for (const group of LIVE_STYLE_GROUPS) {
      const title = document.createElement("div");
      title.className = "live-group-title";
      title.textContent = group.title;
      elements.controls.appendChild(title);
      for (const prop of group.props) {
        const row = styleRow(prop.prop, prop.label, prop.kind, styles[prop.prop] ?? "");
        rows.set(prop.prop, row);
        elements.controls.appendChild(row);
      }
    }

    const custom = document.createElement("form");
    custom.className = "live-custom";
    const propInput = document.createElement("input");
    propInput.type = "text";
    propInput.placeholder = "property";
    propInput.spellcheck = false;
    propInput.setAttribute("aria-label", "CSS property");
    const valueInput = document.createElement("input");
    valueInput.type = "text";
    valueInput.placeholder = "value";
    valueInput.spellcheck = false;
    valueInput.setAttribute("aria-label", "CSS value");
    const add = document.createElement("button");
    add.type = "submit";
    add.className = "ghost-btn";
    add.textContent = "Set";
    custom.addEventListener("submit", (event) => {
      event.preventDefault();
      const prop = propInput.value.trim();
      if (!prop) return;
      client?.applyStyle(prop, valueInput.value.trim());
      propInput.value = "";
      valueInput.value = "";
    });
    custom.append(propInput, valueInput, add);
    elements.controls.appendChild(custom);
  };

  const setCaptureControls = (enabled: boolean): void => {
    elements.capture.disabled = !enabled;
    elements.captureFull.disabled = !enabled || recording !== null;
    elements.captureBox.disabled = !enabled || recording !== null;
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
    setStatus(via === "direct" ? "connected" : "connected via bridge", "success");
    elements.hint.classList.add("hidden");
    client?.pick(picking);
    client?.dots(elements.dots.checked);
  };

  const handlers: LiveClientHandlers = {
    onReady: markReady,
    onSelect: (info, styles, overrides) => {
      applied = overrides;
      selection = info ? { info, styles } : null;
      renderSelection();
      renderOverrides();
    },
    onOverrides: (overrides) => {
      applied = overrides;
      syncRows();
      renderOverrides();
    },
    onCapture: (page) =>
      void loadPictures(page, readPicture).then(() => {
        const action = pendingCapture ?? elements.captured;
        pendingCapture = null;
        action(page);
      }),
  };

  const showBridgeHint = (): void => {
    const scriptUrl = new URL("api/live/bridge.js", document.baseURI).href;
    const snippet = `<script src="${scriptUrl}" data-slate-origin="${location.origin}"></script>`;
    elements.hint.replaceChildren();
    const title = document.createElement("div");
    title.className = "live-hint-title";
    title.textContent = "This page is on another origin";
    const note = document.createElement("div");
    note.textContent = "Add the bridge script to the project (or any page you want to edit), then open it again:";
    const code = document.createElement("code");
    code.className = "live-snippet";
    code.textContent = snippet;
    const actions = document.createElement("div");
    actions.className = "live-hint-actions";
    const copy = document.createElement("button");
    copy.type = "button";
    copy.className = "ghost-btn";
    copy.textContent = "Copy script";
    copy.addEventListener("click", () => elements.copy(snippet, "bridge script"));
    const warning = document.createElement("span");
    warning.className = "hint";
    warning.textContent = "If the page stays blank it may refuse to be embedded (X-Frame-Options).";
    actions.append(copy, warning);
    elements.hint.append(title, note, code, actions);
    elements.hint.classList.remove("hidden");
  };

  const requestCapture = (action: (page: unknown) => void): void => {
    if (!client) return;
    pendingCapture = action;
    client.capture();
  };

  const cancelBox = (): void => {
    boxMode = null;
    elements.boxOverlay.classList.add("hidden");
    elements.boxSelection.classList.add("hidden");
    elements.boxOverlay.style.cursor = "";
  };

  const startBoxMode = (): void => {
    setCaptureOpen(false);
    boxMode = null;
    elements.boxOverlay.classList.remove("hidden");
    elements.boxSelection.classList.add("hidden");
    elements.boxOverlay.style.cursor = "crosshair";
    setStatus("Drag a box over the page to capture it");
  };

  const boxPoint = (event: PointerEvent): { x: number; y: number } => {
    const rect = elements.boxOverlay.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  elements.boxOverlay.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const point = boxPoint(event);
    boxMode = { startX: point.x, startY: point.y };
    elements.boxOverlay.setPointerCapture?.(event.pointerId);
    Object.assign(elements.boxSelection.style, { left: `${point.x}px`, top: `${point.y}px`, width: "0px", height: "0px" });
    elements.boxSelection.classList.remove("hidden");
  });
  elements.boxOverlay.addEventListener("pointermove", (event) => {
    if (!boxMode) return;
    const point = boxPoint(event);
    const left = Math.min(boxMode.startX, point.x);
    const top = Math.min(boxMode.startY, point.y);
    const width = Math.abs(point.x - boxMode.startX);
    const height = Math.abs(point.y - boxMode.startY);
    Object.assign(elements.boxSelection.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
  });
  const finishBox = (event: PointerEvent): void => {
    if (!boxMode) return;
    const point = boxPoint(event);
    const start = boxMode;
    const left = Math.min(start.startX, point.x);
    const top = Math.min(start.startY, point.y);
    const width = Math.abs(point.x - start.startX);
    const height = Math.abs(point.y - start.startY);
    cancelBox();
    if (width < 4 || height < 4) {
      setStatus("The capture box was too small");
      return;
    }
    setStatus("Capturing the box…");
    requestCapture((page) => {
      setStatus(connected ? "connected" : "");
      const { scrollX, scrollY } = scrollOf(page);
      elements.screenshot(page, { x: left + scrollX, y: top + scrollY, w: width, h: height });
    });
  };
  elements.boxOverlay.addEventListener("pointerup", finishBox);
  elements.boxOverlay.addEventListener("pointercancel", cancelBox);

  const formatClock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  const updateRecordingUi = (): void => {
    elements.record.textContent = recording ? "Stop video recording" : "Record video";
    elements.captureFull.disabled = !connected || recording !== null;
    elements.captureBox.disabled = !connected || recording !== null;
    elements.recording.classList.toggle("hidden", !recording);
    if (recording) elements.recording.textContent = `Stop ${formatClock(Math.floor((Date.now() - recordClock) / 1000))}`;
  };

  const stopRecording = (save = true): void => {
    const active = recording;
    if (!active) return;
    recording = null;
    window.clearInterval(active.timer);
    active.recorder.stop();
    active.saved = save;
    window.setTimeout(() => {
      for (const track of active.stream.getTracks()) track.stop();
    }, 0);
    elements.recording.classList.add("hidden");
    elements.record.textContent = "Record video";
    updateRecordingUi();
  };

  const startRecording = async (): Promise<void> => {
    setCaptureOpen(false);
    if (recording) {
      stopRecording(true);
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia || typeof MediaRecorder === "undefined") {
      setStatus("Video recording is not supported in this browser");
      return;
    }
    setStatus("Share this tab to record the page…");
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: false, preferCurrentTab: true } as DisplayMediaStreamOptions);
      await cropToElement(stream.getVideoTracks()[0], elements.frame.parentElement!);
      const types = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];
      const mimeType = types.find((type) => MediaRecorder.isTypeSupported?.(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      recordClock = Date.now();
      const active: ActiveRecording = {
        recorder,
        stream,
        chunks,
        timer: window.setInterval(updateRecordingUi, 500),
        saved: true,
      };
      recording = active;
      recorder.addEventListener("dataavailable", (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      });
      recorder.addEventListener("stop", () => {
        const blob = new Blob(chunks, { type: recorder.mimeType || "video/webm" });
        if (active.saved && blob.size > 0) {
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = `${(document.title || "live").replace(/\s*-\s*Slate$/, "").replace(/[^\w.-]+/g, "-")}-recording.webm`;
          link.click();
          URL.revokeObjectURL(url);
          setStatus("Recording saved");
        }
      });
      stream.getVideoTracks()[0]?.addEventListener("ended", () => stopRecording(true));
      if (elements.dots.checked) client?.dots(true);
      // Picking would take the clicks away from the page.
      setPicking(false);
      recorder.start(1000);
      updateRecordingUi();
      setStatus("Recording the page");
    } catch (error) {
      recording = null;
      setStatus(error instanceof Error && error.name === "NotAllowedError" ? "Recording cancelled" : "Could not start recording");
      updateRecordingUi();
    }
  };

  elements.captureMenu.addEventListener("click", () => {
    setCaptureOpen(elements.capturePopover.classList.contains("hidden"));
  });
  document.addEventListener("pointerdown", (event) => {
    const target = event.target as Node;
    if (!elements.capturePopover.classList.contains("hidden") && !elements.capturePopover.contains(target) && !elements.captureMenu.contains(target)) setCaptureOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (boxMode || !elements.boxOverlay.classList.contains("hidden")) {
      cancelBox();
      setStatus(connected ? "connected" : "");
    } else if (!elements.capturePopover.classList.contains("hidden")) {
      setCaptureOpen(false);
      elements.captureMenu.focus();
    }
  });
  elements.captureFull.addEventListener("click", () => {
    setCaptureOpen(false);
    setStatus("Capturing the page…");
    requestCapture((page) => {
      setStatus(connected ? "connected" : "");
      elements.screenshot(page, null);
    });
  });
  elements.captureBox.addEventListener("click", startBoxMode);
  elements.record.addEventListener("click", () => void startRecording());
  elements.recording.addEventListener("click", () => stopRecording(true));
  elements.dots.addEventListener("change", () => {
    if (client && connected) client.dots(elements.dots.checked);
  });

  const teardown = (): void => {
    if (recording) void stopRecording(false);
    cancelBox();
    client?.dots(false);
    client?.destroy();
    client = null;
    connected = false;
    pendingCapture = null;
    setCaptureControls(false);
    selection = null;
    applied = [];
    rows.clear();
    if (connectTimer !== null) {
      window.clearTimeout(connectTimer);
      connectTimer = null;
    }
    elements.controls.replaceChildren();
    elements.overrides.replaceChildren();
    elements.selection.textContent = "Click an element in the page to edit it.";
    elements.copyCss.disabled = true;
    elements.resetAll.disabled = true;
  };

  const open = (raw: string): void => {
    const url = normalizeLiveUrl(raw);
    if (!url) {
      setStatus("Enter an http(s) URL", "warning");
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
    setStatus(direct ? "local · opening…" : "opening…");
    elements.loading.replaceChildren(skeleton("web-page", `Loading ${target.host}…`));
    elements.loading.classList.remove("hidden");
    elements.frame.src = direct ? proxyUrlFor(url) : url;
  };

  const connect = (): void => {
    if (!currentUrl) return;
    elements.loading.classList.add("hidden");
    if (direct) {
      const win = elements.frame.contentWindow;
      try {
        const doc = win?.document;
        if (!win || !doc || !doc.body) throw new Error("no document");
        if (doc.body.dataset.slateLiveError) {
          setStatus("could not reach the page - is the dev server running?", "error");
          return;
        }
        client?.destroy();
        client = createDirectClient(win, handlers, (href) => {
          try {
            if (new URL(href).origin !== proxyOrigin) return null;
            return proxyUrlFor(href);
          } catch {
            return null;
          }
        });
        markReady("direct");
        return;
      } catch {
        // The page navigated somewhere the editor cannot reach - try the bridge.
      }
    }
    client?.destroy();
    client = createBridgeClient(elements.frame, window, handlers);
    showBridgeHint();
    setStatus("waiting for the bridge…");
    if (connectTimer !== null) window.clearTimeout(connectTimer);
    connectTimer = window.setTimeout(() => {
      if (!connected) setStatus("not connected - add the bridge script", "warning");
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
    if (currentUrl) open(currentUrl);
  });
  elements.capture.addEventListener("click", () => requestCapture(elements.captured));
  elements.pick.addEventListener("click", () => setPicking(!picking));
  elements.copyCss.addEventListener("click", () => elements.copy(overridesToCss(applied), "CSS"));
  elements.resetAll.addEventListener("click", () => client?.reset());

  const saved = storedLiveUrl();
  if (saved) elements.url.value = saved;
  setPicking(true);
  setCaptureControls(false);

  return {
    open,
    show(): void {
      if (!elements.url.value) elements.url.focus();
    },
  };
}
