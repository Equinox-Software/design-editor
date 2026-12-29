<p align="center">
  <img src="docs/assets/slate-lockup.svg" width="560" alt="Slate — design lives next to code">
</p>

# Slate design editor

**Design lives next to code.** Slate is a small visual design editor whose
designs are readable `.slate` text files on an infinite canvas - with layers,
tokens, frameworks, prototypes and an agent at your side. Everything is
dependency-free TypeScript running in the browser on Bun.

[Quick start](#quick-start) · [Showcase](#showcase) · [For designers](#for-designers) · [For developers](#for-developers) · [For AI agents](#for-ai-agents) · [Docs](#documentation)

![Slate design editor - canvas, layers and inspector](docs/assets/screenshot-canvas.png)

> **For designers:** draw screens, wire flows, preview on phone/tablet/desktop,
> switch a project between MUI, egui and daisyUI looks, and catch contrast,
> clipping and overflow issues before handoff.
>
> **For developers & agents:** every design is a deterministic text file, the
> layout engine is a pure module, and the MCP server exposes layout, flow,
> icons and JSONForms tools directly to coding agents.

## Quick start

```sh
bun install
bun run dev          # serves the editor (PORT=xxxx pins a port)
bun test             # unit tests
bun run typecheck
bun run bench        # render benchmark
bun run build        # static export into dist/ (index.html is self-contained)
```

Open the printed URL. `bun run dev` bundles the TypeScript on the fly, so there
is no build step while developing. `bun run build` also writes a self-contained
`dist/index.html` that runs by opening it directly from disk or sharing that one
file; projects, screens from code and Live still need the server. To try Slate
or a design on a phone or
another device on the same Wi-Fi, start with `bun run dev --host` (or
`HOST=0.0.0.0 bun run dev`), open the printed `Network:` URL, and use **Share on
local network** to copy a review link on that address.

GitHub Actions also packages desktop downloads: a Windows `.exe`, a Linux
`.AppImage` (Fedora-friendly x86_64) and macOS `.dmg` files for arm64 and x64.
They are attached to GitHub Releases for `v*` tags and available as workflow
artifacts on every push to `main`. Local packaging commands are in
[Development](docs/development.md#desktop-builds).

## Showcase

| Screens, states & flow                                                                 | Preview on every viewport                                                     |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| ![Screens flow graph and cards](docs/assets/screenshot-screens.png)                    | ![Preview mode with phone viewport](docs/assets/screenshot-preview.png)       |
| **Component library & frameworks**                                                     | **JSONForms layouts & i18n**                                                  |
| ![Components library with framework components](docs/assets/screenshot-components.png) | ![JSONForms layout and messages editor](docs/assets/screenshot-jsonforms.png) |

**Settings, docs and resources** - one page for canvas defaults, keyboard,
project files, autosave interval, screens from code, documentation, changelog
and theme controls.

![Settings page](docs/assets/screenshot-settings.png)

## For designers

- **Canvas & structure** - pan, zoom, marquee select, drag, resize, snapping to
  edges and centers, stacks with gap/padding/wrap, group/ungroup, copy/paste,
  and drag layers between frames.
- **Draw anything** - frames, rectangles, ellipses, text, icons, image
  placeholders (`F`, `R`, `O`, `T`, `I`, `M`). Double-click text or a frame
  title to edit in place; double-click empty canvas or a frame to add text.
- **Frameworks & components** - each project chooses a framework in its project
  settings: **MUI (React)**, **egui (Rust)** or **daisyUI (Tailwind)**. The
  Components library adds ready-made buttons, fields, selects, switches,
  sliders, cards, dialogs, alerts, tabs, menus, lists, avatars, tables,
  skeletons and more for that framework. Switching to a framework that lacks a
  component warns first.
- **Screens, states & links** - every root frame is a screen; root frames sharing
  an id are states. The Screens tab draws the flow graph, lists states and
  connections, flags dangling links and unreachable screens, exports Mermaid or
  JSON, and exports screens/states as PNG sheets.
- **Preview** - press `P` or `▶`: links navigate, and phone, tablet, desktop,
  all side by side or any custom width are one click away.
- **Checks** - the shield button in the bottom-left corner turns amber for
  warnings, red with a count for errors, and lists low contrast, cut-off text,
  small touch targets, clipped layers, missing tokens, broken viewports and
  flow problems. Click a finding to jump to its layer.
- **Tokens, themes & usage** - named colors (`@ink`, `@paper`), live token
  updates, light/dark/company themes (`company-theme.json`), and a Usage view
  showing where every color, component and element is used.
- **Projects** - create from templates, import from git or a folder, connect a
  codebase, save with `Cmd+S` / `Ctrl+S` (also while typing), see every save as
  a git version, compare/restore history, and optionally autosave after a
  configurable interval.
- **Live editing & capture** - open a running web app in the Live tab, pick
  elements, edit styles and copy the CSS back. Capture the page as editable
  layers, take full-page or drawn-box PNG screenshots, or record a video with
  press/hold/key interaction dots.
- **Code & i18n** - edit the `.slate` source, import/export JSONForms layouts
  with MUI previews and `${key}` translations, export `messages.json` (React)
  or `messages.properties` (Java/Tabris), and export/import Rust egui code.
- **Files & sharing** - open/save `.slate` files, open JSONForms JSON or
  bundles, share a design via URL hash, and keep work in browser storage.
- **Comments, icons & find** - Markdown review notes with Mermaid diagrams,
  the full MUI and Iconify catalogs, find/replace, command search (`Cmd+K`) and
  keyboard shortcuts (`?`).
- **Every screen size** - desktop side panels, tablet/phone drawers, touch
  pinch-zoom and larger touch targets.

## For developers

### How Slate fits together

![Slate architecture](docs/assets/architecture.svg)

```mermaid
flowchart LR
  A[Canvas & inspector] --> B[".slate document (plain text)"]
  B --> C[Screens, states & checks]
  C --> D[Preview & PNG export]
  C --> E[Code bridges: Slate · JSONForms · egui]
  B --> F[Projects & git history]
  F --> G[Codebase scanner: Tabris/Java · React forms]
  G --> A
  H[MCP layout tools] --> B
  I[Live app bridge] --> A
```

### Where the code lives

![Lines of code by area](docs/assets/codebase-chart.svg)

| Layer                  | Modules                                                                                                                                                           | Responsibility                                                                                                                                             |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Editor UI**          | `index.html`, `styles.css`, `src/main.ts`, `src/panels.ts`, `src/canvas.ts`, `src/interaction.ts`                                                                 | Markup, design-system CSS, wiring, reconciling DOM renderer, pointer/keyboard input, panels and inspector                                                  |
| **State & model**      | `src/model.ts`, `src/state.ts`, `src/layout.ts`, `src/snap.ts`, `src/structure.ts`, `src/clipboard.ts`                                                            | Document tree, selection/undo history, absolute layout with stacks, snapping, grouping and paste                                                           |
| **Pure core**          | `src/format.ts`, `src/checks.ts`, `src/flow.ts`, `src/components.ts`, `src/viewport.ts`, `src/agent.ts`, `src/agent-diff.ts`, `src/find.ts`, `src/overview.ts`    | `.slate` parse/serialize, design checks, screens/links analysis, framework component looks, responsive rules, local command agent and change previews      |
| **Code bridges**       | `src/jsonforms.ts`, `src/form-layout.ts`, `src/egui.ts`, `src/export-image.ts`, `src/icons.ts`, `src/icon-browser.ts`                                             | JSONForms UI schema ⇄ design + MUI previews, egui import/export, SVG/PNG mock sheets, icon catalogs                                                        |
| **Preview & live**     | `src/preview.ts`, `src/live.ts`, `src/live-bridge.ts`, `src/live-capture.ts`, `src/live-shot.ts`, `src/live-protocol.ts`                                          | Device previews and navigation, live app proxy/bridge, in-place style editing, page capture and media capture                                              |
| **Docs & helpers**     | `src/i18n.ts`, `src/settings.ts`, `src/projects.ts`, `src/file-session.ts`, `src/docs.ts`, `src/markdown.ts`, `src/mermaid.ts`, `src/theme.ts`, `src/skeleton.ts` | Message catalogs (`.properties` and React `messages.json`), browser settings, workspace client, docs/Markdown/Mermaid rendering, themes, loading skeletons |
| **Server & workspace** | `serve.ts`, `project-server.ts`, `docs-server.ts`, `live-server.ts`, `build-static.ts`                                                                            | On-the-fly bundling, static export, git-versioned projects, docs endpoint, loopback live proxy                                                             |
| **Codebase scanner**   | `codebase/scan.ts`, `codebase/java-project.ts`, `codebase/java.ts`, `codebase/java-ui.ts`, `codebase/swt-layout.ts`                                               | Finds Tabris/Java pages and JSONForms forms, runs Java builders/templates and draws screens with translated texts                                          |
| **MCP & tooling**      | `mcp/slate-layout.ts`, `src/cli.ts`, `src/edit.ts`, `src/raster.ts`, `tools/build-mui-icons.ts`, `bench/render.bench.ts`                                          | Editing/flow/JSONForms/PNG MCP tools, the `slate` CLI, pure editing ops, PNG rasterizer, icon catalog builder, render benchmark                            |

The canvas reconciles its DOM: layers keep their elements between renders and
only changed properties are written. Panels cache on the document revision, so
re-renders are cheap. Pure modules are DOM-free and directly unit-tested.

### The `.slate` format

A line-based, human-readable design language. See `samples/` for
`moonbox.slate`, `reisetipps.slate`, `search-form.slate`, `shop-flow.slate`,
`icons.slate` and `egui-app.slate`:

```
name "Moonbox"

token ink #1b1b1a
token paper #faf9f6

frame "Player" 40 40 360 640 {
  fill @paper
  radius 24
  stack column gap 16 pad 24

  text "Now playing" 0 0 312 28 {
    size 20 600
    color @ink
  }
  rect "Cover" 0 0 312 312 {
    fill @ink
    radius 16
  }
}
```

Nodes are `frame|rect|ellipse|text|icon|image "name" [x y w h] { ... }` and nest.
Inside braces: `fill`, `radius`, `opacity`, `border <color> <width>`,
`stack <row|column> gap <n> pad <n>`, `wrap`, `resize <x> <y>`,
`hide-on <devices>`, `component <name>`, `hidden`, `image "name"`,
`jf <json>`, and for text `size <px> [weight]`, `color`, `align`,
`text "..."`. Root frames add `screen "id"`, `state "name"` and `start`; any
layer can carry `link "Screen" [state "name"]`. Document level: `jf-data { ... }`
(JSONForms data schema), `jf-messages <json>` (i18n texts),
`image-data "name" data:...` and `comment <x> <y> [author "..."] [resolved] { ... }`
(Markdown review notes with Mermaid diagrams). `#` starts a comment line. The
parser reports errors with line numbers.

### Codebase scanning & i18n

Connected projects can point at a local codebase. Slate finds Tabris/Java pages
and JSONForms `uiSchema`/`schema` JSON files, executes the Java builders to
draw real layouts, and reads translations from:

- Java/Tabris resource bundles (`.properties`, NLS and `ResourceBundle`), and
- React `messages.json` files - flat maps, nested objects and react-intl
  `defaultMessage` descriptors, with locale suffixes or locale folders.

The language is chosen in the project's **Screens in code** bar. JSONForms forms
can also edit texts in the JSONForms tab and download them as `messages.json`
(React) or `messages.properties` (Tabris/Java).

### Live editing & media capture

The Live tab opens a local app through the editor's loopback proxy (or another
origin through the bridge script), applies inline `!important` style overrides
and copies them back as CSS. **Capture ▾** offers full-page screenshot, drawn
box screenshot, and video recording with an optional interaction-dot overlay
for clicks, holds and key presses.

## For AI agents

This repository is intentionally agent-friendly: the state model is plain data,
the layout/MCP layer is pure, and every design can be read and written without
a browser.

- **Read this first:** [`src/format.ts`](src/format.ts) (`.slate` grammar),
  [`src/model.ts`](src/model.ts) (document types), [`src/layout.ts`](src/layout.ts)
  (resolved rectangles), [`src/checks.ts`](src/checks.ts) (design findings).
- **Use the MCP server:** [`mcp/slate-layout.ts`](mcp/slate-layout.ts) exposes
  layout, editing and export tools over stdio. Tools take a design inline
  (`design`) or from a file (`path`); node ids are index paths (`0`, `0.1`,
  `0.2.1`) and stay stable while the structure does.
- **Use the CLI:** `bun run slate --help` prints `fmt`, `check`, `render`,
  `flow export` and `convert` for shell-based agents and CI.

```json
{
  "mcp": {
    "slate-layout": {
      "type": "local",
      "command": ["bun", "/path/to/design-editor/mcp/slate-layout.ts"]
    }
  }
}
```

| MCP tool                                                   | What it does                                                          |
| ---------------------------------------------------------- | --------------------------------------------------------------------- |
| `layout_compute`                                           | Every node's resolved world rectangle in tree order (stacks resolved) |
| `layout_node`                                              | One node by id: local/world rect, style, text, children               |
| `layout_check`                                             | Overflow, unknown `@tokens`, empty sizes, sibling overlaps            |
| `layout_place`                                             | Move/resize a node and return the updated design                      |
| `layout_stack`                                             | Make a frame's children a row/column stack, or unstack                |
| `layout_fit`                                               | The zoom/pan a viewport of a given size would get                     |
| `flow_overview`, `flow_link`, `flow_screen`, `flow_export` | Read and edit screen states, links and flow exports                   |
| `form_import`, `form_export`, `form_check`                 | JSONForms layouts and validation                                      |
| `mock_export`                                              | Render screens as SVG mock sheets                                     |
| `node_add`, `node_update`, `node_delete`                   | Add, edit and delete layers in the design                             |
| `token_set`, `component_create`                            | Set tokens and make reusable components                               |
| `checks_run`                                               | Run the editor's design checks (text or JSON)                         |
| `render_png`                                               | Render a screen/state as PNG image content (or to a file)             |
| `i18n_export`                                              | Export form messages as `messages.json` or `.properties`              |

- **Invariants:** `.slate` serialization is deterministic (sorted keys, stable
  numbers); pure modules (`model`, `layout`, `format`, `flow`, `checks`,
  `components`, `viewport`, `i18n`, `agent`) have no DOM dependencies; the
  editor is dependency-free TypeScript served by Bun.
- **Test/verify:** `bun test` (unit tests in `test/`), `bun run typecheck`,
  `bun run build`, `bun run bench`.
- **Read the docs as text:** every page in [`docs/`](docs/) is plain Markdown;
  [`docs/README.md`](docs/README.md) is the index.

## Documentation

| Page                                         | What it covers                                                           |
| -------------------------------------------- | ------------------------------------------------------------------------ |
| [Design editor](docs/design-editor.md)       | Canvas, views, themes, component looks, settings and the `.slate` format |
| [Projects](docs/projects.md)                 | Workspaces, templates, git history, codebases, autosave and API          |
| [Screens, states and links](docs/screens.md) | Flow model, Screens tab, preview mode and viewport adaptation            |
| [Comments](docs/comments.md)                 | Markdown review notes and Mermaid comment syntax                         |
| [JSONForms layouts](docs/jsonforms.md)       | Import/export, MUI control inference, messages and i18n                  |
| [egui apps](docs/egui.md)                    | Rust egui export and import                                              |
| [Icons](docs/icons.md)                       | Icon layers and the MUI/Iconify browser                                  |
| [Live UI editing](docs/live.md)              | Running apps, bridge, CSS overrides and media capture                    |
| [Keyboard shortcuts](docs/shortcuts.md)      | Every shortcut                                                           |
| [Development](docs/development.md)           | Running, testing, building, deploying and MCP                            |
| [Changelog](docs/changelog.md)               | User-visible changes, newest first                                       |

## Shortcuts

Press `?` in the editor for the full table. Highlights: `V` select, `H` pan,
`F` frame, `R` rect, `O` ellipse, `T` text, `I` icon, `M` image, `C` comment,
`P` preview, `Cmd/Ctrl+S` save (also while typing), `Cmd/Ctrl+K` command
search, `Cmd/Ctrl+J` agent, `?` shortcuts. While editing text: `Enter` commits,
`Shift+Enter` adds a line break and `Esc` cancels.
