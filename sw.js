// Keeps the editor usable without its server or a network, and shows what the
// page wants to tell while nobody looks at it. The page itself always comes
// from the server when that answers, so an update is there on the next load.

const PAGE_CACHE = "slate-page-1";
const ICON_CACHE = "slate-icons-1";
const MAX_ICON_ANSWERS = 300;
const ICON_API = "https://api.iconify.design";

const base = new URL(self.registration.scope).pathname;
/** Projects, agents and sign-ins must never be answered from a cache. */
const isPageFile = (path) =>
  /^(?:|index\.html|app\.js|styles\.css|manifest\.webmanifest|favicon\.svg|(?:fonts|icons|samples)\/[^/]+|api\/docs(?:\/[\w-]+)?)$/.test(path);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGE_CACHE)
      .then((cache) => cache.addAll(["./", "./app.js", "./styles.css"].map((path) => new Request(path, { cache: "no-cache" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((name) => name.startsWith("slate-") && name !== PAGE_CACHE && name !== ICON_CACHE).map((name) => caches.delete(name))),
      )
      .then(() => self.clients.claim()),
  );
});

async function store(name, key, response) {
  if (!response.ok) return;
  const cache = await caches.open(name);
  await cache.put(key, response);
  if (name !== ICON_CACHE) return;
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_ICON_ANSWERS)).map((old) => cache.delete(old)));
}

async function serverFirst(event, key) {
  try {
    const response = await fetch(event.request);
    event.waitUntil(store(PAGE_CACHE, key, response.clone()));
    return response;
  } catch (error) {
    const kept = await caches.match(key);
    if (kept) return kept;
    throw error;
  }
}

/** For data that hardly ever changes: what is kept now, a newer one for the next time. */
async function keptFirst(event, name) {
  const kept = await caches.match(event.request);
  const fresh = fetch(event.request).then((response) => {
    event.waitUntil(store(name, event.request, response.clone()));
    return response;
  });
  if (!kept) return fresh;
  event.waitUntil(fresh.catch(() => {}));
  return kept;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  // Pages in frames are the live apps being edited, not the editor.
  if (request.method !== "GET" || request.destination === "iframe" || request.destination === "frame") return;
  const url = new URL(request.url);
  if (url.origin === ICON_API) {
    event.respondWith(keptFirst(event, ICON_CACHE));
    return;
  }
  if (url.origin !== self.location.origin || !url.pathname.startsWith(base)) return;
  const path = url.pathname.slice(base.length);
  if (path.startsWith("data/")) event.respondWith(keptFirst(event, PAGE_CACHE));
  else if (isPageFile(path))
    event.respondWith(serverFirst(event, path === "index.html" ? new URL("./", self.registration.scope).href : url.origin + url.pathname));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const wanted = windows.find((client) => client.id === event.notification.data?.client) ?? windows.find((client) => client.frameType !== "nested");
      return wanted ? wanted.focus() : self.clients.openWindow("./");
    }),
  );
});
