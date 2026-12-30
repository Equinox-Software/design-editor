// Opens a page in the frame and connects to it: straight into a local app,
// which comes through the proxy, or over the bridge script of any other page.

import { isLoopbackHostname } from "../../shared/live-protocol.ts";
import { createBridgeClient, createDirectClient, type LiveClient, type LiveClientHandlers } from "./live-client.ts";
import { createLiveProxy, type LiveProxy } from "./live-proxy.ts";

/** A page that loaded the bridge script answers within this time. */
const BRIDGE_TIMEOUT = 900;

export interface ConnectionHooks extends LiveClientHandlers {
  /** Runs when the frame has loaded, before the page is reached. */
  loaded(): void;
  /** The app does not answer. */
  unreachable(): void;
  /** Runs while the bridge script of the page is waited for. */
  waiting(): void;
  /** The page has no bridge script; `isLocal` when the app left for another address. */
  missing(isLocal: boolean): void;
}

export interface Connection {
  /** What drives the page; null before there is one. */
  readonly client: LiveClient | null;
  readonly isConnected: boolean;
  /** Whether a page was opened. */
  readonly isOpen: boolean;
  /** The address to open again to see the shown page. */
  readonly url: string | null;
  /** Returns whether it is an app on this computer. */
  open(url: string): boolean;
  close(): void;
  readPicture(address: string): Promise<string | null>;
}

export function createConnection(frame: HTMLIFrameElement, hooks: ConnectionHooks): Connection {
  let client: LiveClient | null = null;
  let isConnected = false;
  let opened: { url: string; isLocal: boolean; proxy: LiveProxy } | null = null;
  let timer: number | undefined;

  const shownUrl = (): string | null => (opened?.isLocal && isConnected ? opened.proxy.originalUrl(frame.contentWindow) : null);

  const close = (): void => {
    window.clearTimeout(timer);
    client?.destroy();
    client = null;
    isConnected = false;
  };

  const handlers: LiveClientHandlers = {
    onReady(via) {
      isConnected = true;
      window.clearTimeout(timer);
      hooks.onReady(via);
    },
    onSelect: (info, styles, overrides) => hooks.onSelect(info, styles, overrides),
    onOverrides: (overrides) => hooks.onOverrides(overrides),
    onCapture: (page) => hooks.onCapture(page),
  };

  /** The document of a page from the proxy; null when the page went where the editor cannot reach. */
  const reachDocument = (): Document | null => {
    try {
      const doc = frame.contentWindow?.document;
      return doc?.body ? doc : null;
    } catch {
      return null;
    }
  };

  /** Returns whether the page needs no bridge script. */
  const connectDirectly = (proxy: LiveProxy): boolean => {
    const doc = reachDocument();
    if (!doc) return false;
    if (doc.body.dataset.slateLiveError) {
      hooks.unreachable();
      return true;
    }
    try {
      client?.destroy();
      client = createDirectClient(frame.contentWindow!, handlers, proxy.urlFor, shownUrl);
      handlers.onReady("direct");
      return true;
    } catch {
      return false;
    }
  };

  const connect = (): void => {
    if (!opened) return;
    const { isLocal, proxy } = opened;
    isConnected = false;
    hooks.loaded();
    if (isLocal && connectDirectly(proxy)) return;
    client?.destroy();
    client = createBridgeClient(frame, window, handlers);
    hooks.waiting();
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (!isConnected) hooks.missing(isLocal);
    }, BRIDGE_TIMEOUT);
  };

  frame.addEventListener("load", connect);

  return {
    get client() {
      return client;
    },
    get isConnected() {
      return isConnected;
    },
    get isOpen() {
      return opened !== null;
    },
    get url() {
      return shownUrl() ?? opened?.url ?? null;
    },
    open(url) {
      close();
      const { hostname, origin } = new URL(url);
      const isLocal = isLoopbackHostname(hostname);
      const proxy = createLiveProxy(origin);
      opened = { url, isLocal, proxy };
      frame.src = (isLocal && proxy.urlFor(url)) || url;
      return isLocal;
    },
    close,
    readPicture: async (address) => opened?.proxy.readPicture(address) ?? null,
  };
}
