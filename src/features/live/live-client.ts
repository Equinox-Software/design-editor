// Two ways to reach the opened page: straight into its DOM, or through the
// bridge script it loaded, over postMessage.

import { LIVE_CHANNEL, isLiveEvent, type LiveCommand, type LiveElementInfo, type LiveOverride } from "../../shared/live-protocol.ts";
import { installLiveBridge } from "./live-bridge.ts";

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
  /** Asks for the page as layers; the answer goes to `onCapture`. Not whole: only what its window shows. */
  capture(isWhole: boolean): void;
  /** Shows or hides the in-page press, hold and key markers. */
  dots(enabled: boolean): void;
  destroy(): void;
}

/** Drives the bridge installed straight into a same-origin page. */
export function createDirectClient(
  win: Window,
  handlers: LiveClientHandlers,
  linkProxy: (href: string) => string | null,
  shownUrl: () => string | null,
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
    capture: (isWhole) => handlers.onCapture?.({ ...bridge.capture(isWhole), url: shownUrl() ?? undefined }),
    dots: (enabled) => bridge.dots(enabled),
    destroy: () => {
      try {
        bridge.destroy();
      } catch {
        // The page left for another origin and took the bridge with it.
      }
    },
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
