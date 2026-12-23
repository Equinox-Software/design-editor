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
- **Overview** - every color and element in use with the exact path of each
  use; click a path to jump to that layer.
- **Agent** - `Cmd+J` opens the chat; it understands local edits ("add a card",
  "radius to 16", "stack selection column gap 12"). Results stay marked *To
  Review* until resolved.
- **Code view** - the live `.slate` source; edit it and apply.
- **JSONForms** - the `JSONForms` tab imports a JSONForms ui schema (plus a
  data schema) as a design, checks it and exports it back; the canvas previews
  each control as its MUI renderer (see [JSONForms layouts](jsonforms.md)).
- **Files** - save/open `.slate` files, open JSONForms JSON files, share via
  URL hash, autosave to localStorage.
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
2. `src/markdown.ts` renders the Markdown subset the docs use - headings,
   paragraphs, fenced code, lists, tables, blockquotes, links and inline
   emphasis - always HTML-escaped, so a document can never inject markup.
3. `src/docs.ts` builds the sidebar, fetches the selected page and renders it
   into the panel; `main.ts` wires the tab to the existing panel switching.

Adding a page is just adding a Markdown file to `docs/` - it shows up in the
sidebar on the next reload.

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

## Source layout

| File | Responsibility |
| --- | --- |
| `index.html`, `styles.css` | Markup and the design system (islands over the canvas). |
| `serve.ts` | Static server, on-the-fly bundling, docs endpoints. |
| `src/main.ts` | Boots the editor, wires panels and tabs. |
| `src/state.ts` | The `Editor` store: document, selection, undo/redo. |
| `src/model.ts`, `src/format.ts` | Design document model and `.slate` parse/serialize. |
| `src/jsonforms.ts` | JSONForms ui schema ⇄ design, MUI inference and form checks. |
| `src/canvas.ts`, `src/interaction.ts`, `src/layout.ts` | Rendering, input handling, layout. |
| `src/panels.ts` | Layers, inspector, tokens, comments and overview panels. |
| `src/agent.ts` | The local command agent. |
| `src/markdown.ts`, `src/docs.ts` | The Docs tab. |
