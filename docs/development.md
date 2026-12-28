# Development

The editor needs [Bun](https://bun.sh) 1.5 and nothing else: the client is
TypeScript without dependencies.

```sh
bun install
bun run dev          # serve the editor, open the printed URL (PORT pins the port)
bun test             # unit tests, in a simulated browser where one is needed
bun run typecheck
bun run bench        # render benchmark: canvas, panels and a drag frame
bun run build        # static export into dist/
```

`serve.ts` bundles the TypeScript on the fly, so there is no build step while
developing; reload the page after a change. The canvas reconciles its DOM
(layers keep their elements; only changed properties are written) and the panels
cache on the document revision, so re-renders are cheap.

## Static export and deployment

`build-static.ts` bundles the client into `dist/app.js`, copies `index.html`,
`styles.css` and the icon data, and pre-renders what the Docs view fetches:
`docs/index.json` plus one Markdown file per page. The generated `vercel.json`
rewrites `/api/docs` to those files, so the client's URLs are the same locally
and on Vercel. Projects, screens from code and the Live tab's proxy need the
server and are not part of the static export.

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

## The layout MCP

`mcp/slate-layout.ts` exposes the layout engine over MCP, so a coding agent can
make layout decisions on a `.slate` file instead of guessing coordinates:

| Tool | What it does |
| --- | --- |
| `layout_compute` | every node's resolved world rectangle, in tree order (stacks resolved) |
| `layout_node` | one node by id: local/world rect, style, text, children |
| `layout_check` | overflow beyond a frame, unknown `@tokens`, empty sizes, sibling overlaps |
| `layout_place` | move/resize a node, returns the updated design |
| `layout_stack` | make a frame's children a row/column stack (or unstack) |
| `layout_fit` | the zoom/pan a viewport of a given size would get |

Further tools read the screen flow, the icons and JSONForms layouts. Node ids
are index paths (`0`, `0.1`, `0.1.2`) and stay stable while the structure does.
Tools take the design inline (`design`) or from a file (`path`). Register it
where your agent's MCP servers live:

```json
{ "mcp": { "slate-layout": { "type": "local", "command": ["bun", "/path/to/design-editor/mcp/slate-layout.ts"] } } }
```
