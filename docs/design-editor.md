# The design editor

Slate is a small visual design editor - dependency-free TypeScript
in the browser - built around one idea: design lives next to code as a
human-readable text file (`.slate`) on an infinite canvas.

```sh
bun run dev
```

`serve.ts` is a tiny Bun server: it bundles `src/main.ts` on the fly at
`/app.js` and serves the static files. Open the printed URL (a random port
unless `PORT` is set).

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

## What you can do

- **Canvas** - pan (space+drag, middle mouse or the pan tool), zoom, marquee
  select, drag and resize layers. Dragging shows live x/y/w/h and distances to
  nearby layers; drag from the top or left edge ruler to place manual guides
  (drag them to move, double-click to remove).
- **Structure** - drag layers into frames and around in stacks, group and ungroup,
  even out spacing, snap to edges and centers, copy and paste between designs.
- **Search** - `Cmd+K` finds commands, screens and layers; a right click opens the
  menu for the selection.
- **Checks** - the shield button in the bottom-left corner changes colour and
  shows a count when the design has warnings or errors, and opens the
  accessibility and design audit: a status summary, findings grouped by area
  (low contrast, cut-off text, small touch targets, clipped layers, layers that
  break on a device, missing tokens, flow and libraries) with explanations, and
  a click on a finding jumps to its layer. A clean design lists the areas that
  were checked.
- **Draw** - frames, rectangles, ellipses, text, icons and image placeholders
  (`F`, `R`, `O`, `T`, `I`, `M`); double-click text to edit, double-click empty
  canvas or a frame to add a text layer right there, or double-click a frame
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
- **Agent** - `Cmd+J` opens the chat; it understands local edits ("add a card",
  "radius to 16", "stack selection column gap 12"). Suggestions show a compact
  added / removed / changed layer preview first: toggle individual changes and
  apply or discard; an applied suggestion is one undo step and stays marked
  _To Review_ until resolved.
- **Code view** - the live `.slate` source; edit it and apply.
- **JSONForms** - `Code` > `JSONForms` imports a JSONForms ui schema (plus a
  data schema) as a design, checks it and exports it back; the canvas previews
  each control as its MUI renderer (see [JSONForms layouts](jsonforms.md)).
- **Rust · egui** - `Code` > `Rust` exports the design as egui code for Rust
  apps and imports egui builder code back onto the canvas (see
  [egui apps](egui.md)).
- **Icons** - `Library` > `Icons` browses the complete MUI icon set (five themes)
  and all Iconify collections, with a library toggle, search and per-set
  browsing; an icon is a layer, placed with the tab or the icon tool (`I`) and
  edited in the inspector (see [Icons](icons.md)).
- **Files** (`☰`) - save/open `.slate` files, open JSONForms JSON files, share via
  URL hash, autosave to IndexedDB (migrating localStorage and falling back to
  it when needed). **Copy review link** adds
  `?view=review` to the share link: a read-only view with pan/zoom, preview,
  comments and checks, without editing tools or saving. Start the dev server
  with `--host` to share on your local network: **Share on local network** copies
  a review link on the LAN address for testing on a phone, and share links
  opened on localhost automatically use that address when available.
- **History** (`◷` beside Undo/Redo) - labeled undo steps with a timeline you
  can jump through (past and redoable future), plus periodic recovery
  snapshots in browser storage with a Restore button.
- **Settings** (`⚙`) - a grouped sidebar (Editor, Projects, Appearance, Help)
  with one focused section at a time: canvas snapping and grid, keyboard nudge,
  project files and autosave, screens from code, theme and screen sizes, and
  links to the documentation, changelog and keyboard shortcuts. Navigate with
  the mouse or arrow keys, reset a single section or all settings. The code
  views (Slate, JSONForms, Rust) open from the icon at the bottom-left corner
  of the canvas.
- **Keyboard and touch** - tool keys, undo/redo, duplicate, nudge, zoom and the
  `?` for all [shortcuts](shortcuts.md); the tool bar and tab bar are arrow-navigable single Tab
  stops. Controls show concise floating tooltips with their shortcuts, and the
  command palette footer lists its navigate, open and close keys. On touch, one
  finger drags and two fingers pinch-zoom.
- **Every screen size** - side panels on desktop (`\` hides them), drawers on
  tablets and a two-row top bar on phones.
- **Projects** - the `Projects` panel summarises the workspace and lists each
  project with its design files, framework, codebase, live app and history;
  the wizard creates one from a template or imports one from git or a local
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

## The Docs view

The docs page is intentionally small and has three pieces (it opens from the
links in settings and has a back button to settings):

1. `serve.ts` exposes the documentation over HTTP:
   - `GET /api/docs` - JSON list of `{ slug, title }` (title = first `#`
     heading), README first.
   - `GET /api/docs/<slug>` - the Markdown of `docs/<slug>.md`.
     Slugs are restricted to `[a-z0-9-]`, so the endpoints can only read files
     inside `docs/`.
2. `src/markdown.ts` renders Markdown - headings, paragraphs, fenced and
   indented code, nested lists with task items, tables with alignment,
   blockquotes, rules, links, images, autolinks and inline emphasis - always
   HTML-escaped, so a document can never inject markup. Fenced `mermaid`
   blocks go through `src/mermaid.ts` (flowcharts, sequence diagrams, pie) and
   fall back to code for unsupported diagram types.
3. `src/docs.ts` builds the sidebar, fetches the selected page and renders it
   into the panel; `main.ts` wires the tab to the existing panel switching.

Adding a page is just adding a Markdown file to `docs/` - it shows up in the
sidebar on the next reload. The project changelog is one of these pages
([`docs/changelog.md`](changelog.md)).

## Theme

The editor chrome is themed globally: **Light**, **Dark** or a **Custom** theme
written by a company. It is chosen in the settings (`⚙`).

- Light and dark are CSS presets: `:root` holds the light palette,
  `:root[data-theme="dark"]` the dark one, all as custom properties.
- A custom theme is nine core colors (`bg`, `surface`, `surface-2`, `text`,
  `muted`, `border`, `accent`, `accent-soft`, `danger`). `src/theme.ts` derives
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
- The stylesheet uses Tailwind CSS and daisyUI on top of those variables.
  `src/styles.css` defines the Slate Tailwind theme (`font-display`,
  `bg-slate-surface`, `text-slate-muted`, `border-slate-border`,
  `bg-slate-accent`, brand colors and the island shadow) and daisyUI `light`
  and `dark` themes whose `base`, `primary`, `warning` and `error` tokens point
  at the same variables. That way daisyUI buttons, cards and badges and
  Tailwind classes follow Light, Dark and Custom themes together.

## Component looks and frameworks

Every project chooses a **Framework** in its project settings on the Projects
card: `MUI (React)`, `egui (Rust)` or `daisyUI (Tailwind)`. The canvas and
preview show the design's components in that framework's look, restyling
colors, corners, shadows and fonts to its default light theme; sizes and
positions stay as designed, and the document is not changed. The select in the
dock (and in the preview bar) switches the look directly; for a project file it
changes the project's framework. `As designed` switches the look off without
changing the project setting.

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

Layers are recognized by name, size and content (`src/components.ts`): a layer
named `... button`, a small box with one centered label, or a low linked box is
a button; `... field`, `Search ...` or `Input` is a text field; `Chip`, `Card`,
`Dialog`, `Table`, `Divider`, `Progress` and the parts of JSONForms controls
work the same way. Dark or saturated fills become the library's primary color,
light ones its neutral variant. If the guess is wrong, choose the component in
the inspector's `Responsive` section, or write `component button` (or
`component none`) in the file. Fonts are used only when they are installed;
nothing is downloaded.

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

Layers can also carry `resize`, `hide-on` and `wrap` for other screen sizes (see
[How a screen adapts](screens.md#how-a-screen-adapts)) and `component`. Stacks
can add `align`, `justify`, `pad-top/right/bottom/left`; layers can set `sizing`,
`min-w/max-w/min-h/max-h`, `clip`/`unclip`, `font-family`, `line-height`,
`letter-spacing`, `runs`, `image-fit`, `image-focus`, `image-crop`,
`properties`, `props` and `slot`. Manual ruler guides live at the top level as
`guide x <n>` or `guide y <n>`. Only values that differ from the defaults are
written.

Comments also live in the document: `comment <x> <y> [author "..."] [resolved]
{ ... }` holds a Markdown review note (mermaid diagrams included), serialized
before the layer tree - see [Comments](comments.md).

## Source layout

| File                                                              | Responsibility                                                                                                                |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `index.html`, `styles.css`                                        | Markup and the design system (islands over the canvas).                                                                       |
| `serve.ts`                                                        | Static server, bundling after a source change, docs endpoints.                                                                |
| `src/main.ts`                                                     | Boots the editor, wires panels and tabs.                                                                                      |
| `src/state.ts`                                                    | The `Editor` store: document, selection, undo/redo.                                                                           |
| `src/model.ts`, `src/format.ts`                                   | Design document model and `.slate` parse/serialize.                                                                           |
| `src/jsonforms.ts`                                                | JSONForms ui schema ⇄ design, MUI inference and form checks.                                                                  |
| `src/egui.ts`                                                     | egui (Rust) code ⇄ design.                                                                                                    |
| `src/canvas.ts`, `src/interaction.ts`, `src/layout.ts`            | Rendering, input handling, layout.                                                                                            |
| `src/components.ts`, `src/snap.ts`                                | Component looks, snapping.                                                                                                    |
| `src/structure.ts`, `src/clipboard.ts`                            | Grouping, spacing, moving between frames, copy and paste.                                                                     |
| `src/checks.ts`                                                   | The design checks.                                                                                                            |
| `src/commands.ts`, `src/palette.ts`, `src/menu.ts`                | Command search and menus.                                                                                                     |
| `src/viewport.ts`, `src/preview.ts`                               | Preview mode and its viewports.                                                                                               |
| `src/panels.ts`                                                   | Layers, inspector, tokens, comments and overview panels.                                                                      |
| `src/agent.ts`                                                    | The local command agent.                                                                                                      |
| `src/markdown.ts`, `src/mermaid.ts`, `src/docs.ts`                | Markdown and Mermaid rendering, the Docs view.                                                                                |
| `src/projects.ts`, `project-server.ts`                            | The Projects tab, its wizard and the workspace API.                                                                           |
| `codebase/scan.ts`, `codebase/react.ts`, `codebase/jsx.ts`        | Screens from code: Java/Tabris pages, JSONForms forms and React TSX/JSX components.                                           |
| `src/agent-diff.ts`, `src/edit.ts`, `src/cli.ts`, `src/raster.ts` | Agent change previews and partial apply, pure MCP editing operations, the `slate` CLI and the dependency-free PNG rasterizer. |
| `src/design-storage.ts`, `src/recovery.ts`, `src/history.ts`      | IndexedDB design storage with localStorage fallback/migration, recovery snapshots and labeled undo history.                   |
