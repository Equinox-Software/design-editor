# Development

The editor needs [Bun](https://bun.sh) 1.5 and nothing else: the client is
TypeScript without runtime dependencies. Tailwind CSS and daisyUI are dev
dependencies that compile the stylesheet.

```sh
bun install
bun run dev          # compile CSS and serve the editor on http://localhost:4780
bun run dev --host   # share on the local network and print the Network URL
bun run i18n:build   # compile messages/en.json and messages/de.json into src/paraglide/
bun run css:build    # compile src/tailwind.css into styles/tailwind.css
bun run css:watch    # recompile the stylesheet while editing classes or CSS
bun test             # unit, integration and e2e tests
bun run test:e2e     # only the dev-server, static-export and target suites
bun run typecheck
bun lint             # Bun's built-in linter
bun fmt              # Bun's built-in formatter (configured in bunfig.toml)
bun run fmt:check    # check formatting without writing
bun run bench        # mean render timings across canvas, layout, checks and panels
bun run perf:smoke   # real Chromium load, drag-frame and panel-switch budgets
bun run build        # compile CSS and write the static export into dist/
```

`serve.ts` bundles the TypeScript on the fly, so there is no build step while
developing; reload the page after a change. The canvas reconciles its DOM
(layers keep their elements; only changed properties are written) and the panels
cache on the document revision, so re-renders are cheap.

## Styling with Tailwind CSS and daisyUI

Styles are split into `styles/*.css` by area. Tailwind CSS 4 and daisyUI 5 are
compiled from `src/tailwind.css` into `styles/tailwind.css`, which `styles.css`
imports first. Utility classes and daisyUI components (`btn`, `card`, `badge`,
`kbd`) are used for newer UI such as the welcome tour and confirmation dialogs;
the existing area stylesheets stay hand-written and can migrate component by
component.

The Tailwind `@theme inline` block maps `font-display`, `font-mono`,
`shadow-island` and semantic colors (`bg-slate-surface`, `text-slate-text`,
`text-slate-muted`, `border-slate-border`, `bg-slate-accent`, ...) onto Slate's
runtime CSS variables. daisyUI's `light` and `dark` themes map `base-*`,
`primary`, `warning` and `error` to the same variables, so both follow Light,
Dark and Custom company themes. Brand colors are available as `brand-ink`,
`brand-paper`, `brand-stone`, `brand-cobalt`, `brand-cobalt-bright` and
`brand-sun`.

Run `bun run css:build` after changing classes or `src/tailwind.css`; the
generated `styles/tailwind.css` is committed. Formatting and linting use Bun's
own tools configured in `bunfig.toml`, without Prettier or ESLint.

## Interface languages

The interface is translated with Paraglide v3 (`@inlang/paraglide-js`) in
`messages/en.json` and `messages/de.json`; `project.inlang/` holds the inlang
project settings. Run `bun run i18n:build` after changing messages and commit
the generated runtime in `src/paraglide/` so fresh checkouts, tests and the
static build work without a compile step. Both locales must contain the same
keys and placeholders. Language helpers are in `src/app/i18n.ts`; the picker in
the top bar and Settings stores the choice and reloads the page. Keep
`src/core/` free of translations so the CLI and MCP server stay English and
usable without a DOM.

## Architecture

A folder only imports from the folders above it in this table, and features do
not import each other. `test/architecture.test.ts` checks both, and that no file
imports itself in a circle.

| Folder          | What belongs there                                                                                                                  |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `src/shared/`   | Small things the browser and the server both need, such as the messages of the `Live` tab.                                          |
| `src/core/`     | The design: its model, the `.slate` format, layout, components, screens, checks, texts and the `Editor` store. No DOM, no requests. |
| `src/exchange/` | Turning designs and texts into something else and back: images, PDF, SVG, egui, Mermaid, BPMN, Markdown.                            |
| `src/api/`      | Requests to the server, one function each.                                                                                          |
| `src/platform/` | What the browser offers: storage, installing, notifications, PNG files.                                                             |
| `src/ui/`       | Parts every panel uses: elements, labelled inputs, dialogs, menus, messages, icons.                                                 |
| `src/canvas/`   | Drawing the design and everything people do on it. Each kind of drag has a file in `drags/`.                                        |
| `src/features/` | One folder for each panel or tab.                                                                                                   |
| `src/app/`      | The window around the features, one part per file: views, menus, commands, settings, files. A part gets what it needs as arguments. |
| `src/main.ts`   | Creates the parts and connects them.                                                                                                |

The server side builds on `src/shared`, `src/core` and `src/exchange`, and goes
from one folder to the next in the same way:

| Folder       | What belongs there                                                                                          |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| `codebase/`  | Reads the screens of an app: `java/` for Tabris pages, `react/` for components, `scan.ts` for finding them. |
| `workspace/` | Projects on disk: files, versions, settings and the connected codebase.                                     |
| `mcp/`       | The tools for coding agents, by topic. `slate-layout.ts` starts the server.                                 |
| `server/`    | Answers the requests of the editor. `serve.ts` puts the parts together.                                     |
| `cli/`       | The `slate` command.                                                                                        |

`styles.css` lists the stylesheets in `styles/`, one for each area. The server and
the builds join them into one file.

Where a change goes:

- **A property of a layer**: the field in `src/core/model.ts`, the lines that read
  and write it in `src/core/format/properties.ts` and `serialize.ts`, its name in
  `src/core/format/words.ts`, how it looks in `src/canvas/canvas.ts` and
  `src/exchange/export-image.ts`, and the input in `src/features/inspector/`.
- **A tool on the canvas**: `src/canvas/tools.ts`, and `src/canvas/drags/` when it is dragged.
- **A command**: `src/app/actions.ts` and `src/main.ts` for what it does, `src/app/commands.ts` and `src/app/menus.ts` for where it is offered.
- **A keyboard shortcut**: `src/canvas/keyboard.ts`.
- **A request to the server**: the route in `server/project-server.ts`, what it does
  in `workspace/`, and the function that calls it in `src/api/`.
- **A tool for agents**: its description in `mcp/definitions.ts`, and the code in the
  file of its topic.
- **A panel**: a folder in `src/features/`, a stylesheet in `styles/`, and an entry in `views.add` of `src/main.ts`. What two
  panels need goes to `src/ui/`, `src/api/` or `src/core/`.

## Real-browser performance smoke

`bun run perf:smoke` starts the editor, opens it in a headless Chromium (found
from `CHROME_PATH`, the common system paths or the local Playwright cache) and
measures three things in a real browser: page load, drag frame intervals and
switching between Checks and the canvas. It fails when a budget is exceeded;
the defaults are generous for CI and can be tuned with `PERF_SMOKE_LOAD_MS`,
`PERF_SMOKE_DRAG_MEDIAN_MS`, `PERF_SMOKE_DRAG_MAX_MS`,
`PERF_SMOKE_PANEL_MEDIAN_MS` and `PERF_SMOKE_PANEL_MAX_MS`. `--json` prints the
numbers for a report, and `--url=http://localhost:4780/` measures an already
running editor. When no Chromium/Chrome is installed the check prints a skip
notice and exits cleanly; CI runs it after the tests and build.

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

`test/e2e/server.e2e.test.ts` starts a real server against a temporary workspace
and checks the page shell, bundle, docs, icons, network info, project
create/save/conflict/history flow, path guards and the Live proxy.
`test/e2e/static.e2e.test.ts` builds a static export into a temp folder and serves
it through its `vercel.json` rewrites. `test/e2e/targets.e2e.test.ts` covers the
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

`scripts/build-static.ts` bundles the client and writes `dist/index.html` as a
self-contained single file: the stylesheet, client bundle, Slate mark, Docs
pages and the MUI icon catalog are embedded (the favicon becomes a data URL),
so you can open `dist/index.html` directly from disk or copy that one file
somewhere else and run the editor without a server. The canvas, icons, docs,
preview, checks, themes and local file open/save work this way.

The export also keeps the separate `dist/app.js`, `styles.css`, `favicon.svg`,
the icons and fonts, `data/` and pre-rendered `docs/` files (`docs/index.json` plus one Markdown
file per page) with a generated `vercel.json` that rewrites `/api/docs` to
them, so static hosting, the Android WebView asset mapping and the smoke checks
keep their usual paths. Projects, screens from code and the Live tab's proxy
need the server and are not part of the static export, and neither are agents,
requirements and the PDF export.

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
server into a single Bun executable. On launch it serves on localhost
port 4780 (or a free one when it is taken) and opens the default browser; set `SLATE_NO_OPEN=1` to skip opening the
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

Large designs stay responsive through a few targeted caches: the editor layout
map reuses unchanged root subtrees during drags, the Layers panel renders a
window of rows around its scroll position for trees with hundreds of layers,
the icon grid appends new chunks and updates glyphs in place, and heavy panels
cache on the document revision. Run `bun run bench` to compare layout, canvas
and panel costs on growing documents before and after a change.

## Environment variables

| Variable               | What it does                                                                            |
| ---------------------- | --------------------------------------------------------------------------------------- |
| `PORT`, `HOST`         | The port instead of 4780, and the address to listen on (same as `--port` and `--host`). |
| `SLATE_NO_OPEN`        | `1` keeps a packaged Slate from opening the browser.                                    |
| `SLATE_PROJECTS`       | The folder of the projects.                                                             |
| `SLATE_LATEX`          | The LaTeX program for the [PDF export](pdf-export.md).                                  |
| `SLATE_ATLASSIAN_FILE` | The file with the sign-in for Jira and Confluence.                                      |
| `T3_BIN`               | The command line tool of T3 Code.                                                       |

## Local requests only

Routes that start programs or use somebody's sign-in (agents, MCP, Jira and Confluence, git push,
PDF export) answer only requests that come from this machine and are addressed to it. New routes
of that kind use `isLocalRequest` from `server/local-requests.ts`.

## The app's cache

`sw.js` keeps the page, the docs and icons for starting without a network. The page always comes from the
server when that answers, so a change shows on the next reload. Projects, agents and sign-ins are never
answered from the cache.

## The MCP server

See [Agents](agents.md#the-mcp-server).

## The `slate` CLI

`slate.ts` reuses the same pure modules for shell-based agents and CI:

```sh
bun run slate --help
bun run slate fmt design.slate --check
bun run slate check design.slate --strict --json
bun run slate render design.slate --screen Login --state error --scale 2 -o login-error.png
bun run slate flow export design.slate --format mermaid
bun run slate flow export design.slate --format bpmn -o design.bpmn
bun run slate convert design.slate --to react --out src/i18n
bun run slate convert form.ui.json --data schema.json --messages messages.json -o form.slate
bun run slate convert form.slate --to jsonforms
bun run slate convert messages.json --to properties -o messages.properties
```

`fmt` prints canonical `.slate`, `--write` rewrites files in place and
`--check` exits 1 when formatting differs. `check` exits 1 on errors (and on
warnings with `--strict`). `render` writes a dependency-free PNG (or SVG with
`--svg`), and `convert` moves between `.slate`, JSONForms bundles and
`messages.json`/`.properties` catalogs.
