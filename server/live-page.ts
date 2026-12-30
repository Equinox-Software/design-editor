// Runs inside a proxied page, before its own scripts.

/**
 * Lets a page at the editor's address work as if it were at its own: what it
 * shows in the address bar keeps its path, and what it asks from its server
 * gets there. The server sends this function as text, so it only uses what is
 * inside it.
 */
export function settleLivePage(origin: string, path: string, hash: string, proxy: string): void {
  const isWeb = ({ protocol }: URL): boolean => /^https?:$/.test(protocol);
  /** The address the page means; <base> already points to the app, `location` does not. */
  const meant = (url: string | URL): URL => {
    const next = new URL(url, document.baseURI);
    return isWeb(next) && next.origin === location.origin ? new URL(next.pathname + next.search + next.hash, origin) : next;
  };
  const readable = (url: string | URL): string => {
    const next = meant(url);
    return next.origin === origin ? `${location.origin}${proxy}?url=${encodeURIComponent(next.href)}` : next.href;
  };
  /** Only reading goes through the editor; the app decides about everything else itself. */
  const addressFor = (method: string, url: string | URL): string => (/^(?:get|head)$/i.test(method) ? readable(url) : meant(url).href);

  for (const name of ["pushState", "replaceState"] as const) {
    const go = history[name].bind(history);
    history[name] = (state, title, url) => {
      if (url === null || url === undefined) return go(state, title);
      const next = new URL(url, location.href);
      const isOwn = next.origin === origin || next.origin === location.origin;
      go(state, title, isOwn ? location.origin + next.pathname + next.search + next.hash : url);
    };
  }
  history.replaceState(history.state, "", path + (location.hash || hash));

  const load = window.fetch.bind(window);
  window.fetch = Object.assign((input: RequestInfo | URL, init?: RequestInit) => {
    const isRequest = input instanceof Request;
    const url = addressFor(init?.method ?? (isRequest ? input.method : "GET"), isRequest ? input.url : input);
    return load(isRequest ? new Request(url, input) : url, init);
  }, window.fetch);

  const open = XMLHttpRequest.prototype.open as (...request: unknown[]) => void;
  XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, method: string, url: string | URL, ...rest: unknown[]) {
    open.call(this, method, addressFor(method, url), ...(rest.length > 0 ? rest : [true]));
  };

  const withAddress = <T extends new (...given: never[]) => object>(Type: T, addressOf: (url: string | URL) => string): T =>
    new Proxy(Type, {
      construct: (target, [url, ...rest]: [string | URL, ...unknown[]], self) => Reflect.construct(target, [addressOf(url), ...rest], self) as object,
    });
  window.EventSource = withAddress(EventSource, readable);
  window.Worker = withAddress(Worker, readable);
  window.WebSocket = withAddress(WebSocket, (url) => {
    const next = new URL(url, document.baseURI);
    if (next.host === location.host) next.host = new URL(origin).host;
    return next.href;
  });
}
