# The design editor

Slate is a small visual design editor - dependency-free TypeScript
in the browser - built around one idea: design lives next to code as a
human-readable text file (`.slate`) on an infinite canvas.

```sh
bun run dev
```

`serve.ts` is a tiny Bun server: it bundles `src/main.ts` on the fly at
`/app.js` and serves the static files. Open <http://localhost:4780>. If that port is
taken, the server prints the one it picked instead; `PORT` sets another.

The editor can also be served behind a reverse proxy under a path prefix such
as `https://host/factory/editor/`. All browser-facing URLs are relative to the
page, so open the page with the trailing slash (`/factory/editor/`) and they
resolve inside the prefix instead of one level above it; the Docs tab follows
the page base the same way.

## Visual identity

Slate's chrome is built around four color roles: warm **paper** surfaces over
the dotted canvas, **ink** for text and active pills, **cobalt** for primary
actions and selection, and **sun** yellow for pins and handles. The mark is a
stack of offset sheets with a selected cobalt frame and a sun handle
(`favicon.svg`); the horizontal lockup is
[`docs/assets/slate-lockup.svg`](assets/slate-lockup.svg) and heads the README.
The serif wordmark uses a local serif stack only for the brand and empty-state
intro; the working UI stays in the sans UI font.

Custom themes replace the core colors while the mark and wordmark keep their
ink, paper, cobalt and sun palette, so the editor stays recognizable in light,
dark and company themes.

## Finding your way

| Where | What is there |
| --- | --- |
| Top left | The folder with the [projects](projects.md), and the file menu: open, save, share, [PDF export](pdf-export.md), find, version history, push. |
| `Canvas` | The design with its layers (left) and the inspector (right). `\` hides both. |
| `Screens` | The [screen map](screens.md), [requirements and user stories](requirements.md), and the version history. |
| `Library` | Reusable components, color tokens, [icons](icons.md) and where everything is used. |
| `Live` | A [running web app](live.md), to edit in place or to capture. |
| Bottom left | The code (`.slate`, [JSONForms](jsonforms.md) and, with the egui look, [Rust](egui.md)) and the checks. |
| Bottom | The tools, the [agent](agents.md) and the [comments](comments.md). |
| Top right | Command search, the preview (`P`), theme and preview options, and the settings, which also open these pages. |

`Cmd+F` finds and replaces texts, layer names, colors and font sizes in the whole design.

## What you can do

- **Canvas** - pan (space+drag, middle mouse or the pan tool), zoom, marquee
  select, drag and resize layers. Dragging shows live x/y/w/h and distances to
  nearby layers; drag from the top or left edge ruler to place manual guides
  (drag them to move, double-click to remove).
- **Structure** - drag layers into frames and around in stacks, group and ungroup,
  even out spacing, snap to edges and centers, copy and paste between designs.
- **Search** - `Cmd+K` finds commands, screens and layers; a right click opens the
  menu for the selection.
- **Checks** - the button in the bottom-left corner shows a tick, a warning triangle or an
  error octagon with the number of findings, and opens the
  accessibility and design audit: a status summary, findings grouped by area
  (low contrast, links, pictures and fields a screen reader cannot name, missing or too long
  translations, cut-off text, small touch targets, clipped layers, layers that
  break on a device, missing tokens, flow and libraries) with explanations, and
  a click on a finding jumps to its layer. A clean design lists the areas that
  were checked.
- **Draw** - frames, rectangles, ellipses, text, icons and image placeholders
  (`F`, `R`, `O`, `T`, `I`, `M`); double-click text to edit, double-click empty
  canvas, a frame or a shape to add a text layer right there, or double-click a frame
  title to rename the screen in place. An image layer shows a placeholder until
  a picture is chosen, pasted from the clipboard or dropped onto the canvas.
- **Images and SVG** - image layers support contain, cover and fill fit, a
  focal point and a crop rectangle edited on the canvas. SVGs can be imported as
  editable layers from command search (`Import SVG as layers`), drag and drop or
  the convert button on an embedded SVG image; unsupported features fall back
  to one image layer.
- **Layers** - a tree with nesting, filter, rename, show/hide.
- **Inspector** - position, size, per-axis fixed/fill/hug sizing, min/max
  constraints, fill (hex or `@token`), radius, opacity, clipping, text
  properties (font family, line height, letter spacing and rich-text runs),
  stack layout (direction, gap, alignment, justification, wrapping, per-side
  padding), image fit/focus/crop, component properties and slots, and
  [responsive rules](screens.md#how-a-screen-adapts). With several layers
  selected, fill, radius, opacity and typography can be edited together.
- **Tokens** - named colors (`Library` tab); layers reference them with `@name`, so one change
  updates every user.
- **Usage** (`Library` tab) - every color, component and element in use with the exact path
  of each use; components are JSONForms controls (by MUI renderer) and nested
  module frames; click a path to jump to that layer.
- **Agent** - `Cmd+J` opens the [agent panel](agents.md); it understands local edits ("add a card",
  "radius to 16", "stack selection column gap 12"). Suggestions show a compact
  added / removed / changed layer preview first: toggle individual changes and
  apply or discard; an applied suggestion is one undo step and stays marked
  *To Review* until resolved.
- **Code view** - the live `.slate` source; edit it and apply.
- **JSONForms** - `Code` > `JSONForms` imports a JSONForms ui schema (plus a
  data schema) as a design, checks it and exports it back; the canvas previews
  each control as its MUI renderer (see [JSONForms layouts](jsonforms.md)).
- **Rust · egui** - `Code` > `Rust` exports the design as egui code for Rust
  apps (for designs with the egui look) and imports egui builder code back onto the canvas (see
  [egui apps](egui.md)).
- **Icons** - `Library` > `Icons` browses all Iconify sets, among them the
  complete MUI icons under their MUI names, with search across one set or all;
  an icon is a layer, placed with the tab or the icon tool (`I`) and
  edited in the inspector (see [Icons](icons.md)).
- **Files** (the file menu) - save/open `.slate` files, open JSONForms JSON files, share via
  URL hash, autosave to IndexedDB (migrating localStorage and falling back to
  it when needed). **Copy review link** adds
  `?view=review` to the share link: a read-only view with pan/zoom, preview,
  comments and checks, without editing tools or saving. Start the dev server
  with `--host` to share on your local network: **Share on local network** copies
  a review link on the LAN address for testing on a phone, and share links
  opened on localhost automatically use that address when available.
- **Undo history** (the clock beside Undo/Redo) - labeled undo steps with a timeline you
  can jump through (past and redoable future), plus periodic recovery
  snapshots in browser storage with a Restore button.
- **Settings** - see [below](#settings). The code views (Slate, JSONForms, Rust) open from the icon at
  the bottom-left corner of the canvas.
- **Keyboard and touch** - tool keys, undo/redo, duplicate, nudge, zoom and the
  `?` for all [shortcuts](shortcuts.md); the tool bar and tab bar are arrow-navigable single Tab
  stops. Controls show concise floating tooltips with their shortcuts, and the
  command palette footer lists its navigate, open and close keys. On touch, one
  finger drags and two fingers pinch-zoom.
- **Every screen size** - side panels on desktop (`\` hides them), drawers on
  tablets and a two-row top bar on phones.
- **Projects** - the folder at the top left lists projects from the workspace, the
  wizard creates one from a template or imports one from git or a local
  folder, and the open project file is saved back to its path (see
  [Projects](projects.md)).
- **Comments** - the comment tool (`C`) pins Markdown notes to the layout,
  with mermaid diagrams; they render in the comments panel and save with the
  design (see [Comments](comments.md)).
- **Live editing** - the `Live` tab opens a running web app by URL and edits
  its UI in place: local addresses are proxied automatically, other origins
  join through a bridge script, and the changes copy back as CSS (see
  [Live UI editing](live.md)).
- **Docs** - opened from the documentation and changelog links in settings;
  lists the Markdown pages in the repository's `docs/` directory and renders the
  selected one (see below).

## Components

`Create component` in a layer's menu makes it reusable. Copies are inserted from its menu or
from `Library` > `Components`, which also has the ready-made components of the
project's framework, and follow every later change of the main version. What you
change on a copy stays: its texts, colors, links and size. The menu of a copy can jump to the
main version, reset the copy's own changes, or detach it.

## Code fields

The `.slate`, JSON and Rust fields suggest words while you type, mark every mistake with
its reason, and have their own undo, find and replace, and `Prettify`. The keys are listed in
[Shortcuts](shortcuts.md#code-fields). Nothing changes on the canvas until you press `Apply`.

## Settings

The settings hold snapping, the grid, arrow key steps, notifications, automatic saving and its
interval, the devices, the font and coding agents, with links to the documentation, the
changelog, the shortcuts and the theme panel. The look and git repository of
the open project come first. They are stored in the browser, per address.

**Font** takes your own `.ttf` or `.otf` files for the editor and the PDF. They stay in the browser.

**Install** makes the editor an app with its own window. It opens `.slate` files and starts
without its server or a network; projects need the server.

## The Docs view

The docs page is intentionally small and has three pieces (it opens from the
links in settings and has a back button to settings):

1. `serve.ts` exposes the documentation over HTTP:
   - `GET /api/docs` - JSON list of `{ slug, title }` (title = first `#`
     heading), README first.
   - `GET /api/docs/<slug>` - the Markdown of `docs/<slug>.md`.
   Slugs are restricted to `[a-z0-9-]`, so the endpoints can only read files
   inside `docs/`.
2. `src/exchange/markdown.ts` renders Markdown - headings, paragraphs, fenced and
   indented code, nested lists with task items, tables with alignment,
   blockquotes, rules, links, images, autolinks and inline emphasis - always
   HTML-escaped, so a document can never inject markup. Fenced `mermaid`
   blocks go through `src/exchange/mermaid.ts` (flowcharts, sequence diagrams, pie) and
   fall back to code for unsupported diagram types.
3. `src/features/docs/docs.ts` builds the sidebar, fetches the selected page and renders it
   into the panel; `main.ts` wires the tab to the existing panel switching.

Adding a page is just adding a Markdown file to `docs/` - it shows up in the
sidebar on the next reload. The project changelog is one of these pages
([`docs/changelog.md`](changelog.md)).

## Theme

The editor chrome is themed globally: **Light**, **Dark** or a **Custom** theme
written by a company. It is chosen in the panel `Theme and screens`.

- Light and dark are CSS presets: `:root` holds the light palette,
  `:root[data-theme="dark"]` the dark one, all as custom properties.
- A custom theme is nine core colors (`bg`, `surface`, `surface-2`, `text`,
  `muted`, `border`, `accent`, `accent-soft`, `danger`). `src/core/theme.ts` derives
  every dependent variable from them - readable text on the accent, hover
  shades, the grid dots, shadows, hairlines - and applies them inline on
  `<html>`. The panel's color grid edits them live, and the same colors can be
  pasted as JSON:

  ```json
  {
    "colors": {
      "bg": "#f3efe6",
      "surface": "#fffdf8",
      "text": "#22343a",
      "accent": "#0f6f7a"
    }
  }
  ```

  Omitted colors fall back to the base preset, which is picked from the
  background's luminance.
- A company default ships as `company-theme.json` next to `index.html` (see
  `company-theme.example.json`). It applies only when the user
  has not chosen a theme; the choice is saved in `localStorage` under
  `slate.theme`, and an inline script applies it before the first paint.

## Component looks and frameworks

A **look** shows the design the way a UI library draws it: `Tabris`, `Material (MUI)`,
`daisyUI (Tailwind)` or `egui (Rust)`. Choose it in the settings, for the open project or for
all designs without a look of their own. It restyles colors, corners, shadows and fonts to the
library's default light theme, also in exported pictures. Sizes and positions stay as designed,
and the document is not changed. `As designed` switches it off.

Every project also chooses a **framework** on its project card: `MUI (React)`, `egui (Rust)` or
`daisyUI (Tailwind)`. It decides which ready-made components there are, and it is the look of a
project that has not set another one.

The **Components** library lists the components the selected framework has -
buttons, fields, selects, checkboxes, radios, switches, sliders, chips, cards,
dialogs, alerts, tabs, menus, lists, avatars, progress bars, spinners, rails,
dividers, tooltips, tables and skeletons, as far as the framework offers them.
Click one to add a ready-made layer to the canvas or inside the selected frame;
the inspector's component picker and command search offer the same set. If a
design uses a component the chosen framework lacks (for example a table or an
alert in an `egui` project), switching to that framework asks first and lists
the missing components; the layers stay, but that framework has no look for
them and the inspector marks them.

Layers are recognized by name, size and content (`src/core/components.ts`): a layer
named `... button`, a small box with one centered label, or a low linked box is
a button; `... field`, `Search ...` or `Input` is a text field; `Chip`, `Card`,
`Dialog`, `Table`, `Divider`, `Progress` and the parts of JSONForms controls
work the same way. Dark or saturated fills become the library's primary color,
light ones its neutral variant. If the guess is wrong, choose the component in
the inspector's `Responsive` section, or write `component button` (or
`component none`) in the file. Fonts are used only when they are installed;
nothing is downloaded. The styles are in `src/core/looks.ts`.

## The .slate format

A line-based, human-readable design language (see `samples/`):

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
}
```

Nodes are `frame|rect|ellipse|text|icon|image "name" [x y w h] { ... }` and nest. `#` starts a
comment line. Inside the braces:

| Property | Meaning |
| --- | --- |
| `fill`, `radius`, `opacity`, `border <color> <width>` | The look of a box. Colors are hex or `@token`. |
| `size <px> [weight]`, `color`, `align`, `text "..."` | Text. The layer name is the text unless `text` is given. |
| `icon iconify <set> <name>` | The icon of an [icon layer](icons.md). |
| `image "name"` | A picture, kept once per file as `image-data "name" data:image/...`. |
| `stack <row\|column> gap <n> pad <n>`, `wrap` | Lays out the children. |
| `resize <x> <y>`, `hide-on <devices>` | How the layer [adapts](screens.md#how-a-screen-adapts). |
| `sizing <x> <y>`, `min-w`, `max-w`, `min-h`, `max-h`, `clip`, `unclip` | Fixed, `fill` or `hug` sizes, their limits, and cutting off what sticks out. |
| `align`, `justify`, `pad-top/right/bottom/left` | More for a stack. |
| `key "..."` | The key of a text in the [message files](translations.md) of the app. |
| `font-family`, `line-height`, `letter-spacing`, `runs` | More for text; `runs` are its bold, colored or linked parts. |
| `image-fit`, `image-focus`, `image-crop` | How a picture fills its layer. |
| `component <name>` | Which component a [look](#component-looks-and-frameworks) draws. |
| `hidden` | Not shown. |
| `screen "id"`, `state "name"`, `start` | Makes a root frame a [screen](screens.md). |
| `link "Screen" [state "..."] [when "..."]`, `or ...` | Where a click leads, and [under which condition](screens.md#conditions). |
| `tracks "KEY"` | The [requirement](requirements.md) it covers. |
| `task "..."` | Work left for an [agent](agents.md). |
| `master "name"`, `instance "name"`, `set "part" ...` | A [component](#components), a copy of it, and what the copy changes. |
| `properties`, `props`, `slot` | The properties of a component, their values on a copy, and its named slots. |
| `source "..."` | The code a screen was drawn from. |
| `jf <json>` | A [JSONForms](jsonforms.md) element. |

A document also holds `token` lines, the JSONForms data schema (`jf-data { ... }`) and
`story` blocks (see [User stories](screens.md#user-stories)). `use "file"`
shares the tokens and components of another file, and `guide x <n>` or `guide y <n>` is a ruler
guide. Only values that differ from the defaults are written. Unknown properties are skipped,
and the code view marks them.

Comments also live in the document: `comment <x> <y> [author "..."] [resolved]
{ ... }` holds a Markdown review note (mermaid diagrams included), serialized
before the layer tree - see [Comments](comments.md).

## Source layout

| File | Responsibility |
| --- | --- |
| `index.html`, `styles.css` | Markup and the design system (islands over the canvas). |
| `serve.ts`, `server/docs-server.ts` | Static server, bundling after a source change, docs endpoints. |
| `server/project-server.ts`, `server/git-remote.ts` | Projects, their versions, and pushing them. |
| `codebase/` | Reads Java pages, React components and JSONForms forms of a codebase and draws them. |
| `server/live-server.ts` | Proxy for local apps in the `Live` tab. |
| `server/agent-server.ts`, `workspace/editor-context.ts`, `server/t3.ts`, `mcp/` | Coding agents: T3 Code and MCP. |
| `server/atlassian.ts` | Reads from Jira and Confluence. |
| `server/document-server.ts` | Typesets the PDF. |
| `server/local-requests.ts` | Which requests come from this machine. |
| `sw.js`, `manifest.webmanifest`, `src/platform/app-shell.ts` | The installable app. |
| `src/main.ts` | Boots the editor, wires panels and tabs. |
| `src/core/state.ts` | The `Editor` store: document, selection, undo/redo. |
| `src/core/model.ts`, `src/core/format.ts` | Design document model and `.slate` parse/serialize. |
| `src/canvas/canvas.ts`, `src/canvas/interaction.ts`, `src/core/layout.ts` | Rendering, input handling, layout. |
| `src/core/snap.ts`, `src/core/structure.ts`, `src/core/clipboard.ts` | Snapping, grouping and spacing, copy and paste. |
| `src/features/inspector/panels.ts`, `src/canvas/layer-drag.ts`, `src/core/layer-drop.ts` | Layers, inspector, tokens, comments and the `Screens` tab. |
| `src/core/components.ts`, `src/core/looks.ts` | Which component a layer is, and how a look draws it. |
| `src/core/instances.ts`, `src/features/components/component-view.ts` | Reusable components. |
| `src/core/flow.ts`, `src/exchange/graph-layout.ts`, `src/exchange/screen-map.ts`, `src/exchange/bpmn.ts` | Screens and links, laying out graphs, the screen map and the BPMN process. |
| `src/core/translations.ts`, `src/features/translations/translations-view.ts` | Texts, languages and message files. |
| `src/core/stories.ts`, `src/features/tracking/story-view.ts` | User stories. |
| `src/core/tracking.ts`, `src/features/tracking/tracking-view.ts` | Requirements. |
| `src/core/viewport.ts`, `src/canvas/preview.ts`, `src/core/devices.ts` | Responsive rules, preview mode and the devices. |
| `src/core/checks.ts`, `src/core/accessibility.ts`, `src/core/find.ts`, `src/core/compare.ts` | Design checks, find and replace, comparing versions. |
| `src/exchange/report.ts`, `src/exchange/report-tex.ts`, `src/exchange/report-diagram.ts`, `src/features/document/document-view.ts` | The PDF export. |
| `src/features/projects/projects.ts`, `src/features/projects/file-session.ts`, `src/features/versions/history-view.ts`, `src/features/versions/git-view.ts` | Projects, saving, history and pushing. |
| `src/features/code/code-field.ts`, `src/exchange/code-text.ts`, `src/exchange/highlight.ts` | Code fields and syntax colors. |
| `src/exchange/jsonforms.ts`, `src/core/jsonforms/form-layout.ts`, `src/exchange/egui.ts` | JSONForms and egui code from and to designs. |
| `src/features/agent/agent.ts`, `src/core/agent-tags.ts`, `src/features/agent/agent-view.ts` | The built-in agent, tags and tasks. |
| `src/features/live/live.ts`, `src/features/live/live-bridge.ts`, `src/features/live/live-capture.ts` | The `Live` tab. |
| `src/core/icons.ts`, `src/core/mui-icons.ts`, `src/features/icons/icon-browser.ts` | Icons. |
| `src/exchange/markdown.ts`, `src/exchange/mermaid.ts`, `src/features/docs/docs.ts` | Markdown and Mermaid rendering, the `Docs` tab. |
| `src/features/settings/settings.ts`, `src/core/theme.ts`, `src/core/fonts.ts` | Settings, themes and fonts. |
| `src/ui/commands.ts`, `src/ui/palette.ts`, `src/ui/menu.ts`, `src/ui/alert.ts` | Command search, menus and messages. |
| `src/features/agent/agent-diff.ts`, `src/core/edit.ts`, `cli/cli.ts`, `src/exchange/raster.ts` | Agent change previews and partial apply, pure MCP editing operations, the `slate` CLI and the dependency-free PNG rasterizer. |
| `src/platform/design-storage.ts`, `src/features/versions/recovery.ts`, `src/core/history.ts` | IndexedDB design storage with localStorage fallback/migration, recovery snapshots and labeled undo history. |
| `src/core/library.ts`, `src/exchange/svg-import.ts`, `src/features/live/live-shot.ts`, `src/platform/rasterize.ts` | Shared design files, SVG import, screenshots of live pages, and PNG export in the browser. |
