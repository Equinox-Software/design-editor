# Development

The editor needs [Bun](https://bun.sh) 1.5 and nothing else: the client is
TypeScript without dependencies in the browser. Tailwind CSS and daisyUI are only
needed to build the stylesheet of the controls.

```sh
bun install
bun run dev          # serve the editor on http://localhost:4780 (PORT sets another port)
bun run dev --host   # share on the local network and print the Network URL
bun run css:build    # make styles.css from src/styles.css and the classes in use
bun run i18n:build   # turn messages/*.json into the texts of the editor
bun run css:watch    # make it after every change
bun run check        # everything CI asks for before the build: types, lint, format and all tests
bun test             # unit, integration and e2e tests; --parallel=4 is faster
bun run test:unit    # without the suites that start servers, git or a browser
bun run test:server  # projects, git and the servers of the editor
bun run test:e2e     # the running editor, the static export and the command line
bun run typecheck    # the tests too
bun run lint         # find problems with the linter built into Bun
bun run lint:fix     # and repair what can be repaired safely
bun run fmt          # format everything as set up in bunfig.toml
bun run fmt:check    # only list the files that need formatting
bun run bench        # mean render timings across canvas, layout, checks and panels
bun run perf:smoke   # real Chromium load, drag-frame and panel-switch budgets
bun run build        # static export into dist/
```

`serve.ts` bundles the TypeScript on the fly, so there is no build step while
developing; reload the page after a change. The canvas reconciles its DOM
(layers keep their elements; only changed properties are written) and the panels
cache on the document revision, so re-renders are cheap. New to the codebase?
The [Performance](performance.md) guide explains the render loop, the cache
rules and the benchmark workflow step by step.

## Lint and format

Both come with Bun and are set up in `bunfig.toml`; warnings count as errors. The linter also reads the types, so it finds
promises nobody waits for and `switch` statements that forget a case. Tests are part of the type check and need `Window`
from `test/window.ts`: a happy-dom page with the types of a browser window.

## Checks

Checks that give the same answer on every computer run with `bun test`, except for the one of the benchmark:

| Where                          | What it guards                                                                                |
| ------------------------------ | --------------------------------------------------------------------------------------------- |
| `test/architecture.test.ts`    | layers, circles, unused files and exports, who may use the DOM, requests, programs and chance |
| `test/repository/`             | texts that are not translated, unused messages, findings and pictures of the samples          |
| `test/core/random-designs*`    | writing and reading random designs, which `test/random-design.ts` makes from a number         |
| `test/canvas/element-count*`   | elements for a layer                                                                          |
| `test/server/answer-sizes*`    | length of the answers for agents                                                              |
| `test/own-home.ts`             | no suite changes the settings or projects of the person who runs it                           |
| `bun run bench`                | every scenario does something, and the cached ones build nothing again                        |
| `test/e2e/static.e2e.test.ts`  | size of the page, and that two builds are the same                                            |
| `test/e2e/browser.e2e.test.ts` | the editor in Chrome: work with mouse, keyboard and phone, quiet pages, and WCAG with axe     |

What is known and not repaired yet is in `test/repository/known.json`. The lists only get shorter: a new entry fails, and so
does one that is no longer needed. `SHRINK_KNOWN=1 bun test test/repository` removes the latter. After an intended change of
how designs are drawn, `UPDATE_PICTURES=1 bun test test/repository` stores the pictures of the samples again; look at them
before you commit.

`bunfig.toml` loads `test/own-home.ts` before each suite. It points the home, the projects folder and the settings of git to
a temporary folder and removes that at the end. A test that starts a program without `env: process.env` fails, because Bun
would give the program the real home. `test/repository/own-home.test.ts` proves both.

Git takes long to start on Windows. A test that only needs a project to begin with takes `preparedProject` from
`test/server/prepared.ts`, which makes it once and copies it; `copyOf` does the same for any other folder.

The browser tests use an installed Chrome or Chromium, or the one in `CHROME_PATH`, through `scripts/browser.ts`. Without
one they are skipped, except in CI, where that is an error.

## Interface languages

The interface is translated with Paraglide (`@inlang/paraglide-js`) in `messages/en.json`
and `messages/de.json`, which need the same keys and placeholders. Run `bun run i18n:build`
after changing them and commit the result in `src/paraglide/`, so that tests and builds work
in a fresh checkout. A text with a count has a `plural` variant for one and for more, such as
`count_layers`. `src/app/base/i18n.ts` keeps the choice made in the settings and reloads the
page. `src/core/` stays free of translations, so the CLI and the MCP server work without a
page.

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
| `src/canvas/`   | Drawing the design and everything people do on it.                                                                                  |
| `src/features/` | One folder for each panel or tab.                                                                                                   |
| `src/app/`      | The window around the features, one part per file: views, menus, commands, settings, files. A part gets what it needs as arguments. |
| `src/main.ts`   | Creates the parts and connects them.                                                                                                |

Four of them are divided by topic. `test/architecture.test.ts` also checks that topics do not need each other in a circle.

| Folder                | What belongs there                                                             |
| --------------------- | ------------------------------------------------------------------------------ |
| `core/design/`        | What a design is made of: layers, tokens, fonts, devices, the width of texts.  |
| `core/geometry/`      | Where layers end up: layout, other viewports, snapping, distances.             |
| `core/format/`        | Reading and writing `.slate` text, shared libraries and message files.         |
| `core/editing/`       | The `Editor` store with undo, and what changes a design: edits, search, paste. |
| `core/components/`    | Ready-made components, their looks, and instances of own ones.                 |
| `core/flow/`          | Screens and the ways between them, stories, requirements, tasks for agents.    |
| `core/checks/`        | Design checks, contrast and accessibility.                                     |
| `core/jsonforms/`     | Forms and app modules described in JSON.                                       |
| `core/icons/`         | Icon catalogs and their names.                                                 |
| `core/texts/`         | The texts of a design in several languages.                                    |
| `core/product/`       | The editor itself: its theme, changelog and updates.                           |
| `exchange/image/`     | SVG, in both directions.                                                       |
| `exchange/raster/`    | PNG without a browser.                                                         |
| `exchange/diagrams/`  | Mermaid, BPMN, maps of screens, the overview.                                  |
| `exchange/documents/` | Markdown, PDF reports, ZIP files.                                              |
| `exchange/code/`      | `.slate` and egui code in the editor.                                          |
| `canvas/layers/`      | The layers as elements that are updated in place.                              |
| `canvas/overlay/`     | What lies over the design: selection, handles, guides, marks.                  |
| `canvas/editing/`     | What can be done with the selected layers, and editing in place.               |
| `canvas/drags/`       | One file for each kind of drag.                                                |
| `canvas/input/`       | Pointer, keyboard, clipboard and tools, and what they mean.                    |
| `canvas/preview/`     | Running the design as an app: the stage, its controls, user stories.           |
| `exchange/web/`       | Themes and screens as CSS, React with MUI and HTML with daisyUI.               |
| `app/base/`           | The page, its storage, language and messages.                                  |
| `app/shell/`          | The bars, tools and views around the canvas.                                   |
| `app/commands/`       | What people can run, and the menus and search that offer it.                   |
| `app/files/`          | Opening, saving and comparing designs.                                         |
| `app/sharing/`        | Links that open a copy of the design.                                          |
| `app/panels/`         | Connects each panel with the editor.                                           |
| `app/settings/`       | Preferences and the look of a project.                                         |
| `app/greetings/`      | Hints, news and updates.                                                       |

The server side builds on `src/shared`, `src/core` and `src/exchange`, and goes
from one folder to the next in the same way:

| Folder       | What belongs there                                                                                          |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| `codebase/`  | Reads the screens of an app: `java/` for Tabris pages, `react/` for components, `scan.ts` for finding them. |
| `workspace/` | Projects on disk, and the programs and services of this machine that the server works with.                 |
| `mcp/`       | The tools for coding agents, by topic. `slate-layout.ts` starts the server.                                 |
| `server/`    | Answers the requests of the editor with a table of routes per area. `serve.ts` puts the areas together.     |
| `cli/`       | The `slate` command.                                                                                        |

`workspace/` is divided by topic too, and its topics are checked in the same way:

| Folder                 | What belongs there                                                                             |
| ---------------------- | ---------------------------------------------------------------------------------------------- |
| `workspace/`           | What all topics need: paths (`paths.ts`), the settings file of a project, the files of Slate.  |
| `workspace/versions/`  | Git: saving as a version, the history, and the repository elsewhere.                           |
| `workspace/projects/`  | Projects and their designs: listing, templates, creating, importing, renaming, their codebase. |
| `workspace/atlassian/` | Jira and Confluence: the sign-in, the requests, and what is kept of the answers.               |
| `workspace/agents/`    | T3 Code, Claude Code, and what an agent is told about the design.                              |
| `workspace/tools/`     | Finding and installing Git and LaTeX.                                                          |
| `workspace/document/`  | Typesetting the PDF.                                                                           |

`codebase/listing.ts` lists the files of a codebase, `codebase/scan.ts` finds its screens and draws the chosen ones, and
`codebase/source-files.ts` remembers which files were read, so that a change to one of them starts a new scan.

`codebase/java/` runs the code that builds a page instead of guessing at it: `parse/` reads Java into a syntax tree,
`run/` executes it and records the widgets, and `draw/` lays them out the way SWT does and turns them into layers.
The parts of the interpreter share one `Machine` (`run/machine.ts`), which holds the page being built and runs the next
piece of code. A call on a widget is an entry in `run/widget-calls.ts`, one on a class of the libraries in `run/library.ts`.

`codebase/react/` reads components without running them: `jsx/` finds the elements a component returns, `style/` turns
classes, `sx` and `style` into one `BoxStyle`, and `draw/` makes the layers. `draw/screen.ts` lists the kinds of elements
in the order they are tried, and `draw/container-kinds.ts` holds what a card, a dialog or a table looks like.

A server file holds the routes of one area: `createRouter` in `server/router.ts` takes a table from method and
path to a handler, together with who may ask. The handler reads the request and calls `workspace/`.

Elements get their look from [Tailwind CSS](https://tailwindcss.com/docs) classes in `index.html`
and `src/`, and `src/styles.css` is the only stylesheet. The server and the builds make `styles.css`
from both when it is older than them, so it is not in the repository. A class that is put together at
run time does not get there: write out whole classes, in a table when there are several, such as
`SHAPES` in `src/ui/layer-shape.ts`. Looks that more than one file needs are in `src/ui/classes.ts`.

Buttons, fields, switches and messages are [daisyUI](https://daisyui.com/components/)
components, written with its class names:

| Control                   | Classes                                      |
| ------------------------- | -------------------------------------------- |
| Main action               | `btn btn-primary btn-sm`                     |
| Other action              | `btn btn-outline btn-sm`                     |
| Action in a row or a card | `btn btn-link btn-xs`, `btn-error` to delete |
| Icon in a bar             | `btn btn-ghost btn-square btn-sm`            |
| Text field, choice        | `input input-sm`, `select select-sm`         |
| Switch                    | `toggle toggle-sm`                           |

Actions that stand beside others show an icon: `glyphButton` in `src/ui/glyphs.ts`, or
`data-glyph` in `index.html`. Their label becomes the tooltip and the name for screen
readers. The main action of a view and the answers of a dialog keep their words.

A view or panel without content shows `emptyState` from `src/ui/empty.ts`: an icon, what belongs
there, and the action that adds it.

A part of the edit card is a `section` from `src/ui/fields.ts`; close it by default when nothing is
set in it, with a `hint` that says what is. Its number fields change by dragging their label, which
`attachInspector` turns into one undo step, so change layers with `updateSelected`.

A design check in `src/core/checks/` names its `rule`; the title and advice for it are in
`src/features/checks/issues.ts`. Give it a `fix` that changes as little as possible, and
`alternatives` where there is a choice.

Elements come and go with transitions, `@starting-style` and `allow-discrete`, so toggling `hidden`
or closing a dialog is enough. The class `panel-motion` does that for a panel, `control-motion` and
`press` answer the pointer. Use `removeAfterExit` from `src/ui/leave.ts` for an element that leaves
the page for good. Movement belongs in `motion-safe:`; without it, elements only fade.

`src/styles.css` maps the colors, fonts, sizes and corners of Tailwind and daisyUI to Slate's
variables, so they follow light, dark and company themes. Rules in it are for what has no class to
put them on: defaults of elements, daisyUI components, and text and drawings made from Markdown and
code. The cascade layers go from the components of daisyUI (`utilities.daisyui`) to these rules
(`utilities.slate`) to the utilities of Tailwind, each winning over the one before. A daisyUI
component has to be in `include` too. `hidden` wins over every other display, so hide an element at
some widths with `max-sm:hidden` or `lg:hidden` instead of showing a hidden one. `menu`, `tab` and
`skeleton` are names of Slate, not of daisyUI.

Where a change goes:

- **A property of a layer**: the field in `src/core/design/model.ts`, the line that
  reads it in the `*-lines.ts` files of `src/core/format/` and the one that writes it in
  `layer-writer.ts`, its name in `src/core/format/words.ts`, what agents can pass in
  `src/core/editing/node-patch.ts`, how it looks in `src/canvas/layers/paint.ts` and
  `src/exchange/image/svg-node.ts`, and the input in `src/features/inspector/`.
- **A tool on the canvas**: `src/canvas/input/tools.ts`, and `src/canvas/drags/` when it is dragged.
- **A command**: `src/app/commands/actions.ts` and `src/main.ts` for what it does, `src/app/commands/commands.ts` and `src/app/commands/menus.ts` for where it is offered.
- **A keyboard shortcut**: `src/canvas/input/shortcuts.ts`.
- **A request to the server**: a line in the routes of its area in `server/`, what it does
  in `workspace/`, and the function that calls it in `src/api/`.
- **A tool for agents**: an entry with its description, its input and what it runs, in the
  file of its topic in `mcp/`. `mcp/tools.ts` lists the topics.
- **A panel**: a folder in `src/features/` and an entry in `views.add` of `src/main.ts`. What two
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
somewhere else and run the editor without a server. `npm run build:npm` builds the same
with only Node.js installed. The canvas, icons, docs,
preview, checks, themes and local file open/save work this way.

The export also keeps the separate `dist/app.js`, `styles.css`, `favicon.svg`,
the icons and fonts, `data/` and pre-rendered `docs/` files (`docs/index.json` plus one Markdown
file per page) with a generated `vercel.json` that rewrites `/api/docs` to
them, so static hosting, the Android WebView asset mapping and the smoke checks
keep their usual paths. Projects, screens from code and the Live tab's proxy
need the server and are not part of the static export, and neither are agents,
requirements and the PDF export.

`.github/workflows/ci.yml` typechecks, lints, checks the formatting, tests, runs
each benchmark once and builds every push. It also
deploys `main` to Vercel when the repository variable `DEPLOY_TO_VERCEL` is
`true` and the secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`
are set. Create the Vercel project once with `vercel link`, then copy its
`orgId` and `projectId` from `.vercel/project.json`.

### Updates of the single file

The build writes `version.json` (commit, date, size and SHA-256 of `index.html`) and `changelog.md` beside the page. `bun run publish:web [remote]` builds
and puts the three files on the branch `web` of a remote, `origin` by default. The branch only ever holds the newest
build. CI does it on every push to `main`. It also writes
`slate-update.html`, the same version as one signed file for hosts that ask for a sign-in. The key for it is made on the first run and stays in
`slate-signing-key.json` in the git folder; `SLATE_SIGNING_KEY` sets another one. Pages only take files signed with the key they were built
with, so keep it and use the same one on every computer that publishes. `src/platform/disk-files.ts` reads the file in a sandboxed frame. Pages opened from disk read them there. A page looks in the repository it was built from, the remote `origin`; `SLATE_UPDATE_URL` and
`SLATE_UPDATE_BRANCH` set another one for the build. `src/core/product/updates.ts` maps git addresses to addresses a page can read.

A page keeps a newer one in IndexedDB (`src/platform/kept-page.ts`). `src/app/page-start.ts` runs in the head of the file
and writes the kept page in place of the file when it is newer. A page has to call `pageCameUp` once it runs. One that
does not is dropped after three starts.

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

## Environment variables

| Variable               | What it does                                                                            |
| ---------------------- | --------------------------------------------------------------------------------------- |
| `PORT`, `HOST`         | The port instead of 4780, and the address to listen on (same as `--port` and `--host`). |
| `SLATE_NO_OPEN`        | `1` keeps a packaged Slate from opening the browser.                                    |
| `SLATE_PROJECTS`       | The folder of the projects.                                                             |
| `SLATE_LATEX`          | The LaTeX program for the [PDF export](pdf-export.md).                                  |
| `SLATE_TOOLS`          | The folder for programs Slate installs itself, such as Tectonic.                        |
| `SLATE_ATLASSIAN_FILE` | The file with the sign-in for Jira and Confluence.                                      |
| `SLATE_UPDATE_URL`     | For the build: the git repository the page looks for newer versions in.                 |
| `SLATE_SIGNING_KEY`    | For the build and `publish:web`: the key that signs versions, as a JSON Web Key.        |
| `SLATE_UPDATE_BRANCH`  | For the build: its branch with the built files instead of `web`.                        |
| `T3_BIN`               | The command line tool of T3 Code.                                                       |

## Local requests only

Routes that start programs or use somebody's sign-in (agents, MCP, Jira and Confluence, git push,
PDF export) answer only requests that come from this machine and are addressed to it. New routes
of that kind belong to a router with `onlyLocal` from `server/router.ts`.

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
bun run slate export design.slate --as react --screen Login --out src/Login.tsx
bun run slate requirements design.slate --fail-open
bun run slate diff old.slate new.slate --out changes
bun run slate flow export design.slate --format mermaid
bun run slate flow export design.slate --format bpmn -o design.bpmn
bun run slate convert design.slate --to react --out src/i18n
bun run slate convert form.ui.json --data schema.json --messages messages.json -o form.slate
bun run slate convert form.slate --to jsonforms
bun run slate convert messages.json --to properties -o messages.properties
```

`fmt` prints canonical `.slate`, `--write` rewrites files in place and
`--check` exits 1 when formatting differs. Both keep lines Slate does not know
and name them on the error output. `check` takes several files, ends with the number of errors and
warnings in all of them, and exits 1 on errors (and on warnings with `--strict`). `requirements` lists [what is
designed](requirements.md#in-a-pipeline), and `diff` shows [what a change did](#pictures-of-a-change-in-a-pull-request). `render` writes a dependency-free PNG (or SVG with
`--svg`), `export` writes [code for the web](code-export.md), and `convert` moves between `.slate`, JSONForms bundles and
`messages.json`/`.properties` catalogs.

### Pictures of a change in a pull request

`slate diff old.slate new.slate --out changes` writes a folder with a picture of each touched screen before and
after the change, and a `summary.md` beside them. Layers that were added are framed in green, removed ones in red and
changed ones in orange. The summary starts with the problems the change brings and those it solves, and lists the layers that
were added, moved, renamed, changed or removed. Without `--out` it prints the summary only. The same two files always give
the same folder.

This step for GitHub Actions does it for every design a pull request touches. The summaries are on the page of the run,
and the pictures in its artifact, because that page cannot show pictures from a folder:

```yaml
on: pull_request
permissions:
  contents: read
jobs:
  designs:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0
      - uses: actions/checkout@v7
        with:
          repository: your-organization/design-editor # where Slate is
          path: .slate-editor
      - uses: oven-sh/setup-bun@v2
        with:
          bun-version: 1.5.x
      - run: bun install --frozen-lockfile && bun run i18n:build
        working-directory: .slate-editor
      - name: Show what changed in the designs
        env:
          BASE: ${{ github.event.pull_request.base.sha }}
        run: |
          base=$(git merge-base "$BASE" HEAD)
          git worktree add --quiet --detach .slate-before "$base"
          git diff -z --name-only --no-renames "$base" HEAD -- '*.slate' | while IFS= read -r -d '' file; do
            # A design that is new or deleted is compared with an empty one.
            for side in ".slate-before/$file" "$file"; do
              [ -f "$side" ] || { mkdir -p "$(dirname "$side")" && : > "$side"; }
            done
            bun .slate-editor/slate.ts diff ".slate-before/$file" "$file" --out "changes/${file%.slate}"
            cat "changes/${file%.slate}/summary.md" >> "$GITHUB_STEP_SUMMARY"
          done
      - uses: actions/upload-artifact@v4
        with:
          name: design-changes
          path: changes
          if-no-files-found: ignore
```

The whole old version is checked out beside the new one, so a design finds the libraries it had then.
