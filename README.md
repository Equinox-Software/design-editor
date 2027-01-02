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
bun run dev          # serves the editor on port 4780 (PORT=xxxx sets another)
bun run check        # types, lint, format and all tests
bun test             # only the tests
bun run bench        # render benchmark
bun run perf:smoke   # real Chromium load, drag and panel-switch budgets
bun run build        # static export into dist/ (index.html is self-contained)
npm run build:npm    # the same without Bun installed
```

Open <http://localhost:4780>. When that port is taken, the server picks another one
and prints it; `PORT=5000 bun run dev` sets it yourself. Keep to one port: the browser
stores settings and unsaved designs per address. `bun run dev` bundles the TypeScript
on the fly, so there is no build step while developing. To try Slate or a design on a
phone or another device on the same Wi-Fi, start with `bun run dev --host` (or
`HOST=0.0.0.0 bun run dev`), open the printed `Network:` URL, and use **Share on
local network** to copy a review link on that address.

### Use it from a bookmark, without a server

Slate also builds into a single HTML file that the browser opens straight from disk, also
offline:

1. Build it in the folder with this README. [Node.js](https://nodejs.org) is enough, Bun does not have to be
   installed:

   ```sh
   npm run build:npm
   ```

   This gets the dependencies and builds, with a copy of Bun that `npx` downloads for it. The
   same in single steps is `npx bun install` and `npx bun run build`, and with
   [Bun](https://bun.sh) installed `bun install` and `bun run build`.

2. Open `dist/index.html` in the browser: double-click it, or drag it into a window. The
   address starts with `file://`.
3. Bookmark that page with `Ctrl+D` (`Cmd+D` on a Mac).

With [Bun](https://bun.sh) installed, `bun run setup` does the building and also lets the computer fetch new versions every
day, on Windows and Linux. The settings of Slate turn that off again.

The page tells when a newer version is published and changes to it by itself, see
[Updates](docs/design-editor.md#updates). The file and the bookmark stay as they are. To keep it elsewhere, copy only `index.html`, since
nothing else in `dist/` is needed, and bookmark the copy. Do not keep files of your own in
`dist/`: every build empties it.

The open design and the settings are kept in that browser. Save designs you want to keep as
`.slate` files (`Ctrl+S` / `Cmd+S`), because clearing the browser data removes them. Projects,
screens from code, the proxy for live apps, agents and the PDF export need the server
(`bun run dev`).

### Desktop downloads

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

**Settings** - one searchable page for the open project, language, theme, font,
canvas, saving, devices, connections and help.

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
- **Looks** - show the design the way Tabris, MUI, daisyUI or egui draws its
  buttons, fields and cards. A project can have a look of its own.
- **Screens, states & links** - every root frame is a screen; root frames sharing
  an id are states. The Screens tab draws them as a map
  or as a BPMN 2.0 process, lists states and connections, flags dangling links and unreachable screens, exports Mermaid,
  JSON or `.bpmn`, and exports screens/states as PNG sheets. A link can lead to different
  screens, each under its own condition.
- **User stories & requirements** - steps through the screens, recorded by clicking
  through the preview, and layers connected to epics, stories and pages from Jira
  and Confluence. See [Screens](docs/screens.md#user-stories) and
  [Requirements](docs/requirements.md).
- **PDF export** - the design as a document with the map, states, stories and
  comments, typeset with LaTeX. See [Export as PDF](docs/pdf-export.md).
- **Preview** - press `P` or `▶`: links navigate, and every device of
  your list, all side by side or any custom width are one click away.
- **Texts & translations** - every text with its key in every language, and
  message files for React and Tabris. See [Translations](docs/translations.md).
- **Checks** - the button in the bottom-left corner shows a tick, a warning triangle
  or an error octagon with the count, and lists low contrast, links, pictures and
  fields without a name, missing translations, cut-off text, small touch targets,
  clipped layers, missing tokens, broken viewports and flow problems. Each one says what to
  do, and most can be fixed with one click.
- **Tokens, themes & usage** - named colors (`@ink`, `@paper`), live token
  updates, light/dark/company themes (`company-theme.json`), and a Usage view
  showing where every color, component and element is used.
- **Projects** - create from templates, import from git or a folder, connect a
  codebase, save with `Cmd+S` / `Ctrl+S` (also while typing), see every save as
  a git version, compare/restore history, push to GitHub, GitLab, Bitbucket or another git
  server, and optionally autosave after a configurable interval.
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
- **Installable** - install Slate from the settings as an app with its own window;
  it then starts without its server or a network.

A static copy of the editor (`bun run build`) works without the server, but has no
projects, no screens from code, no proxy for live apps, no agents and no PDF export.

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

| Folder                                     | What it holds                                                                         |
| ------------------------------------------ | ------------------------------------------------------------------------------------- |
| `src/core/`                                | The design itself: model, `.slate` format, layout, components, screens, checks, texts |
| `src/exchange/`                            | Images, PDF, SVG, egui, Mermaid, BPMN and Markdown from and to designs                |
| `src/canvas/`, `src/features/`, `src/ui/`  | The canvas, one folder for each panel, and the parts they share                       |
| `src/api/`, `src/platform/`, `src/shared/` | Requests to the server, what the browser offers, and what both sides need             |
| `server/`, `workspace/`                    | Answering the editor, and projects with their versions on disk                        |
| `codebase/`                                | Finding and drawing the screens of Tabris/Java and React apps                         |
| `mcp/`, `cli/`                             | Tools for coding agents and the `slate` command                                       |

Which folder may import from which is fixed, and a test checks it. See
[Architecture](docs/development.md#architecture) for the rules and where a change goes.

The canvas reconciles its DOM: layers keep their elements between renders and
only changed properties are written. Panels cache on the document revision, so
re-renders are cheap. Pure modules are DOM-free and directly unit-tested.

### The `.slate` format

A line-based, human-readable design language. See `samples/` for
`moonbox.slate`, `reisetipps.slate`, `search-form.slate`, `shop-flow.slate`,
`icons.slate` and `egui-app.slate`. `checks.slate` has one mistake of each
kind, to try out the design checks:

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
layer can carry `link "Screen" [state "name"] [when "condition"]` with `or` lines for
other outcomes, `tracks "KEY"` for a requirement and `task "..."` for an agent.
Document level: `requirement "R-1" title "..."`, `story "name" { ... }` (user stories), `jf-data { ... }`
(JSONForms data schema), `jf-messages <json>` (i18n texts),
`image-data "name" data:...` and `comment <x> <y> [author "..."] [resolved] { ... }`
(Markdown review notes with Mermaid diagrams). `#` starts a comment line. The
parser reports errors with line numbers. Every property is listed in
[docs/design-editor.md](docs/design-editor.md#the-slate-format).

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
and copies them back as CSS. **Capture** offers full-page screenshot, drawn
box screenshot, and video recording with an optional interaction-dot overlay
for clicks, holds and key presses.

## For AI agents

This repository is intentionally agent-friendly: the state model is plain data,
the layout/MCP layer is pure, and every design can be read and written without
a browser.

- **Read this first:** [`src/core/format/`](src/core/format/) (`.slate` grammar),
  [`src/core/design/model.ts`](src/core/design/model.ts) (document types), [`src/core/geometry/layout.ts`](src/core/geometry/layout.ts)
  (resolved rectangles), [`src/core/checks/checks.ts`](src/core/checks/checks.ts) (design findings).
- **Use the MCP server:** [`mcp/slate-layout.ts`](mcp/slate-layout.ts) exposes
  layout, editing and export tools over stdio. Tools take a design inline
  (`design`) or from a file (`path`); node ids are index paths (`0`, `0.1`,
  `0.2.1`) and stay stable while the structure does.
- **Use the CLI:** `bun run slate --help` prints `fmt`, `check`, `render`,
  `export`, `flow export`, `requirements`, `diff` and `convert` for shell-based agents and CI.

- **Work beside the editor:** the agent panel (`Cmd+J`) hands an instruction or the
  tasks left on layers to T3 Code, and a running editor answers MCP over HTTP too. See
  [Agents](docs/agents.md).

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
| `editor_context`, `design_list`                            | The open design with its selection and tags, and every project        |
| `agent_tasks`, `agent_task_done`                           | Read the tasks on layers, and finish one                              |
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
| `code_export`                                              | Themes and screens as CSS, React with MUI or HTML with daisyUI        |
| `i18n_export`                                              | Export the texts in one language as `messages.json` or `.properties`  |

- **Invariants:** `.slate` serialization is deterministic (sorted keys,
  JSONForms metadata in its own order, stable numbers); pure modules (`model`, `layout`, `format`, `flow`, `checks`,
  `components`, `viewport`, `i18n`, `agent`) have no DOM dependencies; the
  editor is dependency-free TypeScript served by Bun.
- **Test/verify:** `bun test` (unit tests in `test/`), `bun run typecheck`,
  `bun run build`, `bun run bench`.
- **Read the docs as text:** every page in [`docs/`](docs/) is plain Markdown;
  [`docs/README.md`](docs/README.md) is the index.

## Documentation

| Page                                           | What it covers                                                                                |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------- |
| [Design editor](docs/design-editor.md)         | Canvas, views, themes, component looks, settings and the `.slate` format                      |
| [Projects](docs/projects.md)                   | Workspaces, templates, git history, pushing, codebases, autosave and API                      |
| [Screens, states and links](docs/screens.md)   | Flow model, conditions, user stories, screen map, preview mode and viewport adaptation        |
| [Requirements](docs/requirements.md)           | What a design has to do, written in it or from Jira and Confluence, and which layers cover it |
| [Export as PDF](docs/pdf-export.md)            | The design as a document, and the LaTeX it needs                                              |
| [Agents](docs/agents.md)                       | The built-in agent, tags and tasks, T3 Code and the MCP server                                |
| [Comments](docs/comments.md)                   | Markdown review notes and Mermaid comment syntax                                              |
| [JSONForms layouts](docs/jsonforms.md)         | Import/export, MUI control inference, messages and i18n                                       |
| [Texts and translations](docs/translations.md) | Keys and languages, and the message files of React and Tabris apps                            |
| [egui apps](docs/egui.md)                      | Rust egui export and import                                                                   |
| [Code for the web](docs/code-export.md)        | Themes and screens as CSS, React with MUI and HTML with daisyUI                               |
| [Icons](docs/icons.md)                         | Icon layers and the MUI/Iconify browser                                                       |
| [Live UI editing](docs/live.md)                | Running apps, bridge, CSS overrides and media capture                                         |
| [Keyboard shortcuts](docs/shortcuts.md)        | Every shortcut                                                                                |
| [Development](docs/development.md)             | Running, testing, building, deploying and MCP                                                 |
| [Changelog](docs/changelog.md)                 | User-visible changes, newest first                                                            |

## Shortcuts

Press `?` in the editor for the full table. Highlights: `V` select, `H` pan,
`F` frame, `R` rect, `O` ellipse, `T` text, `I` icon, `M` image, `C` comment,
`A` tag for the agent, `P` preview, `Cmd/Ctrl+F` find and replace, `Cmd/Ctrl+S` save (also while typing), `Cmd/Ctrl+K` command
search, `Cmd/Ctrl+J` agent, `?` shortcuts. While editing text: `Enter` commits,
`Shift+Enter` adds a line break and `Esc` cancels.

## Licenses of bundled files

- The fonts Inter and JetBrains Mono: SIL Open Font License 1.1 (texts in `fonts/`).
- The Material Icons from Iconify's set `ic`: Apache License 2.0.
