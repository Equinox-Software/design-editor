# Changelog

User-visible changes to the Slate design editor, newest first. One section per
day with changes; internal work (refactors, tests, tooling, deployment) is left
out. The same page is rendered by the editor's **Docs** tab.

## 2026-12-23

### Added

- **Mock images** - export a screen or all of its states as a PNG from the
  Screens tab; states are drawn side by side with a title each.
- **Live UI editing** - the `Live` tab opens a running web app by URL and edits
  its UI in place: local apps are proxied automatically, other origins join
  through a bridge script, and the changes copy back as CSS.
- **Comments on the layout** - pin a note anywhere on the canvas and write it
  in Markdown with a live preview. Notes render in the comments panel, save
  with the design, travel in share links and undo like any other edit.
- **Mermaid diagrams** - fenced `mermaid` blocks in comments and docs render as
  flowcharts, sequence diagrams and pie charts; other diagram types fall back
  to their source.
- **Richer Markdown** - nested lists with task checkboxes, aligned tables,
  images, autolinks, strikethrough, setext headings, hard breaks and indented
  code, on top of the existing headings, code, quotes and emphasis.
- **Templates and starter designs** - pick a starter on the New project cards,
  or seed a git/folder import with one; your own `.slate` files in
  `.templates/` join the gallery.
- **Rust · egui target** - export a design as egui code and import egui builder
  code back onto the canvas.
- **JSONForms bundle export** - download the layout and data schema as one
  file that Open reads back in a single step.
- **Workspace history** - every workspace is a git repository with history,
  diffs and restore, and can be linked to the codebase its UI belongs to.
- **Projects tab** - create a workspace from a template or import one from a
  git URL or a local folder.
- **Screens and links** - screens, states and navigation links, edited on the
  canvas, in the inspector, the agent or the Screens tab, and exported as
  Mermaid or JSON.
- **Icons** - browse the complete MUI and Iconify catalogs, place icons as
  layers and edit them in the inspector.
- **Docs tab** - the repository documentation inside the editor.
- **JSONForms layouts** - import a ui schema with an optional data schema,
  preview each control as its MUI renderer, edit bindings and export back.
- **Overview** - every color, component and element in use with the exact path
  of each use; click a path to jump to the layer.
- **Themes** - light, dark and a company theme, edited as a color grid or
  pasted as JSON.
- **Desktop, tablet and phone** - the editor adapts at every size, with touch
  gestures and keyboard shortcuts.
- **Layout MCP** - agents can compute, check and edit `.slate` layouts through
  MCP tools.

### Changed

- The canvas updates layers in place instead of rebuilding them, so large
  designs stay smooth while dragging.
- Links between documentation pages now open in the Docs tab instead of
  pointing at a missing file.

### Fixed

- The editor works when it is served under a path prefix.
- The icon catalog is included in the static build.
- Theme changes keep native controls and the system preference in sync.
