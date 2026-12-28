// The in-page half of the Live tab: hover and selection overlays, click
// picking, and style overrides on the picked element. The editor installs it
// directly on same-origin pages; /api/live/bridge.js installs it on other
// origins, where it talks to the editor over postMessage.

import {
  LIVE_CHANNEL,
  LIVE_STYLE_PROPS,
  isLiveCommand,
  isLoopbackHostname,
  type LiveCommand,
  type LiveElementInfo,
  type LiveEvent,
  type LiveOverride,
} from "./live-protocol.ts";

import { capturePage, type PageCapture } from "./live-capture.ts";

export interface LiveBridgeHandlers {
  onSelect?(info: LiveElementInfo | null, styles: Record<string, string>, overrides: LiveOverride[]): void;
  onOverrides?(overrides: LiveOverride[]): void;
}

export interface LiveBridgeOptions {
  handlers?: LiveBridgeHandlers;
  /** Talk to the parent window over postMessage - set by the served bridge script. */
  parent?: boolean;
  /** The only parent origin allowed to drive the bridge; loopback parents by default. */
  allowedParentOrigin?: string | null;
  /** Maps a link of the page onto the embedded view's URL, keeping navigation local. */
  linkProxy?: (href: string) => string | null;
}

export interface LiveBridge {
  pick(enabled: boolean): void;
  applyStyle(prop: string, value: string): void;
  clearStyle(prop: string, selector?: string): void;
  reset(): void;
  overrides(): LiveOverride[];
  /** Measures the page as it is shown now. */
  capture(): PageCapture;
  /** Shows animated press, hold and key markers over the page. */
  dots(enabled: boolean): void;
  selected(): Element | null;
  update(options: LiveBridgeOptions): void;
  destroy(): void;
}

interface Change {
  value: string;
  original: string;
  originalPriority: string;
}

interface BridgeWindow extends Window {
  __slateLiveBridge?: LiveBridge;
}

/** Whether a bridge may obey commands from this parent origin. */
export function isAllowedBridgeParent(origin: string, configured?: string | null): boolean {
  if (configured) return origin === configured;
  try {
    const url = new URL(origin);
    return (url.protocol === "http:" || url.protocol === "https:") && isLoopbackHostname(url.hostname);
  } catch {
    return false;
  }
}

function cssIdent(value: string): string {
  return value.replace(/[^\w-]/g, (char) => `\\${char}`);
}

/** A short, stable CSS selector for an element - the nearest id wins, else the child path. */
export function selectorFor(element: Element): string {
  const parts: string[] = [];
  let current: Element | null = element;
  while (current && current.nodeType === 1) {
    const tag = current.tagName.toLowerCase();
    if (tag === "html") break;
    if (current.id) {
      parts.unshift(`#${cssIdent(current.id)}`);
      break;
    }
    const classes = [...current.classList]
      .filter((name) => /^[A-Za-z_][\w-]*$/.test(name))
      .slice(0, 2)
      .map((name) => `.${name}`)
      .join("");
    let part = `${tag}${classes}`;
    const parent: Element | null = current.parentElement;
    if (parent) {
      const sameTag = [...parent.children].filter((child) => child.tagName === current!.tagName);
      if (sameTag.length > 1) part += `:nth-of-type(${sameTag.indexOf(current) + 1})`;
    }
    parts.unshift(part);
    if (tag === "body") break;
    current = parent;
  }
  return parts.join(" > ");
}

function describe(element: Element): LiveElementInfo {
  const rect = element.getBoundingClientRect();
  return {
    tag: element.tagName.toLowerCase(),
    id: element.id,
    classes: [...element.classList],
    text: (element.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 80),
    selector: selectorFor(element),
    rect: { x: rect.left, y: rect.top, w: rect.width, h: rect.height },
  };
}

/**
 * Makes the page editable in place. Returns the same bridge for a window that
 * already has one, so a duplicated script tag cannot install twice.
 */
export function installLiveBridge(win: Window, options: LiveBridgeOptions = {}): LiveBridge {
  const existing = (win as BridgeWindow).__slateLiveBridge;
  if (existing) {
    existing.update(options);
    return existing;
  }

  const doc = win.document;
  let handlers = options.handlers ?? {};
  let linkProxy = options.linkProxy;
  const changes = new Map<Element, Map<string, Change>>();
  let picking = false;
  let selected: Element | null = null;
  let dotsOn = false;
  let dotsLayer: HTMLElement | null = null;
  let dotsStyle: HTMLStyleElement | null = null;
  const holds = new Map<number, { dot: HTMLElement; timer: number }>();
  const heldKeys = new Map<string, HTMLElement>();
  let pointer = { x: 0, y: 0 };

  const overlay = (color: string): HTMLElement => {
    const box = doc.createElement("div");
    Object.assign(box.style, {
      position: "fixed",
      pointerEvents: "none",
      zIndex: "2147483647",
      boxSizing: "border-box",
      display: "none",
      border: `2px solid ${color}`,
      background: "transparent",
    });
    (doc.documentElement ?? doc.body).appendChild(box);
    return box;
  };
  const hoverBox = overlay("#4F6BF0");
  const selectBox = overlay("#E8590C");

  const place = (box: HTMLElement, element: Element | null): void => {
    if (!element) {
      box.style.display = "none";
      return;
    }
    const rect = element.getBoundingClientRect();
    box.style.display = "block";
    box.style.left = `${rect.left}px`;
    box.style.top = `${rect.top}px`;
    box.style.width = `${rect.width}px`;
    box.style.height = `${rect.height}px`;
  };

  const isOverlay = (element: Element): boolean => element === hoverBox || element === selectBox || element === dotsLayer || Boolean(dotsLayer?.contains(element));

  // The served bridge script is driven by the editor in the parent window;
  // direct installs call the methods below instead. Events go to the local
  // handlers and, when embedded, to the parent.
  const canPost = options.parent === true && win.parent !== win;
  const targetOrigin = options.allowedParentOrigin ?? "*";
  const send = (event: LiveEvent): void => {
    if (canPost) win.parent.postMessage(event, targetOrigin);
  };
  const emitSelect = (info: LiveElementInfo | null, styles: Record<string, string>, list: LiveOverride[]): void => {
    handlers.onSelect?.(info, styles, list);
    send({ channel: LIVE_CHANNEL, type: "selected", info, styles, overrides: list });
  };
  const emitOverrides = (list: LiveOverride[]): void => {
    handlers.onOverrides?.(list);
    send({ channel: LIVE_CHANNEL, type: "overrides", overrides: list });
  };

  const overrides = (): LiveOverride[] => {
    const list: LiveOverride[] = [];
    for (const [element, props] of changes) {
      const selector = selectorFor(element);
      for (const [prop, change] of props) list.push({ selector, prop, value: change.value });
    }
    return list;
  };

  const restore = (element: Element, prop: string, change: Change): void => {
    const style = (element as HTMLElement).style;
    if (!style) return;
    if (change.original) style.setProperty(prop, change.original, change.originalPriority);
    else style.removeProperty(prop);
  };

  const select = (element: Element | null): void => {
    selected = element;
    place(selectBox, element);
    if (!element) {
      emitSelect(null, {}, overrides());
      return;
    }
    const styles: Record<string, string> = {};
    const computed = win.getComputedStyle(element);
    for (const prop of LIVE_STYLE_PROPS) styles[prop] = computed.getPropertyValue(prop);
    emitSelect(describe(element), styles, overrides());
  };

  const applyStyle = (prop: string, value: string): void => {
    if (!selected) return;
    const style = (selected as HTMLElement).style;
    if (!style) return;
    let props = changes.get(selected);
    if (!props) {
      props = new Map();
      changes.set(selected, props);
    }
    const existing = props.get(prop);
    if (!existing) {
      props.set(prop, { value, original: style.getPropertyValue(prop), originalPriority: style.getPropertyPriority(prop) });
    } else {
      existing.value = value;
    }
    if (value.trim() === "") {
      restore(selected, prop, props.get(prop)!);
      props.delete(prop);
      if (props.size === 0) changes.delete(selected);
    } else {
      style.setProperty(prop, value, "important");
    }
    emitOverrides(overrides());
  };

  const clearStyle = (prop: string, selector?: string): void => {
    for (const [element, props] of [...changes]) {
      if (selector !== undefined && selectorFor(element) !== selector) continue;
      const change = props.get(prop);
      if (!change) continue;
      restore(element, prop, change);
      props.delete(prop);
      if (props.size === 0) changes.delete(element);
    }
    emitOverrides(overrides());
  };

  const reset = (): void => {
    for (const [element, props] of changes) {
      for (const [prop, change] of props) restore(element, prop, change);
    }
    changes.clear();
    emitOverrides([]);
  };

  const DOTS_CSS = `
@keyframes slate-dot-ripple { 0% { transform: translate(-50%, -50%) scale(.55); opacity: .9; } 100% { transform: translate(-50%, -50%) scale(2.2); opacity: 0; } }
@keyframes slate-dot-hold { 0% { transform: translate(-50%, -50%) scale(.8); opacity: .9; } 100% { transform: translate(-50%, -50%) scale(1.55); opacity: .35; } }
@keyframes slate-dot-fade { 0% { transform: translate(-50%, -50%) scale(1.55); opacity: .35; } 100% { transform: translate(-50%, -50%) scale(2.4); opacity: 0; } }
@keyframes slate-key-fade { 0% { opacity: 1; transform: translate(-50%, -50%) scale(1); } 100% { opacity: 0; transform: translate(-50%, -50%) scale(.88); } }
.slate-interaction-layer { position: fixed; inset: 0; z-index: 2147483646; pointer-events: none; overflow: hidden; }
.slate-press { position: absolute; width: 28px; height: 28px; border-radius: 50%; background: rgba(79, 107, 240, .42); border: 2px solid #fff; box-shadow: 0 0 0 2px rgba(79, 107, 240, .75); transform: translate(-50%, -50%); animation: slate-dot-ripple .55s ease-out forwards; }
.slate-press.holding { animation: slate-dot-hold .7s ease-in-out infinite alternate; }
.slate-press.release { animation: slate-dot-fade .4s ease-out forwards; }
.slate-key { position: absolute; padding: 4px 9px; border-radius: 7px; background: #1f2329; color: #fff; border: 1px solid rgba(255, 255, 255, .25); box-shadow: 0 3px 10px rgba(0, 0, 0, .25); font: 600 12px/1.2 ui-sans-serif, system-ui, sans-serif; white-space: nowrap; transform: translate(-50%, -50%); animation: slate-key-fade .7s ease-out forwards; }
.slate-key.holding { animation: none; }
.slate-key.release { animation: slate-key-fade .55s ease-out forwards; }
`;

  const clearDots = (): void => {
    for (const { dot, timer } of holds.values()) {
      win.clearTimeout(timer);
      dot.remove();
    }
    holds.clear();
    for (const element of heldKeys.values()) element.remove();
    heldKeys.clear();
    dotsLayer?.replaceChildren();
  };

  const onDotsDown = (event: Event): void => {
    if (!dotsOn || !dotsLayer) return;
    const target = event.target as Element | null;
    if (target && isOverlay(target)) return;
    const pointerEvent = event as PointerEvent;
    const x = Number.isFinite(pointerEvent.clientX) ? pointerEvent.clientX : pointer.x;
    const y = Number.isFinite(pointerEvent.clientY) ? pointerEvent.clientY : pointer.y;
    pointer = { x, y };
    const dot = doc.createElement("div");
    dot.className = "slate-press";
    dot.style.left = `${x}px`;
    dot.style.top = `${y}px`;
    dotsLayer.appendChild(dot);
    const id = Number.isFinite(pointerEvent.pointerId) ? pointerEvent.pointerId : 1;
    const timer = win.setTimeout(() => dot.classList.add("holding"), 260);
    holds.set(id, { dot, timer });
  };

  const onDotsUp = (event: Event): void => {
    const pointerEvent = event as PointerEvent;
    const id = Number.isFinite(pointerEvent.pointerId) ? pointerEvent.pointerId : 1;
    const active = holds.get(id);
    if (!active) return;
    win.clearTimeout(active.timer);
    holds.delete(id);
    active.dot.classList.remove("holding");
    active.dot.classList.add("release");
    win.setTimeout(() => active.dot.remove(), 450);
  };

  const keyLabel = (event: KeyboardEvent): string => {
    const key = event.key;
    if (key === " ") return "Space";
    if (key.length === 1) return event.shiftKey ? key.toUpperCase() : key.toUpperCase();
    return key;
  };

  const onDotsKeyDown = (event: KeyboardEvent): void => {
    if (!dotsOn || !dotsLayer || event.repeat) return;
    if (heldKeys.has(event.code || event.key)) return;
    const label = doc.createElement("div");
    label.className = "slate-key holding";
    label.textContent = keyLabel(event);
    const x = pointer.x || win.innerWidth / 2;
    const y = pointer.y || win.innerHeight / 2;
    label.style.left = `${Math.min(win.innerWidth - 20, Math.max(20, x))}px`;
    label.style.top = `${Math.max(20, y - 42)}px`;
    dotsLayer.appendChild(label);
    heldKeys.set(event.code || event.key, label);
  };

  const onDotsKeyUp = (event: KeyboardEvent): void => {
    const id = event.code || event.key;
    const label = heldKeys.get(id);
    if (!label) return;
    heldKeys.delete(id);
    label.classList.remove("holding");
    label.classList.add("release");
    win.setTimeout(() => label.remove(), 600);
  };

  const onDotsMove = (event: Event): void => {
    const pointerEvent = event as PointerEvent;
    if (Number.isFinite(pointerEvent.clientX) && Number.isFinite(pointerEvent.clientY)) pointer = { x: pointerEvent.clientX, y: pointerEvent.clientY };
  };

  const ensureDots = (): void => {
    if (dotsLayer) return;
    dotsStyle = doc.createElement("style");
    dotsStyle.textContent = DOTS_CSS;
    dotsLayer = doc.createElement("div");
    dotsLayer.className = "slate-interaction-layer";
    (doc.documentElement ?? doc.body).append(dotsStyle, dotsLayer);
    doc.addEventListener("pointerdown", onDotsDown, true);
    doc.addEventListener("pointerup", onDotsUp, true);
    doc.addEventListener("pointercancel", onDotsUp, true);
    doc.addEventListener("pointermove", onDotsMove, true);
    doc.addEventListener("keydown", onDotsKeyDown, true);
    doc.addEventListener("keyup", onDotsKeyUp, true);
  };

  const dots = (enabled: boolean): void => {
    dotsOn = enabled;
    if (enabled) {
      ensureDots();
      if (dotsLayer) dotsLayer.style.display = "";
    } else {
      clearDots();
      if (dotsLayer) dotsLayer.style.display = "none";
    }
  };

  const capture = (): PageCapture => capturePage(win, isOverlay);

  const pick = (enabled: boolean): void => {
    picking = enabled;
    if (!enabled) place(hoverBox, null);
    doc.documentElement.style.cursor = enabled ? "crosshair" : "";
  };

  const onHover = (event: Event): void => {
    if (!picking) return;
    const target = event.target as Element | null;
    if (target && !isOverlay(target)) place(hoverBox, target);
  };

  const onLeave = (): void => {
    if (picking) place(hoverBox, null);
  };

  const onClick = (event: MouseEvent): void => {
    const target = event.target as Element | null;
    if (picking && target) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      if (!isOverlay(target)) select(target);
      return;
    }
    if (!linkProxy || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!anchor || (anchor.target && anchor.target !== "_self")) return;
    const proxied = linkProxy(anchor.href);
    if (!proxied) return;
    event.preventDefault();
    win.location.href = proxied;
  };

  const onReposition = (): void => place(selectBox, selected);

  doc.addEventListener("pointerover", onHover, true);
  doc.addEventListener("pointerleave", onLeave, true);
  doc.addEventListener("click", onClick, true);
  win.addEventListener("resize", onReposition);

  const onMessage = (event: MessageEvent): void => {
    if (!canPost || event.source !== win.parent) return;
    if (!isAllowedBridgeParent(event.origin, options.allowedParentOrigin)) return;
    if (!isLiveCommand(event.data)) return;
    handleCommand(event.data);
  };
  const handleCommand = (command: LiveCommand): void => {
    if (command.type === "hello") send({ channel: LIVE_CHANNEL, type: "ready" });
    else if (command.type === "pick") pick(command.enabled);
    else if (command.type === "style") applyStyle(command.prop, command.value);
    else if (command.type === "clear") clearStyle(command.prop, command.selector);
    else if (command.type === "reset") reset();
    else if (command.type === "capture") send({ channel: LIVE_CHANNEL, type: "captured", page: capture() });
    else if (command.type === "dots") dots(command.enabled);
  };
  if (canPost) win.addEventListener("message", onMessage);

  const bridge: LiveBridge = {
    pick,
    applyStyle,
    clearStyle,
    reset,
    overrides,
    capture,
    dots,
    selected: () => selected,
    update: (next: LiveBridgeOptions): void => {
      if (next.handlers) handlers = next.handlers;
      if (next.linkProxy) linkProxy = next.linkProxy;
    },
    destroy: (): void => {
      doc.removeEventListener("pointerover", onHover, true);
      doc.removeEventListener("pointerleave", onLeave, true);
      doc.removeEventListener("click", onClick, true);
      win.removeEventListener("resize", onReposition);
      if (canPost) win.removeEventListener("message", onMessage);
      clearDots();
      doc.removeEventListener("pointerdown", onDotsDown, true);
      doc.removeEventListener("pointerup", onDotsUp, true);
      doc.removeEventListener("pointercancel", onDotsUp, true);
      doc.removeEventListener("pointermove", onDotsMove, true);
      doc.removeEventListener("keydown", onDotsKeyDown, true);
      doc.removeEventListener("keyup", onDotsKeyUp, true);
      dotsStyle?.remove();
      dotsLayer?.remove();
      dotsLayer = null;
      dotsStyle = null;
      hoverBox.remove();
      selectBox.remove();
      delete (win as BridgeWindow).__slateLiveBridge;
    },
  };
  (win as BridgeWindow).__slateLiveBridge = bridge;
  if (canPost) send({ channel: LIVE_CHANNEL, type: "ready" });
  return bridge;
}
