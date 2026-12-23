# The design editor

`design-editor/` is a small visual design editor - dependency-free TypeScript
in the browser - built around one idea: design lives next to code as a
human-readable text file (`.slate`) on an infinite canvas.

```sh
bun run design-editor/serve.ts    # or: bun run design
```

`serve.ts` is a tiny Bun server: it bundles `src/main.ts` on the fly at
`/app.js` and serves the static files. Open the printed URL (a random port
unless `PORT` is set).

The editor can also be served behind a reverse proxy under a path prefix such
as `https://host/factory/editor/`. All browser-facing URLs are relative to the
page, so open the page with the trailing slash (`/factory/editor/`) and they
resolve inside the prefix instead of one level above it; the Docs tab follows
the page base the same way.

## What you can do

- **Canvas** - pan (space+drag, middle mouse or the pan tool), zoom, marquee
  select, drag and resize layers.
- **Draw** - frames, rectangles, ellipses and text; double-click text to edit.
- **Layers** - a tree with nesting, rename, show/hide.
- **Inspector** - position, size, fill (hex or `@token`), radius, opacity, text
  properties and stack layout.
- **Tokens** - named colors; layers reference them with `@name`, so one change
  updates every user.
- **Overview** - every color, component and element in use with the exact path
  of each use; components are JSONForms controls (by MUI renderer) and nested
  module frames; click a path to jump to that layer.
- **Agent** - `Cmd+J` opens the chat; it understands local edits ("add a card",
  "radius to 16", "stack selection column gap 12"). Results stay marked *To
  Review* until resolved.
- **Code view** - the live `.slate` source; edit it and apply.
- **JSONForms** - the `JSONForms` tab imports a JSONForms ui schema (plus a
  data schema) as a design, checks it and exports it back; the canvas previews
  each control as its MUI renderer (see [JSONForms layouts](jsonforms.md)).
- **Rust · egui** - the `Rust` tab exports the design as egui code for Rust
  apps and imports egui builder code back onto the canvas (see
  [egui apps](egui.md)).
- **Icons** - the `Icons` tab browses the complete MUI icon set (five themes)
  and all Iconify collections, with a library toggle, search and per-set
  browsing; an icon is a layer, placed with the tab or the icon tool (`I`) and
  edited in the inspector (see [Icons](icons.md)).
- **Files** - save/open `.slate` files, open JSONForms JSON files, share via
  URL hash, autosave to localStorage.
- **Keyboard and touch** - tool keys, undo/redo, duplicate, nudge, zoom and the
  `?` shortcut sheet; the tool bar and tab bar are arrow-navigable single Tab
  stops. On touch, one finger drags and two fingers pinch-zoom.
- **Every screen size** - side panels on desktop, drawers on tablets and a
  bottom tool bar with a two-row top bar on phones.
- **Projects** - the `Projects` tab lists projects from the workspace, the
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
- **Docs** - the `Docs` tab lists the Markdown pages in the repository's
  `docs/` directory and renders the selected one (see below).

## The Docs tab

The docs page is intentionally small and has three pieces:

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
sidebar on the next reload. The design editor's own changelog is one of these
pages ([`docs/changelog.md`](changelog.md)).

## Theme

The editor chrome is themed globally: **Light**, **Dark** or a **Custom** theme
written by a company. The toggle sits at the right of the top bar.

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
  `design-editor/company-theme.example.json`). It applies only when the user
  has not chosen a theme; the choice is saved in `localStorage` under
  `slate.theme`, and an inline script applies it before the first paint.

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

Comments also live in the document: `comment <x> <y> [author "..."] [resolved]
{ ... }` holds a Markdown review note (mermaid diagrams included), serialized
before the layer tree - see [Comments](comments.md).

## Source layout

| File | Responsibility |
| --- | --- |
| `index.html`, `styles.css` | Markup and the design system (islands over the canvas). |
| `serve.ts` | Static server, on-the-fly bundling, docs endpoints. |
| `src/main.ts` | Boots the editor, wires panels and tabs. |
| `src/state.ts` | The `Editor` store: document, selection, undo/redo. |
| `src/model.ts`, `src/format.ts` | Design document model and `.slate` parse/serialize. |
| `src/jsonforms.ts` | JSONForms ui schema ⇄ design, MUI inference and form checks. |
| `src/egui.ts` | egui (Rust) code ⇄ design. |
| `src/canvas.ts`, `src/interaction.ts`, `src/layout.ts` | Rendering, input handling, layout. |
| `src/panels.ts` | Layers, inspector, tokens, comments and overview panels. |
| `src/agent.ts` | The local command agent. |
| `src/markdown.ts`, `src/mermaid.ts`, `src/docs.ts` | Markdown and Mermaid rendering, the Docs tab. |
| `src/projects.ts`, `project-server.ts` | The Projects tab, its wizard and the workspace API. |
