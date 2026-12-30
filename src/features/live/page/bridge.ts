// The in-page half of the Live tab: hover and selection overlays, click
// picking, and style overrides on the picked element. The editor installs it
// directly on same-origin pages; /api/live/bridge.js installs it on other
// origins, where it talks to the editor over postMessage.

import {
  isLiveCommand,
  isLoopbackHostname,
  LIVE_CHANNEL,
  LIVE_STYLE_PROPS,
  type LiveCommand,
  type LiveElementInfo,
  type LiveEvent,
  type LiveOverride,
  type PageCapture,
} from "../../../shared/live-protocol.ts";
import { capturePage } from "./capture/capture-page.ts";
import { withWholePage } from "./capture/whole-page.ts";
import { createDots } from "./dots.ts";
import { listen } from "./listen.ts";
import { createOutline } from "./outline.ts";
import { selectorFor } from "./selector.ts";
import { StyleChanges } from "./style-changes.ts";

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
  /** Measures the page as it is shown now; a whole one with what it scrolls inside its window, where the frame can be reached. */
  capture(isWhole?: boolean): PageCapture;
  /** Shows animated press, hold and key markers over the page. */
  dots(enabled: boolean): void;
  selected(): Element | null;
  update(options: LiveBridgeOptions): void;
  destroy(): void;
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

function stylesOf(win: Window, element: Element): Record<string, string> {
  const computed = win.getComputedStyle(element);
  return Object.fromEntries(LIVE_STYLE_PROPS.map((prop) => [prop, computed.getPropertyValue(prop)]));
}

/** The address a click leads to within the view; null when the browser follows the link as usual, or there is none. */
function proxiedLink(event: MouseEvent, linkProxy: LiveBridgeOptions["linkProxy"]): string | null {
  if (!linkProxy || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!anchor || (anchor.target && anchor.target !== "_self")) return null;
  return linkProxy(anchor.href);
}

/**
 * Makes the page editable in place. Returns the same bridge for a window that
 * already has one, so a duplicated script tag cannot install twice.
 */
export function installLiveBridge(win: BridgeWindow, options: LiveBridgeOptions = {}): LiveBridge {
  if (win.__slateLiveBridge) {
    win.__slateLiveBridge.update(options);
    return win.__slateLiveBridge;
  }

  const doc = win.document;
  const changes = new StyleChanges();
  const hovered = createOutline(doc, "#4F6BF0");
  const picked = createOutline(doc, "#E8590C");
  const isOverlay = (element: Element): boolean => element === hovered.box || element === picked.box || dots.contains(element);
  const dots = createDots(win, isOverlay);
  let handlers = options.handlers ?? {};
  let { linkProxy } = options;
  let isPicking = false;
  let selected: Element | null = null;

  // Events go to the local handlers and, when the served script is embedded, to the parent window.
  const canPost = options.parent === true && win.parent !== win;
  const send = (event: LiveEvent): void => {
    if (canPost) win.parent.postMessage(event, options.allowedParentOrigin ?? "*");
  };

  const placePicked = (): void => picked.show(selected);

  const select = (element: Element): void => {
    selected = element;
    placePicked();
    const info = describe(element);
    const styles = stylesOf(win, element);
    const overrides = changes.list();
    handlers.onSelect?.(info, styles, overrides);
    send({ channel: LIVE_CHANNEL, type: "selected", info, styles, overrides });
  };

  const changed = (): void => {
    placePicked();
    const overrides = changes.list();
    handlers.onOverrides?.(overrides);
    send({ channel: LIVE_CHANNEL, type: "overrides", overrides });
  };

  const onHover = (event: Event): void => {
    const target = event.target as Element | null;
    if (isPicking && target && !isOverlay(target)) hovered.show(target);
  };

  const onLeave = (): void => {
    if (isPicking) hovered.show(null);
  };

  const onClick = (event: MouseEvent): void => {
    const target = event.target as Element | null;
    if (isPicking && target) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      if (!isOverlay(target)) select(target);
      return;
    }
    const address = proxiedLink(event, linkProxy);
    if (!address) return;
    event.preventDefault();
    win.location.href = address;
  };

  const obey = (command: LiveCommand): void => {
    switch (command.type) {
      case "hello":
        return send({ channel: LIVE_CHANNEL, type: "ready" });
      case "pick":
        return bridge.pick(command.enabled);
      case "style":
        return bridge.applyStyle(command.prop, command.value);
      case "clear":
        return bridge.clearStyle(command.prop, command.selector);
      case "reset":
        return bridge.reset();
      case "capture":
        return send({ channel: LIVE_CHANNEL, type: "captured", page: bridge.capture() });
      case "dots":
        return bridge.dots(command.enabled);
    }
  };

  const onMessage = (event: MessageEvent): void => {
    if (event.source !== win.parent || !isAllowedBridgeParent(event.origin, options.allowedParentOrigin)) return;
    if (isLiveCommand(event.data)) obey(event.data);
  };

  const listeners = [
    listen(doc, "pointerover", onHover, true),
    listen(doc, "pointerleave", onLeave, true),
    listen(doc, "click", onClick, true),
    listen(win, "resize", placePicked),
    listen(doc, "scroll", placePicked, true),
    ...(canPost ? [listen(win, "message", onMessage)] : []),
  ];

  const bridge: LiveBridge = {
    pick(enabled) {
      isPicking = enabled;
      if (!enabled) hovered.show(null);
      doc.documentElement.style.cursor = enabled ? "crosshair" : "";
    },
    applyStyle(prop, value) {
      if (selected && changes.apply(selected, prop, value)) changed();
    },
    clearStyle(prop, selector) {
      changes.clear(prop, selector);
      changed();
    },
    reset() {
      changes.reset();
      changed();
    },
    overrides: () => changes.list(),
    capture: (isWhole = true) => (isWhole ? withWholePage(win, () => capturePage(win, isOverlay)) : capturePage(win, isOverlay)),
    dots: (enabled) => dots.show(enabled),
    selected: () => selected,
    update(next) {
      if (next.handlers) handlers = next.handlers;
      if (next.linkProxy) linkProxy = next.linkProxy;
    },
    destroy() {
      for (const end of listeners) end();
      dots.destroy();
      hovered.box.remove();
      picked.box.remove();
      delete win.__slateLiveBridge;
    },
  };
  win.__slateLiveBridge = bridge;
  send({ channel: LIVE_CHANNEL, type: "ready" });
  return bridge;
}
