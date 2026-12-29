# Development

The editor needs [Bun](https://bun.sh) 1.5 and nothing else: the client is
TypeScript without runtime dependencies. Tailwind CSS and daisyUI are dev
dependencies used to compile the stylesheet.

```sh
bun install
bun run dev          # compile CSS, serve the editor and open the printed URL
bun run dev --host   # share on the local network and print the Network URL
bun run css:build    # compile src/styles.css into styles.css
bun run css:watch    # recompile the stylesheet while editing classes or CSS
bun test             # unit, integration and e2e tests
bun run test:e2e     # only the dev-server, static-export and target suites
bun run typecheck
bun lint             # Bun's built-in linter
bun fmt              # Bun's built-in formatter (configured in bunfig.toml)
bun run fmt:check    # check formatting without writing
bun run bench        # mean render timings across canvas, layout, checks and panels
bun run build        # compile CSS and write the static export into dist/
```

The formatter and linter are Bun's own tools (`bun fmt` and `bun lint`), with
Slate's two-space, double-quote, semicolon style in `bunfig.toml`; no Prettier
or ESLint install is needed. `serve.ts` bundles the TypeScript on the fly, so
there is no build step while developing; reload the page after a change. The canvas reconciles its DOM
(layers keep their elements; only changed properties are written) and the panels
cache on the document revision, so re-renders are cheap. New to the codebase?
The [Performance](performance.md) guide explains the render loop, the cache
rules and the benchmark workflow step by step.

## Styling with Tailwind CSS and daisyUI

The stylesheet is built from `src/styles.css` with Tailwind CSS 4 and daisyUI 5
(`bun run css:build` writes the generated `styles.css` served by the app; the
build script runs it automatically). Styles have three layers:

1. **Tailwind utility classes** in markup and in TypeScript (`flex`, `gap-2`,
   `rounded-2xl`, ...). The `@theme inline` block in `src/styles.css` maps
   Tailwind's theme onto Slate's identity: `font-display`, `font-mono`,
   `shadow-island`, and semantic colors such as `bg-slate-surface`,
   `text-slate-text`, `text-slate-muted`, `border-slate-border` and
   `bg-slate-accent`. Because those tokens point at Slate's runtime CSS
   variables, they follow light, dark and custom company themes automatically.
   Brand colors are also available as `brand-ink`, `brand-paper`, `brand-stone`,
   `brand-cobalt`, `brand-cobalt-bright` and `brand-sun`.
2. **daisyUI components** (`btn`, `btn-primary`, `btn-ghost`, `card`, `badge`,
   `kbd`, ...) from `@plugin "daisyui"`. Its `light` and `dark` themes are
   declared in `src/styles.css` and map `base-*`, `primary`, `error`, `warning`
   and corner radii onto the same Slate variables, so they match the light and
   dark presets and custom themes instead of daisyUI's default colors.
3. **Legacy component rules** in `src/legacy.css`, imported into Tailwind's
   `components` layer. They keep the existing editor chrome working while
   dialogs, the welcome tour and new UI are written with utilities and daisyUI
   components; move a component's rules out of `legacy.css` as you convert it.

When you add a new class, run `bun run css:build` (or keep `bun run css:watch`
open while developing). The generated `styles.css` is committed so the dev
server and static export work without an extra build step.

## Sharing on your network

To test on a phone or another device on the same Wi-Fi, start the server with
`--host` (or set `HOST=0.0.0.0`):

```sh
bun run dev --host
HOST=0.0.0.0 PORT=4500 bun run dev
```

The terminal prints the usual `Local:` URL and one `Network:` URL per local
address. The editor also exposes `GET /api/network` with those addresses. From
the editor, **Share on local network** (in the file menu and command search)
copies a read-only review link on the network address with the current design
embedded, so it opens on the phone right away; **Copy share link** and **Copy
review link** also prefer the network address when the editor is open on
localhost. Packaged desktop builds accept the same `--host` / `HOST` option.

Binding to the network makes the editor, the local workspace API and the Live
proxy reachable to other devices on that network, so use it on networks you
trust. It stays off by default.

## End-to-end tests and release smoke checks

`test/server.e2e.test.ts` starts a real server against a temporary workspace
and checks the page shell, bundle, docs, icons, network info, project
create/save/conflict/history flow, path guards and the Live proxy.
`test/static.e2e.test.ts` builds a static export into a temp folder and serves
it through its `vercel.json` rewrites. `test/targets.e2e.test.ts` covers the
desktop packaging assets and icons, the Android manifest/resources/WebView
asset contract and the shared smoke launcher.

`scripts/smoke.ts` is the common black-box check used by those tests and the
release workflow: `bun run smoke -- http://localhost:4500/` checks a running
instance, and `bun run smoke -- --exe dist/package/Slate-linux-x64.AppImage
--host` starts a packaged executable, waits for its Local URL and runs the same
checks. The release workflow runs it on the Windows `.exe`, the Linux
`.AppImage`, and the macOS `.app` inside the built DMG, and verifies every
required asset in the Android APK.

## Static export and deployment

`build-static.ts` bundles the client and writes `dist/index.html` as a
self-contained single file: the stylesheet, client bundle, Slate mark, Docs
pages and the MUI icon catalog are embedded (the favicon becomes a data URL),
so you can open `dist/index.html` directly from disk or copy that one file
somewhere else and run the editor without a server. The canvas, icons, docs,
preview, checks, themes and local file open/save work this way.

The export also keeps the separate `dist/app.js`, `styles.css`, `favicon.svg`,
`data/` and pre-rendered `docs/` files (`docs/index.json` plus one Markdown
file per page) with a generated `vercel.json` that rewrites `/api/docs` to
them, so static hosting, the Android WebView asset mapping and the smoke checks
keep their usual paths. Projects, screens from code and the Live tab's proxy
need the server and are not part of the static export.

`.github/workflows/ci.yml` typechecks, tests and builds every push. It also
deploys `main` to Vercel when the repository variable `DEPLOY_TO_VERCEL` is
`true` and the secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`
are set. Create the Vercel project once with `vercel link`, then copy its
`orgId` and `projectId` from `.vercel/project.json`.

## Desktop builds

The editor can be packaged as a self-contained local app for people who prefer
not to run `bun run dev` themselves:

```sh
bun run package --target=linux-x64    # Slate-linux-x64.AppImage (needs appimagetool)
bun run package --target=windows-x64  # Slate-windows-x64.exe (best built on Windows for its icon)
bun run package --target=darwin-arm64 # Slate-macos-arm64.dmg (macOS only)
bun run package --target=darwin-x64   # Slate-macos-x64.dmg (macOS only)
```

The build embeds the client bundle, icon data, docs, samples, live bridge and
server into a single Bun executable. On launch it serves on a random localhost
port and opens the default browser; set `SLATE_NO_OPEN=1` to skip opening the
browser (useful for smoke tests) and `PORT` to pin a port. User data still lives
in the usual projects root and the compiled binary uses the host's `git` for
workspace versioning.

`.github/workflows/release.yml` builds the Windows `.exe`, Linux `.AppImage`
(x86_64, Fedora-friendly), macOS arm64/x64 `.dmg` and an Android APK (see
below) on every push to `main`, smoke-tests the AppImage, and publishes all
files as a GitHub Release when a `v*` tag is pushed. The package icons live in
`packaging/`.

## Android app

The editor can also be packaged as a debug-signed Android app for testing on a
phone. `android/` is a small WebView wrapper around the static build: it
serves `dist/` from the APK assets through a virtual `https://slate.local`
origin and maps `/api/docs` onto the pre-rendered docs files, so the canvas,
icons and Docs tab work offline. Projects and the Live proxy need the Bun
server (same as the static web export). Save links write to
`Downloads/Slate/` and Open uses the system file picker.

```sh
bun run build            # dist/ is copied into the APK assets by the build
cd android
ANDROID_HOME=$HOME/.local/android-sdk ./gradlew assembleDebug
# -> android/app/build/outputs/apk/debug/app-debug.apk
```

The Gradle project needs JDK 17+ and an Android SDK with `compileSdk 37`
(minSdk 24). `bun run android` runs both steps when `ANDROID_HOME` is set.

The `android` job in `.github/workflows/release.yml` builds `Slate-android.apk`
on every push to `main` and attaches it to `v*` releases; download the
`Slate-android-apk` workflow artifact and sideload it with `adb install`.

## Large files and performance

Large designs stay responsive through incremental rendering and caches: the
editor layout map reuses unchanged root subtrees during drags, canvas views
compare geometry and paint fields without rebuilding styles, text measurement
and wrapping run in linear time, checks reuse layout and text results, the
Layers panel renders a window of rows around its scroll position for trees with
hundreds of layers, the icon grid appends new chunks and updates glyphs in
place, and panels cache both on the document revision and on their rendered
content.

Run `bun run bench` to compare layout, canvas and panel costs on growing
documents before and after a change. `--samples=N`, `--filter=NAME` and
`--json` support mean ± SD comparisons across alternating runs.

The full [Performance](performance.md) guide is written for people new to the
codebase: it explains the render loop in plain language, lists what each part
of the editor caches, walks through an A/B benchmark with example commands,
and gives a checklist for adding a safe optimization without stale results.

## The layout MCP

`mcp/slate-layout.ts` exposes the layout engine, editing and export tools over
MCP, so a coding agent can inspect, change, check and render a `.slate` file
without brittle text edits:

| Tool               | What it does                                                              |
| ------------------ | ------------------------------------------------------------------------- |
| `layout_compute`   | every node's resolved world rectangle, in tree order (stacks resolved)    |
| `layout_node`      | one node by id: local/world rect, style, text, children                   |
| `layout_check`     | overflow beyond a frame, unknown `@tokens`, empty sizes, sibling overlaps |
| `layout_place`     | move/resize a node, returns the updated design                            |
| `layout_stack`     | make a frame's children a row/column stack (or unstack)                   |
| `layout_fit`       | the zoom/pan a viewport of a given size would get                         |
| `node_add`         | add a layer or ready-made component to the canvas or inside a frame       |
| `node_update`      | change a layer's style, text, link, stack, position or parent             |
| `node_delete`      | remove a layer and its subtree                                            |
| `token_set`        | set, change or remove a color token                                       |
| `component_create` | mark a layer (or create one) as a reusable component master               |
| `checks_run`       | run the editor's design checks, as text or JSON                           |
| `render_png`       | render a screen, state or sheet as PNG (MCP image content)                |
| `i18n_export`      | export JSONForms messages as `messages.json` or `.properties`             |

Further tools read the screen flow, the icons and JSONForms layouts. Node ids
are index paths (`0`, `0.1`, `0.1.2`) and stay stable while the structure does.
Tools take the design inline (`design`) or from a file (`path`). Register it
where your agent's MCP servers live:

```json
{ "mcp": { "slate-layout": { "type": "local", "command": ["bun", "/path/to/design-editor/mcp/slate-layout.ts"] } } }
```

## The `slate` CLI

`slate.ts` reuses the same pure modules for shell-based agents and CI:

```sh
bun run slate --help
bun run slate fmt design.slate --check
bun run slate check design.slate --strict --json
bun run slate render design.slate --screen Login --state error --scale 2 -o login-error.png
bun run slate flow export design.slate --format mermaid
bun run slate convert form.ui.json --data schema.json --messages messages.json -o form.slate
bun run slate convert form.slate --to jsonforms
bun run slate convert messages.json --to properties -o messages.properties
```

`fmt` prints canonical `.slate`, `--write` rewrites files in place and
`--check` exits 1 when formatting differs. `check` exits 1 on errors (and on
warnings with `--strict`). `render` writes a dependency-free PNG (or SVG with
`--svg`), and `convert` moves between `.slate`, JSONForms bundles and
`messages.json`/`.properties` catalogs.
