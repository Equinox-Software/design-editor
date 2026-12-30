# Editing a running app live

The **Live** tab opens a running web app inside the editor and edits its UI in
place: pick an element, change its styles, watch the page update, then copy the
changes back as CSS. The address bar takes any `http(s)` URL - `localhost:5173`
without the scheme works too.

## Connecting

There are two ways in, and the tab picks the right one by itself:

- **Local addresses** (`localhost`, `127.0.0.1`, `[::1]`, `*.localhost`) are
  proxied through the editor server (`GET /api/live/proxy?url=...`). The page is
  served from the editor's own origin, so the tab can reach into its DOM with
  no setup at all. Only loopback hosts are proxied - the editor is not an open
  proxy - and the proxied HTML keeps its original origin for its scripts,
  styles and images through an injected `<base>` tag. What the app reads from its
  own server goes through the proxy with its cookies and headers, and its web
  sockets connect straight to it; requests that change something are sent by the
  page itself.
- **Every other origin** needs the bridge script, a classic script that lets a
  page talk to the editor over `postMessage`. Add one line to the project (or
  any page you want to edit) and reopen it:

  ```html
  <script src="http://localhost:4780/api/live/bridge.js" data-slate-origin="http://localhost:4780"></script>
  ```

  The Live tab shows exactly this snippet (with its own origin) and a Copy
  button whenever a page is not connected. `data-slate-origin` limits who may
  drive the page; without it only loopback parents are accepted.

## Editing

- **Pick** (on by default) intercepts clicks in the page so you select
  elements instead of following links; turn it off to use the app normally.
- The picked element's computed values fill the sidebar: layout, typography and
  appearance controls, plus a free-form `property`/`value` row for anything
  else.
- Every edit is applied to the element as an inline `!important` declaration,
  so it wins over the page's own CSS and shows up immediately.
- **Changes** lists every declaration per selector; `×` removes one, **Reset**
  restores all of them, **Copy CSS** puts the equivalent stylesheet on the
  clipboard - paste it into the project to keep the result.
- The overrides live in the page only; reloading drops them, so copy the CSS
  before you navigate away.

## Capturing

**To canvas** turns the page as it is now into an editable screen (layers,
texts and pictures, outer box shadows and simple `::before`/`::after` text).
Captured layers keep their DOM selector and the screen remembers its URL, so
capturing the same page again updates the matching layers in place - keeping
their ids and any layers you added by hand - instead of adding a duplicate
screen. **Capture** (the camera) offers media captures of the running app:

- **Full page screenshot** - the whole page as a PNG, from the top to the
  bottom of its content.
- **Draw box screenshot** - drag a rectangle over the page and save just that
  region as a PNG.
- **Record video** - share this tab in the browser's dialog to record only the
  page (Chrome and Edge), or pick another tab or window. The red button beside the
  menu shows the time and stops it. The recording is saved as a `.webm` video.
- **Show interaction dots** - while connected, presses and holds appear as
  animated dots and key presses as floating key labels in the page, so the
  recorded video shows what was clicked and typed. Keys typed into password and
  card fields show as `•`. The dots are left out of the screenshots and captures.

A project can remember the address of its app: `Add live app address` on the project card.

A captured page contains the data it shows. Use test data, or remove real customer names
before you save, share or export the design.

## Limits

- A page that refuses to be embedded (`X-Frame-Options: DENY`, a
  `frame-ancestors` CSP) cannot be shown in the iframe.
- An app that signs people in on another site leaves the view for it. Most of
  these sites refuse to be embedded, or only send people back to the app's own
  address, so such an app needs a way to run without that sign-in.
- The proxy strips the CSP so the editor's scripts can run.
- Scripts that a worker loads itself, and `import()` in a script that is not a
  module, look for their files at the editor's address.
- Links inside a proxied page stay in the proxy when they point at the same
  origin; forms and external links navigate away.

## Where the code lives

- `src/features/live/live.ts` - the tab: puts its parts together.
- `live-connection.ts` opens a page and connects to it, `live-proxy.ts` knows the way
  to a local app, and `live-capture-controls.ts` offers screenshots and videos.
- `live-client.ts` next to it talks to the page, `live-styles.ts` shows its
  styles, `live-box.ts` and `live-recorder.ts` take a part of it or a video.
- `src/features/live/page/` - what runs inside the page. `bridge.ts` puts the overlays,
  picking (`outline.ts`), styles (`style-changes.ts`) and dots together, and
  `bridge-entry.ts` is the served script. It imports nothing of the editor
  but `src/core/` and `src/shared/`.
- `src/features/live/page/capture/` - measures the page: `capture-page.ts` walks
  through its elements, with a file each for boxes, texts, fields and pictures.
- `src/features/live/capture/` - checks what was measured, value by value, and turns
  it into layers.
- `server/live-server.ts` - the proxy and the bridge bundle; `live-page.ts` runs in
  a proxied page and leads its requests to the app.
- `src/shared/live-protocol.ts` - the shared messages and style groups.
