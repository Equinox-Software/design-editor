# Changelog

User-visible changes to the Slate design editor, newest first. One section per
day with changes; internal work (refactors, tests, tooling, deployment) is left
out. The same page is rendered by the editor's **Docs** view (settings → Changelog).

## 2026-12-29

### Added

- **Single-file static build** - `bun run build` now writes a self-contained
  `dist/index.html` with the styles, client, Slate mark, docs and MUI icon
  catalog embedded, so Slate runs by opening that one file from disk or sharing
  it: canvas, icons, docs, preview, checks, themes and local file open/save work
  without a server. Projects, screens from code and the Live proxy still need
  the Bun server.

### Changed

- **Themed tour and dialogs** - the new welcome tour and confirmation dialogs
  are styled with Tailwind CSS and daisyUI using themes matched to Slate's
  light, dark and custom palettes.
- **First-run tour** - on the first start of the editor on a system, a short
  and skippable tour introduces the canvas, tools, layers, inspector and views.
  It remembers on that browser that it was seen, and can be opened again from
  Settings, the menu or the command palette.
- **Faster editing on large designs** - dragging, panning and selecting stay
  responsive in big files, text-heavy layouts and design checks run several
  times faster, and panels reuse their work when nothing visible changed.
- **Subtle interface polish** - controls respond with gentle hover and press
  transitions, panels, dialogs, menus and toasts open softly, all motion turns
  off with reduced motion, and title hints on controls show as small floating
  tooltips. The command palette gained a shortcut legend, inspector fields show
  focus clearly and their section headings are crisper, settings sidebar labels
  no longer truncate, panel headers share the serif title style, template
  choices show a check mark, and selected layers get a subtle accent edge.
- **Single-file Projects note** - opening Projects from a single-file copy now
  explains calmly that workspace projects need the local server instead of
  showing a connection error.

## 2026-12-28

### Added

- **Local network sharing** - start the dev server with `--host` (or
  `HOST=0.0.0.0`) to expose Slate on your Wi-Fi; the terminal prints Local and
  Network URLs, and the new **Share on local network** action copies a review
  link on the network address with the current design embedded. Share and
  review links opened on localhost automatically use the network address when it
  is available.
- **Visual identity** - Slate has a coherent editorial look across the app and
  README: a stacked-sheet mark with a cobalt frame and sun handle, a serif
  wordmark, warm paper / ink / cobalt / sun color roles, cobalt primary
  buttons, matching favicon and desktop app icon, branded empty inspector and
  settings headers, and a README lockup.
- **Stack layout controls** - per-axis fixed, fill and hug sizing, min/max
  width and height, cross-axis alignment, main-axis justification, per-side
  padding, row wrapping and a clip toggle on frames. The same rules drive the
  canvas, preview, responsive viewports, checks, exports and editing tools, and
  `.slate` files only store values that differ from the defaults.
- **Typography and rich text** - text layers gain a font family, line height
  and letter spacing, plus inline runs with bold, color, link and font family
  styling. A rich-text editor in the inspector manages runs while plain text
  stays the fast path for existing files; canvas, preview, image export and
  CLI rendering all respect the new typography.
- **Component properties, slots and variants** - main versions can expose
  named text, image, color, boolean and size properties with defaults, options
  and value maps. Copies edit their property values in the inspector while
  keeping explicit layer overrides, size variants map names like small, medium
  and large, and child frames can be marked as named slots. Properties, values
  and slots round-trip through `.slate` files and follow main-version edits.
- **Measurements, guides and multi-selection editing** - dragging and resizing
  shows a live x/y/w/h readout and distance labels to nearby layers. Rulers on
  the top and left edges place manual guides that can be dragged, double-clicked
  to remove and saved with the design; selecting several layers lets you edit
  their fill, radius, opacity and typography together.
- **Image fit, crop and paste** - image layers support contain, cover and fill
  fits, a focal point and a normalized crop rectangle with on-canvas crop
  handles. Pictures can be pasted from the clipboard or dropped onto the
  canvas, are embedded under unique names, and only non-default fit, focus and
  crop values are written to `.slate`.
- **SVG import as editable layers** - basic SVG primitives (rect, circle,
  ellipse, line, polyline, polygon), simple path bounds, text and groups import
  as editable frames, shapes and text layers from command search, drag and drop
  or the inspector's convert action. Gradients, clip paths, filters and rotated
  transforms fall back to a single embedded image layer.
- **Higher-fidelity live capture** - captured layers remember their DOM
  selectors and the page URL; capturing the same page again updates matching
  layers in place while keeping ids and hand-added layers, and captures outer
  box shadows and simple `::before`/`::after` text.
- **IndexedDB storage** - browser autosave now keeps the open design (including
  embedded pictures) in IndexedDB, migrating an existing `localStorage` copy
  and falling back to `localStorage` when IndexedDB is unavailable - large
  captures no longer hit the small quota warning.
- **Undo history and recovery snapshots** - undo steps carry readable action
  labels ("Moved 3 layers", "Changed fill", "Imported form"), and a new
  History panel lists the timeline so you can jump to any past or redoable
  step. Periodic recovery snapshots are kept in browser storage and can be
  restored from the same panel.
- **Faster large files** - dragging reuses the cached layout of untouched
  screen subtrees, layout skips removed roots without a full rebuild, and the
  canvas caches component recognition and box signatures so large documents
  redraw roughly 2–3x faster. The Layers panel renders only the rows around the
  scroll position, and the icon grid appends new chunks and refreshes glyphs in
  place instead of rebuilding thousands of cells.
- **Agent change previews** - the Agent chat shows a compact added / removed /
  changed layer diff before applying a suggestion; each change can be toggled
  on or off, Discard drops the suggestion, and Apply is one undoable step.
- **`slate` CLI** - `bun run slate` brings `fmt`, `check` (with exit codes and
  `--strict`/`--json`), `render` (screen or state PNG/SVG), `flow export`
  (Mermaid/JSON) and `convert` (JSONForms bundles and message catalogs) to
  shells and CI without the browser.
- **Editing MCP tools** - the MCP server now adds/updates/deletes layers, sets
  tokens, creates reusable components, runs design checks, renders PNG images
  and exports i18n messages (`node_add`, `node_update`, `node_delete`,
  `token_set`, `component_create`, `checks_run`, `render_png`,
  `i18n_export`) alongside layout, flow and JSONForms tools.
- **React source adapter** - **Screens in code** now finds exported React
  components in TSX/JSX files alongside Java/Tabris pages and JSONForms forms.
  Each component is drawn as a sketch screen from its JSX: MUI and daisyUI
  components, prop labels and placeholders, text, simple constants and
  conditional content, with translations from `messages.json` catalogs and
  `source` metadata for comparing with the code later.
- **Cross-file design systems** - a `.slate` document can `use` a shared
  library file for tokens, reusable component masters and pictures; shared
  tokens and components work in the canvas, preview, checks and exports, and
  missing libraries show a warning without blocking the design.
- **Review-only share links** - **Copy review link** shares a read-only view
  with pan/zoom, preview, comments and checks, and an **Open editor** button
  that opens the design for editing.
- **Desktop downloads** - Slate can be packaged as a Windows `.exe`, Linux
  `.AppImage` and macOS `.dmg`; GitHub Actions builds and attaches them to
  releases for `v*` tags. The launcher starts the local server and opens the
  browser.
- **Android app** - Slate can be packaged as a debug-signed Android `.apk`
  wrapping the static build in a WebView, for trying the editor on a phone.
  GitHub Actions builds `Slate-android.apk` on every push to `main`, uploads it
  as a workflow artifact and attaches it to `v*` releases; Save writes to
  `Downloads/Slate/`. The canvas, icons and Docs work offline, while Projects
  and the Live preview proxy need the local server as on the static web export.
- **Text on double click** - double-click empty canvas or a frame to add a text
  layer there and start typing.
- **Autosave interval** - the settings choose how many seconds pass after an
  edit before a changed project file saves automatically.
- **Smarter version merging** - the compare view can take over or restore
  individual layer changes, not only whole screens, and unchanged project files
  reload automatically when they change on disk.
- **Translations from the codebase** - screens drawn from code read React
  `messages.json` files (flat, nested or react-intl descriptors) as well as
  Java/Tabris `.properties` resource bundles.
- **JSONForms messages** - edit a form's translations in the JSONForms tab,
  translate `${key}` labels, and download them as `messages.json` for React or
  `messages.properties` for Tabris/Java.
- **Image placeholder layers** - press `M` or pick the Image tool to place an
  image placeholder on the canvas, then choose, replace or remove its picture in
  the inspector.
- **Live capture modes** - the Live tab's **To canvas** button turns the page
  into an editable screen, and the new **Capture** menu saves a full-page
  screenshot or a drawn-box screenshot as PNG, records a video, and can show
  presses, holds and key presses as animated interaction dots.
- **Loading skeletons** - Projects, history, the screens in code, Docs and Icons
  show shimmering layout boxes while their content loads.
- **Rename frame titles on the canvas** - double-click a frame title to rename
  the screen in place.
- **More components for each framework** - a project picks its framework
  (`MUI`, `egui` or `daisyUI`) in the project settings, and the Components
  library adds ready-made buttons, inputs, text areas, selects, checkboxes,
  radios, switches, sliders, chips, cards, dialogs, alerts, tabs, menus, lists,
  avatars, progress bars, spinners, rails, dividers, tooltips, tables and
  skeletons that the framework offers. The inspector's component picker is
  filtered to the same set.
- **Framework switch warning** - changing to a framework that lacks components
  used in the project first lists the layers that will not get its look.

### Changed

- **Checks view** - the accessibility and design audit now opens with a status
  summary (errors, warnings and checked areas), groups findings by area with
  short explanations and severity pills, adds a clear jump-to-layer action and
  lists every checked area when the design is clean.
- **Projects overview** - the Projects panel has a sticky action bar, a
  workspace summary with project and design counts, serif project names with
  monogram tiles, grouped file rows with a clear active highlight, tidy
  framework / codebase / live app rows, separated history actions, a designed
  empty state and matching loading cards.
- **Settings** - the settings panel now uses a grouped sidebar (Editor,
  Projects, Appearance, Help) with one focused section at a time, arrow-key
  navigation, per-section reset and reset-all controls. Theme and screen sizes
  live under Appearance, docs, changelog and shortcuts under Help, and Docs is
  no longer a main tab.
- **Code and checks in the corners** - the code views and checks moved to icon
  buttons in the bottom-left corner of the canvas; the checks shield turns amber
  for warnings and red with a count for errors.
- **Adding components** - new and reusable components land inside the selected
  frame when there is one, and the same components are in command search.
- **Saving with Ctrl+S** - `Ctrl+S` saves from anywhere, including while
  typing in a field, and never opens the browser's save dialog.
- **Accessibility** - higher contrast text and controls in the light theme,
  labelled inputs, linked tabs and panels, a skip link to the canvas, visible
  focus and reduced motion for loading animations.
- **README showcase** - screenshots, an architecture diagram and code
  composition charts present the editor for designers, developers and agents.

## 2026-12-24

### Added

- **Responsive screens** - in the preview, cards and rows wrap and longer text
  pushes down what is below it. Layers can stretch, stick to an edge or hide per
  device, and the preview shows phone, tablet and desktop side by side or any
  width.
- **Checks tab** - finds low contrast, cut-off text, small touch targets, layers
  that break on a device, missing tokens and flow problems.
- **Command search** - `Cmd+K` finds commands, screens and layers.
- **Moving layers between frames** - drag a layer into another frame or to a new
  place in a stack, group and ungroup, and even out the space between layers.
- **Copy and paste** - copy, cut and paste layers, also between designs.
- **Snapping to edges** - next to centers, dragged layers catch the edges of their
  parent and of the layers beside them.
- **Choosing the component** - set which component a layer is when the look
  guesses wrong.

### Changed

- **Clearer layout** - fewer tabs with related views grouped under Library and
  Code, a file menu, a right-click menu, a tool bar at the bottom and a key (`\`)
  that hides the side panels.
- **Buttons and fields move as one** - a click picks the whole control; `Cmd` +
  click picks its label.
- **Faster editor** - panning and dragging in large designs redraw only what
  changed, and the editor is a much smaller download.

### Fixed

- Editing a duplicated layer's stack, border or link no longer changes the
  original.
- Projects list their files and templates correctly on Windows.

## 2026-12-23

### Added

- **Preview mode** - run the design as an app with `▶` or `P`: links navigate,
  and screens switch between their states and between phone, tablet and desktop
  viewports. The same switches are in the settings.
- **Add screens and states** - create both directly in the Screens tab.
- **Component looks** - show buttons, fields, cards and other components on the
  canvas and in the preview the way MUI, egui or daisyUI draws them.
- **Center snapping** - dragged layers catch the center of their parent and of
  the layers beside them, and the inspector centers a layer in its parent.
- **Tidier editor** - grouped tabs, one settings panel, canvas tools only on the
  canvas, name labels only on screens, and the keyboard shortcuts as a Docs page
  (`?`).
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
