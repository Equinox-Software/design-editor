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

| Where       | What is there                                                                                                                                |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Top left    | The folder with the [projects](projects.md), and the file menu: open, save, share, [PDF export](pdf-export.md), find, version history, push. |
| `Canvas`    | The design with its layers (left) and the inspector (right). `\` hides both.                                                                 |
| `Screens`   | The [screen map](screens.md), [requirements and user stories](requirements.md), and the version history.                                     |
| `Library`   | Reusable components, color tokens, [icons](icons.md) and where everything is used.                                                           |
| `Live`      | A [running web app](live.md), to edit in place or to capture.                                                                                |
| Bottom left | The code (`.slate`, [JSONForms](jsonforms.md) and, with the egui look, [Rust](egui.md)) and the checks.                                      |
| Bottom      | The tools, the [agent](agents.md) and the [comments](comments.md).                                                                           |
| Top right   | Command search, the preview (`P`), theme and preview options, and the settings, which also open these pages.                                 |

`Cmd+F` finds and replaces texts, layer names, colors and font sizes in the whole design.

## What you can do

- **Canvas** - pan (space+drag, middle mouse or the pan tool), zoom, marquee
  select, drag and resize layers. Dragging shows live x/y/w/h and distances to
  nearby layers; drag from the ruler at the top or left of the free canvas to place manual guides
  (they show their coordinate, snap dragged layers, move by dragging and
  double-click to remove).
- **Structure** - drag layers into frames and around in stacks, group and ungroup,
  even out spacing, snap to edges and centers, copy and paste between designs.
  Copy and paste style (`Alt+C` / `Alt+V`), lock layers so canvas clicks pass
  through them, hide other layers or show all, and use the floating align bar
  beside a multi-selection.
- **Search** - `Cmd+K` finds commands, screens and layers; a right click opens a menu.
- **Right-click menu** - on a layer: cut, copy and paste, copy as image, select the layers below or
  similar ones, group, order, hide, preview or comment from there. What the edit card has a button for is
  in the menu only while the card is hidden. On empty canvas: paste or add something at that place. Hold a finger on
  a touch screen.
- **Checks** - the button in the bottom-left corner shows a tick, a warning triangle or an
  error octagon with the number of findings, and opens the
  accessibility and design audit: a status summary, findings grouped by area
  (low contrast, links, pictures and fields a screen reader cannot name, missing or too long
  translations, cut-off text, small touch targets, clipped layers, layers that
  break on a device, missing tokens, flow and libraries) with explanations and what
  to do. Problems with the same cause are one card; a click on a layer shows it on the canvas.
  `Fix` applies the recommended change, such as the closest readable shade, or a change of the
  token that repairs all its texts at once, and `Fix all` does so for a whole area. The
  problems of the selected layer also show in the inspector. A
  clean design lists the areas that were checked. **Accessibility preview**
  (menu and command palette) outlines every interactive layer on the canvas
  with numbered focus rings in layer order and opens a panel with each stop's
  role, spoken label and naming issues; clicking a stop selects its layer, and
  Next/Previous steps through the tab order.
- **Draw** - frames, rectangles, ellipses, text, icons and image placeholders
  (`F`, `R`, `O`, `T`, `I`, `M`); double-click text to edit, double-click empty
  canvas, a frame or a shape to add a text layer right there, or double-click a frame
  title to rename the screen in place (titles keep their size at every zoom). An image layer shows a placeholder until
  a picture is chosen, pasted from the clipboard or dropped onto the canvas.
- **Images and SVG** - image layers support contain, cover and fill fit, a
  focal point and a crop rectangle edited on the canvas. SVGs can be imported as
  editable layers from command search (`Import SVG as layers`), drag and drop or
  the convert button on an embedded SVG image; unsupported features fall back
  to one image layer.
- **Layers** - a tree with nesting, filter, rename, show/hide and lock.
- **Large designs** - from 1,200 layers on, a dismissible notice suggests
  hiding the panels (`\`) or filtering Layers, and autosave waits until a drag
  finishes before serializing the file.
- **Inspector** - position, size, per-axis fixed/fill/hug sizing, min/max
  constraints, fill (hex or `@token`, with token, recent and used colors and a
  contrast hint), radius, opacity, clipping, text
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
  _To Review_ until resolved.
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
- **What's new and feature hints** - after an update a compact card shows the newest
  highlights from the changelog (also under **What's new** in the menu and command
  palette). The first time Screens, Icons, Live, Checks or the preview opens, a
  spotlight hint explains it; **Skip all tips** dismisses them and **Reset feature
  hints** brings them back.
- **Files** (the file menu) - save/open `.slate` files, open JSONForms JSON files, share via
  URL hash, autosave to IndexedDB (migrating localStorage and falling back to
  it when needed). **Copy review link** adds
  `?view=review` to the share link: a read-only view with pan/zoom, preview,
  comments and checks, without editing tools or saving. Start the dev server
  with `--host` to share on your local network: **Share on local network** copies
  a review link on the LAN address for testing on a phone, and share links
  opened on localhost automatically use that address when available. **Share
  link options** choose comments, review mode, start screen, preview size and
  opening straight in the preview play mode.
- **Undo history** (the clock beside Undo/Redo) - labeled undo steps with the
  next undo/redo named above a timeline you can jump through (past and
  redoable future), plus periodic recovery snapshots in browser storage with a
  Restore button and Clear action. The top bar shows whether the design is
  saved locally or to its project.
- **Settings** - see [below](#settings). The code views (Slate, JSONForms, Rust) open from the icon at
  the bottom-left corner of the canvas.
- **Keyboard and touch** - tool keys, undo/redo, duplicate, nudge, zoom and the
  `?` for all [shortcuts](shortcuts.md); the tool bar and tab bar are arrow-navigable single Tab
  stops. Menus, the command palette, dialogs, panels, the tour and feature hints
  can be opened, navigated and closed with Tab/Shift+Tab, Enter, Space, arrows and
  Escape, and focus returns to the control that opened them. Controls show concise
  floating tooltips with their shortcuts, and the command palette footer lists its
  navigate, open and close keys. On touch, one finger drags and two fingers
  pinch-zoom.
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

The settings are one page; the list beside it jumps to a section, and the search finds a
setting by its name or description.

| Section          | What it holds                                                             |
| ---------------- | ------------------------------------------------------------------------- |
| The open project | Its framework, component look and git repository, kept with the project   |
| General          | Language, theme, font, notifications and installing Slate as an app       |
| Canvas           | Snapping, the grid, link labels, the component look and arrow key steps   |
| Saving           | Automatic saving, its interval and noticing changes by others             |
| Devices          | The sizes to design for                                                   |
| Connections      | Jira and Confluence, Claude Code, T3 Code and other coding agents         |
| Updates          | Newer versions, on a page that was opened from disk                       |
| Help             | Documentation, shortcuts, the welcome tour, what is new and the changelog |

A changed setting shows a button that puts its default back. Everything outside the project is
stored in the browser, per address.

**Font** takes your own `.ttf` or `.otf` files for the editor and the PDF. They stay in the browser.

**Install** makes the editor an app with its own window. It opens `.slate` files and starts
without its server or a network; projects need the server.

### Updates

The single file `index.html` looks once a day for a newer version. When there is one, a card in the bottom right corner
tells about it. `What's new` lists the changes, and `Update now` gets the version, shows how far it is and changes to it.
The open design stays, and a dialog tells what has changed. Close the card to update later: the button in the top bar
stays.

The browser keeps the new version, in place of the file on disk, so the same file or bookmark opens it from then on.
Slate only takes a download that is complete and the announced one. When a version does not come up three times in a
row, the one of the file opens again. Another browser or computer starts with the version of the file, and so does this
one after its data is cleared. `Settings` > `Updates` saves the kept version as a file, or goes back to the version of the
file.

`Settings` > `Updates` checks right away, turns the check off, or takes another git repository and branch. A public
one on GitHub, GitLab or Bitbucket Cloud is read by Slate itself, without cookies or anything about you.

A page cannot sign in, so it cannot read a repository on a Bitbucket server. There are two ways without that:

- **By the computer** - `bun run setup` in a clone of the repository builds the page and lets the computer fetch the newest
  version once a day with its own git access, on Windows with the task scheduler, on Linux with systemd or cron. Slate
  finds the version beside itself and shows the card. `Settings` > `Updates` turns this off and on, and `Check now`
  fetches right away; the browser may ask whether it may open the link for that. `bun run update:remove` takes it off the computer.
- **Through the browser** - `Check now` lets the browser download the newest version with your sign-in, and Slate picks it
  up from the downloads folder. There is no file to choose. When Slate has not looked for a week, a card offers to.

Slate knows the downloads folder of the computer it was built on and of a page inside your home folder; otherwise enter
it once under `Settings` > `Updates`. It only takes versions that the owner of the repository has signed.

Slate from a server is current after a reload and has no such check.

## The Docs view

The docs page is intentionally small and has three pieces (it opens from the
links in settings and has a back button to settings):

1. `serve.ts` exposes the documentation over HTTP:
   - `GET /api/docs` - JSON list of `{ slug, title }` (title = first `#`
     heading), README first.
   - `GET /api/docs/<slug>` - the Markdown of `docs/<slug>.md`.
     Slugs are restricted to `[a-z0-9-]`, so the endpoints can only read files
     inside `docs/`.
2. `src/exchange/documents/markdown.ts` renders Markdown - headings, paragraphs, fenced and
   indented code, nested lists with task items, tables with alignment,
   blockquotes, rules, links, images, autolinks and inline emphasis - always
   HTML-escaped, so a document can never inject markup. Fenced `mermaid`
   blocks go through `src/exchange/diagrams/mermaid.ts` (flowcharts, sequence diagrams, pie) and
   fall back to code for unsupported diagram types.
3. `src/features/docs/docs.ts` builds the sidebar, fetches the selected page and renders it
   into the panel; `src/main.ts` adds it to the views of the window.

Adding a page is just adding a Markdown file to `docs/` - it shows up in the
sidebar on the next reload. The project changelog is one of these pages
([`docs/changelog.md`](changelog.md)).

## Theme

The editor chrome is themed globally: **Light**, **Dark** or a **Custom** theme
written by a company. It is chosen in the panel `Theme and screens`.

- Light and dark are CSS presets: `:root` holds the light palette,
  `:root[data-theme="dark"]` the dark one, all as custom properties.
- A custom theme is nine core colors (`bg`, `surface`, `surface-2`, `text`,
  `muted`, `border`, `accent`, `accent-soft`, `danger`). `src/core/product/theme.ts` derives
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
`daisyUI (Tailwind)` or `egui (Rust)`. Choose it in the settings, under the name of the open
project, or under `Canvas` for designs whose project has none. It restyles colors, corners, shadows and fonts to the
library's default light theme, also in exported pictures. Sizes and positions stay as designed,
and the document is not changed. `As designed` switches it off.

Every project also chooses a **framework**, in the same settings or on its project card: `MUI (React)`, `egui (Rust)` or
`daisyUI (Tailwind)`. It decides which ready-made components there are, and it is the look of a
project that has not set another one.

The **Components** library shows the components the selected framework has, drawn in its look
and grouped into Input, Display, Navigation, Feedback and Page: 44 for MUI, 49 for daisyUI and
25 for egui. Search them by name, and click one to add it to the canvas or inside the selected
frame. A note at the end lists what the framework does not have. The inspector's component
picker and the command search offer the same set.

Switching the framework warns first when something gets lost: which components the project's
designs use that the new framework does not have, on which layers, and what the library no
longer offers. Nothing is deleted. The layers stay as designed, but the framework has no look
for them and the inspector marks them.

Layers are recognized by name, size and content (`src/core/components/components.ts`): a layer
named `... button`, a small box with one centered label, or a low linked box is
a button; `... field`, `Search ...` or `Input` is a text field; `Chip`, `Card`,
`Dialog`, `Table`, `Divider`, `Progress` and the parts of JSONForms controls
work the same way. Dark or saturated fills become the library's primary color,
light ones its neutral variant. If the guess is wrong, choose the component in
the inspector's `Responsive` section, or write `component button` (or
`component none`) in the file. Fonts are used only when they are installed;
nothing is downloaded. The styles are in `src/core/components/looks.ts`.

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

| Property                                                               | Meaning                                                                      |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `fill`, `radius`, `opacity`, `border <color> <width>`                  | The look of a box. Colors are hex or `@token`.                               |
| `size <px> [weight]`, `color`, `align`, `text "..."`                   | Text. The layer name is the text unless `text` is given.                     |
| `icon iconify <set> <name>`                                            | The icon of an [icon layer](icons.md).                                       |
| `image "name"`                                                         | A picture, kept once per file as `image-data "name" data:image/...`.         |
| `stack <row\|column> gap <n> pad <n>`, `wrap`                          | Lays out the children.                                                       |
| `resize <x> <y>`, `hide-on <devices>`                                  | How the layer [adapts](screens.md#how-a-screen-adapts).                      |
| `sizing <x> <y>`, `min-w`, `max-w`, `min-h`, `max-h`, `clip`, `unclip` | Fixed, `fill` or `hug` sizes, their limits, and cutting off what sticks out. |
| `align`, `justify`, `pad-top/right/bottom/left`                        | More for a stack.                                                            |
| `key "..."`                                                            | The key of a text in the [message files](translations.md) of the app.        |
| `font-family`, `line-height`, `letter-spacing`, `runs`                 | More for text; `runs` are its bold, colored or linked parts.                 |
| `image-fit`, `image-focus`, `image-crop`                               | How a picture fills its layer.                                               |
| `component <name>`                                                     | Which component a [look](#component-looks-and-frameworks) draws.             |
| `hidden`, `locked`                                                     | Not shown; cannot be picked or edited on the canvas.                         |
| `screen "id"`, `state "name"`, `start`                                 | Makes a root frame a [screen](screens.md).                                   |
| `link "Screen" [state "..."] [when "..."]`, `or ...`                   | Where a click leads, and [under which condition](screens.md#conditions).     |
| `tracks "KEY"`                                                         | The [requirement](requirements.md) it covers, such as `R-1` or `SHOP-12`.    |
| `task "..."`                                                           | Work left for an [agent](agents.md).                                         |
| `master "name"`, `instance "name"`, `set "part" ...`                   | A [component](#components), a copy of it, and what the copy changes.         |
| `properties`, `props`, `slot`                                          | The properties of a component, their values on a copy, and its named slots.  |
| `source "..."`                                                         | The code a screen was drawn from.                                            |
| `jf <json>`                                                            | A [JSONForms](jsonforms.md) element.                                         |

A document also holds `token` lines, the JSONForms data schema (`jf-data { ... }`) and
`story` blocks (see [User stories](screens.md#user-stories)). `use "file"`
shares the tokens and components of another file,
`requirement "R-1" title "..." under "group" details "..."` is a [requirement](requirements.md), and `guide x <n>` or `guide y <n>` is a ruler
guide. Only values that differ from the defaults are written.

A line in a layer or a story that Slate does not know, such as `opacty 0.5` or one of a newer version, has no effect and
stays in the file where it is. The code view marks it, and the checks, `slate check`, `slate fmt` and the MCP tools name it
with its line and the closest property. The same goes for what a copy cannot change about its component.

Comments also live in the document: `comment <x> <y> [author "..."] [resolved]
{ ... }` holds a Markdown review note (mermaid diagrams included), serialized
before the layer tree - see [Comments](comments.md).

## Source layout

See [Architecture](development.md#architecture).
