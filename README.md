# Slate design editor

A small visual design editor built around one idea: design lives next to
code as a human-readable text file, on an infinite canvas, with layers, an
inspector, tokens and an agent at your side.

Everything here is dependency-free TypeScript running in the browser:

```sh
bun install
bun run dev
```

Then open the printed URL (a random port unless `PORT` is set).

## What you can do

- **Canvas**: pan (space+drag, middle mouse or the pan tool), zoom (Cmd+scroll,
  pinch, the zoom controls), marquee select, drag, resize with handles.
- **Draw**: frames, rectangles, ellipses, text, icons and image placeholders
  (`F`, `R`, `O`, `T`, `I`, `M`). Double click text to edit it in place, double
  click empty canvas or a frame to add text there, or double-click a frame
  title on the canvas to rename the screen. Image layers get their picture from
  the inspector.
- **Snapping**: a dragged layer catches the edges and centers of its parent frame
  and of the layers beside it (`Alt` or the settings turn it off); `Center ↔`
  and `Center ↕` in the inspector center it at once.
- **Structure**: drag a layer into another frame or to a new place in a stack,
  group and ungroup (`Cmd+G`), even out the space between layers, and copy, cut
  and paste layers between designs.
- **Search**: `Cmd+K` finds commands, screens and layers; a right click opens the
  menu for the selection.
- **Checks**: the `Checks` tab lists low contrast, cut-off text, small touch
  targets, clipped layers, layers that break on a device, missing tokens and
  flow problems. Click a finding to jump to its layer.
- **Component looks and frameworks**: each project picks a framework (MUI,
  egui or daisyUI) in its project settings, and the Library's Components tab
  adds ready-made buttons, fields, cards and more for that framework. Switching
  to a framework that lacks a component warns first. It only changes the look,
  not the design. See
  [docs/design-editor.md](docs/design-editor.md#component-looks-and-frameworks).
- **Layers**: tree with nesting, filter, rename (double click), show/hide.
- **Inspector**: position, size, fill (hex or `@token`), radius, opacity, text
  properties, responsive rules, and stack layout (row/column, gap, padding, wrap)
  for frames.
- **JSONForms**: `Code` > `JSONForms` imports a JSONForms ui schema (with an
  optional data schema) as a design, lists problems and exports the canvas
  back to a ui schema. Controls are previewed as the MUI component the
  JSONForms material renderers would use, and a layer's binding (type, scope,
  label, options, rule) is edited in the inspector. See
  [docs/jsonforms.md](docs/jsonforms.md).
- **Rust · egui**: `Code` > `Rust` exports the design as an egui module
  (tokens as `Color32` constants, one function per screen, stacks as
  `ui.horizontal`/`ui.vertical`, text as headings/labels, buttons) and imports
  egui builder code back onto the canvas. See [docs/egui.md](docs/egui.md).
- **Theme**: light, dark or a custom company theme in the settings (`⚙` in the
  top bar) - nine brand colors, edited as a grid or pasted as JSON. A
  `company-theme.json` next to `index.html` is the default until someone picks
  their own (see `company-theme.example.json`).
- **Tokens**: named colors (`Library` tab); layers reference them with `@name`,
  so changing a token updates every layer using it.
- **Usage**: `Library` > `Usage` lists every color, component and element in
  use with the exact screen/module path of each use - components are JSONForms
  controls (by their MUI renderer) and nested frames (modules) - click a path
  to jump to that layer on the canvas.
- **Icons**: `Library` > `Icons` browses the complete MUI icon set (all five
  themes) and every Iconify collection, toggling between the two, with search
  and per-set browsing. An icon is a layer (`I` places the last pick), edited
  in the inspector like any other layer. See
  [docs/icons.md](docs/icons.md).
- **Screens**: the `Screens` tab maps the app - every root frame is a screen,
  frames sharing a screen id are states, and a layer's `link` is navigation.
  It draws the flow graph, lists each screen's states and connections, flags
  dangling links, unknown states and unreachable screens, and exports Mermaid
  or JSON. A screen (or one state) can also be exported as a PNG image, with
  the states drawn side by side under their titles. Screens and states can be
  added right there. `L` links the selection by
  clicking a target screen; the inspector edits screen id, state and start.
  See [docs/screens.md](docs/screens.md).
- **Preview**: `▶` (or `P`) runs the design as an app - links navigate, and the
  screen's state and the viewport (phone, tablet, desktop, all three at once or any
  width) can be switched from the preview bar or the settings panel. See [docs/screens.md](docs/screens.md).
- **Live**: the `Live` tab opens a running web app by URL and edits its UI in
  place. Local addresses are proxied through the editor server so their DOM is
  reachable directly; any other origin joins through the bridge script. Pick an
  element, change its styles, and copy the result back as CSS. See
  [docs/live.md](docs/live.md).
- **Agent**: `Cmd+J` opens the chat. It understands local commands like "add a
  card", "duplicate", "3 variants", "radius to 16", "stack selection column
  gap 12", "align center". Results are marked *To Review* until you resolve
  them.
- **Comments**: the comment tool (`C`) pins a note anywhere on the canvas. Notes
  are full Markdown with mermaid diagrams (flowchart, sequence, pie), show a
  live preview while typing, render in the comments panel, and are saved with
  the design. See [docs/comments.md](docs/comments.md).
- **Code view**: `Code` > `Slate` shows the live `.slate` source; edit it and hit
  Apply to change the design from text.
- **Files** (`☰`): Save downloads a `.slate` file (or writes back to the project file
  that is open), Open reads one, Share copies a link that carries the whole
  design in the URL hash. The current design is also auto-saved to
  localStorage.
- **Projects**: the `Projects` tab lists design workspaces from the workspace
  root (`~/.local/share/slate/projects`, or `SLATE_PROJECTS`). The wizard
  creates a project from a template or imports one from a git URL or a local
  folder, and opening a project file makes Save write back to it. Every
  workspace is versioned with git (History shows, diffs and restores saved
  versions) and can be connected to the codebase its UI belongs to. See
  [docs/projects.md](docs/projects.md).
- **Settings and docs**: the settings page (`⚙`) holds the workspace defaults
  and links to the documentation (Markdown pages in the repository's `docs/`
  directory, served by `serve.ts`) and the [changelog](docs/changelog.md). The
  code views open from the code icon at the bottom-left corner of the canvas.

## Desktop, tablet and phone

The editor fills the window at every size, with the chrome adapting:

- **Desktop** - the layers tree and the inspector sit beside the canvas.
- **Tablet** - both become slide-in drawers toggled from the dock (`Layers`,
  `Inspector`), so the canvas keeps the width.
- **Phone** - the top bar folds into two rows (the tab strip scrolls), the tool
  bar sits above the dock, and panels fill the screen.

Touch works throughout: one finger drags, selects and draws, two fingers
pinch-zoom and pan, and touch targets grow on coarse pointers.

## The .slate format

A line-based, human-readable design language (see `samples/` - `moonbox.slate`,
`reisetipps.slate` (a Bodensee Guide built from the real reisetipps-sv theme),
`search-form.slate`, a JSONForms MUI search form, `shop-flow.slate`, a linked
shopping flow, and `icons.slate`, an icon sheet):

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

Nodes are `frame|rect|ellipse|text "name" [x y w h] { ... }` and nest. Inside the
braces: `fill`, `radius`, `opacity`, `border <color> <width>`, `stack <row|column>
gap <n> pad <n>`, `wrap`, `resize <x> <y>`, `hide-on <devices>`,
`component <name>` (see [docs/screens.md](docs/screens.md#how-a-screen-adapts)
and [docs/design-editor.md](docs/design-editor.md#component-looks)), `hidden`, `jf <json>` (a JSONForms ui schema element), and for
text `size <px> [weight]`, `color`, `align`, `text "..."`. Root frames add
`screen "id"`, `state "name"` and `start`; any layer can carry `link "Screen"
[state "name"]` as its navigation target. `#` starts a comment line. At document
level, `jf-data { ... }` holds the JSONForms data schema as a JSON block, and
`comment <x> <y> [author "..."] [resolved] { ... }` holds a Markdown review note
(see [docs/comments.md](docs/comments.md)). The parser (`src/format.ts`)
reports errors with line numbers.

## Shortcuts

Press `?` in the editor, or see [docs/shortcuts.md](docs/shortcuts.md).

While editing text: `Enter` commits, `Shift+Enter` adds a line break and
`Esc` cancels. The tool bar and the tab bar are single Tab stops - arrow keys
move inside them.

## Layout of the code

- `src/model.ts` - document types and tree helpers (pure)
- `src/layout.ts` - absolute layout of the tree incl. stack layouts (pure)
- `src/format.ts` - `.slate` parser and serializer (pure)
- `src/flow.ts` - screens, states, links, issues and the graph layout (pure)
- `src/components.ts` - which UI component a layer stands for, for the looks (pure)
- `src/snap.ts` - snapping to edges and centers (pure)
- `src/structure.ts` - grouping, spacing and moving layers between frames (pure)
- `src/clipboard.ts` - layers as text for copy and paste (pure)
- `src/checks.ts` - design checks (pure)
- `src/commands.ts`, `src/palette.ts`, `src/menu.ts` - command search, its dialog, menus
- `src/viewport.ts` - viewport presets and how a screen adapts to them (pure)
- `src/preview.ts` - preview mode: navigation, states and viewports
- `src/theme.ts` - light/dark/custom app themes and the color math
- `src/agent.ts` - the local agent command interpreter (pure)
- `src/state.ts` - editor state, selection, snapshot undo/redo
- `src/canvas.ts` - DOM renderer of the canvas and selection chrome
- `src/interaction.ts` - pointer/keyboard handling, text editing
- `src/panels.ts` - layers, tokens, inspector, comments
- `src/markdown.ts`, `src/mermaid.ts` - Markdown rendering and Mermaid diagrams
- `src/main.ts` - wiring, toolbar, tabs, share/save/open
- `serve.ts` - Bun static server with on-the-fly bundling
- `bench/render.bench.ts` - render benchmark (`bun run bench`)

Tests for the pure modules live in `test/` (`bun test`).
