# Changelog

What is new in the Slate design editor and what was fixed, newest first. Each day
is split by topic. Internal work (refactoring, tests, tooling) is left out.

## 2026-12-30 · Safe files, reports and agents

### New

- **Nothing gets lost in a file** - a misspelled property, or one of a newer Slate, stays in the file instead of vanishing with the
  next save. The checks, `slate check`, `slate fmt` and the answers for agents name its line and the property that was
  probably meant.
- **Is it good?** - agents have a tool `design_review` that compares a design with its last version: new and solved problems,
  open requirements of the touched screens and a small picture. See [the MCP server](agents.md#the-mcp-server).
- **Is it designed?** - `slate requirements` lists which requirements a design covers, and fails with `--fail-open` while one is
  missing. The PDF has a page with the same list. See [In a pipeline](requirements.md#in-a-pipeline).
- **What did the change do?** - `slate diff old.slate new.slate --out folder` draws the touched screens before and after with
  the changed layers framed, and sums up the change with its new problems. See
  [Pictures of a change](development.md#pictures-of-a-change-in-a-pull-request) for pull requests.
- **Checks to try out** - the new example `samples/checks.slate` has one mistake of each kind, to see what the design checks find.

### Changed

- **Shorter answers for agents** - a change answers with the changed lines and the problems it brought or solved instead of the
  whole design. No answer is longer than 20,000 characters, and the tools for layers and checks can be asked for one screen, one
  layer or one kind. See [the MCP server](agents.md#the-mcp-server).
- **The checks** find layers that show nothing: without a width or height, or an icon without a picture.
- **`slate check`** ends with the number of errors and warnings in all files.
- **Clean examples** - the example design and all other templates pass every check, so a badge at the checks means something. Forms
  that Slate draws have readable hints as well.

### Fixed

- **Server-driven modules** keep the keys of their file that Slate does not know, and the order of their messages.
- **`slate fmt`** kept nothing of what copies change when their component comes from another file.
- **What a copy changes** is no longer lost when its library cannot be read, and neither is a screen name on a copy.

## 2026-12-30 · Code for the web

### New

- **Themes from a design** - `slate export` writes colors, text styles and corners as CSS, JSON, a MUI theme or a daisyUI
  theme. See [Code for the web](code-export.md).
- **Screens as code** - the same command writes screens as typed React components with MUI, or as HTML with daisyUI.
  Buttons, fields, cards and more become those of the library.
- **Agents** get the code of a design, a screen or a layer with the `code_export` tool.

## 2026-12-30 · Updates in one click

### New

- **Updates from a Bitbucket server** - `Check now` downloads the newest version with your own sign-in, and Slate finds
  the download by itself. After `bun run setup` the computer even fetches new versions every day, which the settings
  turn off and on. See [Updates](design-editor.md#updates).
- **Updates without a file** - Slate changes to a new version by itself, in every browser. Nobody has to pick, replace or
  open `index.html` again, and the open design stays. A version that does not start makes way for the one before. See
  [Updates](design-editor.md#updates).
- **A card in the corner** tells that a new version is ready and shows how far the update is.

### Changed

- **What's new** has colors for what is new, changed and fixed.

## 2026-12-30 · One look for every dialog

### Changed

- **Closing dialogs** - every dialog has an X in the top right corner instead of a Cancel or Close button. `Esc` and a
  click beside the dialog close it as well, except that a click never throws away what you typed.
- **Calmer interface** - one set of text sizes, corners and panel titles, shorter texts, and a file menu that only lists
  what is possible. The tour and the news are in the settings, under Help.
- **Checks** - an explanation shows once for a kind of finding instead of with each of them.
- **German** - the whole edit card, projects, versions, agent, screens, texts, search, messages and the steps of the history
  are in German when the interface is. Names of components are still in English.
- **Large designs** - zooming, arrow keys, undo, Overview, the checks and Texts react two to four times as fast.

### Fixed

- **Comments** opened behind the project panel. Now they open beside it.
- **Sheets on a phone** covered the view that was opened from them. Now they make way.
- **The notice about a large design** covered the names of the first screens.
- **Icons in pictures** - `slate render --svg` and the SVG pictures agents get show the icons instead of placeholders.
- **Icons in PNG pictures** - `slate render` and the PNG pictures agents get draw the icons that come with Slate as well.
- **Ellipses in PNG pictures** lost a part of their border when they were further down than right.
- **Agents** can move a layer to the top level with `parent: null`.
- **Accessibility** - layers have clear names for screen readers, line numbers in the code view are easier to read, and the
  chips in Overview are large enough to hit.
- **Agents get a whole module back** - the export of a server-driven form keeps its data schema and format version.
- **Fields of a form** are picked as a whole, and a layer dropped on one lands beside it instead of inside it.
- **A new field in a search** is no longer reported as a field of another resource.
- **Long titles in server-driven forms** - tables and the navigation make room for them instead of cutting them off.
- **Texts of a form edited on the canvas** are part of its export: labels of fields, groups, buttons and columns.
- **An imported form** is shown as a whole instead of a part of its first page.

## 2026-12-30 · Updates and connections

### New

- **Updates for the single file** - a page opened from disk looks once a day for a newer version, shows what is new and
  replaces its own file. The git repository it looks in can be changed, and the check can be turned off. See
  [Updates](design-editor.md#updates).
- **Connecting Jira and Confluence** - a dialog leads through the site, the sign-in and what to track, and checks each
  step. Epics, projects and pages are found by name or key instead of typing them exactly. See
  [Requirements](requirements.md#jira-and-confluence).
- **Claude Code in one click** - the settings add Slate and Atlassian to Claude Code and test whether Slate answers. See
  [Agents](agents.md#the-mcp-server).
- **Requirements for agents** - agents see what a design has to do and what is not designed yet, link layers to
  requirements and Jira issues, and write new requirements.
- **Bitbucket servers** - repositories on a Bitbucket server of your own are recognized, and versions link to their pages.

### Changed

- **What's new** - after an update a dialog lists everything you have not seen yet, by new, changed and fixed.
- **Faster with large projects** - all issues of a source are read at once instead of the first 1,000, repeated reads
  come from memory, and long lists open without delay.
- **Clear answers from agents' tools** - a wrong or missing argument is named instead of ignored.
- **German requirements** - the stories and requirements are translated.

### Fixed

- **Expired Atlassian tokens** looked as if nothing had been found. Now the tab asks to sign in again.
- **Wrong JQL queries** returned nothing without a reason. Now the mistake is shown.
- **One missing issue** no longer hides the titles of all others.
- **Repository addresses** are tried before they are kept.
- **Text layers without a block** in a `.slate` file lost their place without a word. Now the line is reported.

## 2026-12-29 · One-file build and interface polish

### New

- **Server-driven modules** - open the definition of an app module a service publishes, with its
  pages, navigation, searches, tables, buttons and dialogs. Every page becomes a linked screen to
  edit and preview, and the module exports in the same format. See
  [JSONForms layouts](jsonforms.md#server-driven-modules).
- **Everything with the keyboard** - `F6` goes from one part of the window to the next, `Alt+1` to `Alt+4` open the
  tabs, `Enter`, `Shift+Enter` and `Tab` walk through the layers, and a tool key with `Enter` places a layer. The list
  of layers is a tree with arrow keys and `F2` to rename. See [Keyboard shortcuts](shortcuts.md#without-a-mouse).
- **Everything by touch** - holding a finger on a layer opens its menu, on the canvas and in the list of layers, and
  the handles of a selection are easier to catch.
- **Right-click menus** - paste, add a screen, a text or a comment right where you click, copy layers as an image,
  select the layers below or all similar ones, and start the preview from there. The cards in `Screens`, projects and
  designs have a menu too.
- **Panels on a phone** - layers, the edit card, the agent, comments, history, projects, the theme and the search
  open as sheets from the bottom, one at a time. Swipe them down or tap the X to close them.
- **Keeping projects in order** - add, rename, duplicate and delete designs, rename and remove projects, and
  search them in the list. Deleted designs come back from the history, removed projects wait in `.trash`.
  See [Projects](projects.md#keeping-order).
- **Import files** - drop designs, form layouts or app modules on the list of projects, on a project or on the
  canvas. The import dialog says what each source is for, and its folder picker can be searched.
- **Build without Bun** - `npm run build:npm` makes the single-file editor with only Node.js
  installed. The README says how to open it from a bookmark.
- **Example project for the introduction** - the first-run tour opens an example project to try things in, unless there is a design of your own already; `Replay introduction` in the settings opens it again and restarts the tour.
- **Accessibility preview** - numbers every link, button, field and control in layer order on the canvas and lists them in a panel with their role, spoken label and naming issues; step through stops with Previous/Next.
- **Agent change previews and task history** - every suggested change can be accepted or rejected on its own, starter prompts run common requests in one click (responsive screen, fix contrast, rename layers, matching empty state), and a session task history shows what changed with Show layers and Undo.
- **Large design safeguards** - from 1,200 layers on, a dismissible notice suggests hiding panels or filtering Layers, and autosave waits for drags to finish before serializing.
- **Interactive feature hints** - the first time Screens, Icons, Live, Checks or the preview opens, a short spotlight tip explains it; each can be dismissed, skipped for good, or shown again from the menu.
- **What changed highlights** - after an update a compact card lists the newest changes, with a link to the full changelog. It is also under `What's new` in the menu and command palette.
- **Template gallery** - the new-project wizard groups starter templates by use case (mobile app, dashboard, settings page, form flow, desktop app, reference) and adds an operations dashboard and account settings starter. The gallery has a search field, and imports group starter designs by use case too.
- **One-click check fixes** - contrast, small text, cut-off text and tiny tap targets in the Checks tab get a Fix button that changes the layer as one undo step.
- **Locking and isolation** - lock layers from the layers list or inspector so canvas clicks pass through, and hide or show all other layers from the layer menu.
- **Copy and paste style** - copy the fill, border, shadow and type of a layer and paste it onto others with `Alt+C` / `Alt+V`.
- **Quick align toolbar** - a floating bar beside multiple selected layers aligns and distributes them without opening the inspector.
- **Color picker extras** - token, recent and in-design colors appear in the picker, with a contrast hint against white and black.
- **Comment threads** - comments support replies, per-thread filters for open, resolved and all notes, and replies round-trip in `.slate`.
- **Save and recovery status** - the top bar shows whether the design is saved locally or to its project, with recovery snapshots one click away.
- **Share link options** - pick whether to include comments, open read-only, start at a screen, choose a preview size, or open in play mode.
- **Document export presets** - the PDF dialog offers Review, Handoff, Presentation and Everything starting points.
- **Preview dark mode** - the preview bar and settings can switch the preview to a dark stage while keeping the editor's own theme; language, viewport, screen state and look controls stay beside it.
- **Ruler guide polish** - guides show their coordinate label, snap to dragged layers, and keep their clear-all command.
- **English and German** - the editor speaks both languages. It follows the browser until one is
  picked in `Settings` > `General`.
- **Texts and translations** - `Library` > `Texts` shows every text with its key in every
  language, with import and export of `messages.json` for React and `messages.properties`
  with `Messages.java` for Tabris. The preview shows the design in any of its languages. See
  [Texts and translations](translations.md).
- **BPMN 2.0** - the Screens tab can show the flow as a BPMN process and save it as a
  `.bpmn` file, also with `slate flow export --format bpmn` and over MCP.
- **More components** - 29 new ones, such as an app bar, a drawer, breadcrumbs, pagination, a
  stepper, an accordion, a date picker, a rating, a hero and an egui window. The Library shows
  the ones the project's framework has, drawn in its look, in groups and with a search. See
  [Component looks and frameworks](design-editor.md#component-looks-and-frameworks).
- **Requirements in the design** - write requirements right in the `Requirements` tab, or paste a
  whole list, without Jira. Link them by clicking layers on the canvas, or search them in the
  inspector; badges show what each layer covers. See [Requirements](requirements.md).
- **Accessibility and translation checks** - links without a name or with a vague one, the
  same link text for different targets, pictures without a description, fields without a
  label, low contrast of linked icons, missing translations and translations that do not fit.
- **Missing programs** - on its first start Slate asks whether to install Git, which keeps the versions,
  and LaTeX, which typesets PDFs, when they are not there. It asks again when an export or a push needs
  one. Nothing is installed without your permission. See [Export as PDF](pdf-export.md#latex) and
  [Projects](projects.md#version-history).
- **Single-file static build** - `bun run build` now writes a self-contained
  `dist/index.html` with the styles, client, Slate mark, docs and MUI icon
  catalog embedded, so Slate runs by opening that one file from disk or sharing
  it: canvas, icons, docs, preview, checks, themes and local file open/save work
  without a server. Projects, screens from code and the Live proxy still need
  the Bun server.

### Changed

- **Projects list** - the open project comes first, and the settings and the history of a project are folded away.
- **More room for the views** - Screens, Library, Checks and the code use the whole width of the window. The
  tabs and the buttons of a view share one row, and equal connections of a screen are one line.
- **Messages** - they lie in a pile in the bottom right corner, on phones in the middle. Point at the pile, tap it or press
  `Alt+T` to spread it out, and swipe a message away. While the pile is open, no message disappears.
- **Snappier** - a held arrow key moves layers of large designs without lag, and is one step of the undo history.
- **Less text around the work** - counts such as "4 screens, 4 states" and texts that only explained what is already
  in sight are gone from the views, the project list and the dialogs. What needs attention is still counted.
- **Edit card** - the name, lock, copy and delete stay in sight at the top, and the settings are in
  sections that can be folded away and stay the way they were left. Drag the label of a number to
  change it, or use the arrow keys, with Shift in steps of ten. Changes show at once, and the
  keyboard stays in its field.
- **Checks explain and recommend** - problems with the same cause are one card that says what is
  wrong, on which layers, and what to do. Colors are repaired with the closest readable shade or
  token instead of black or white, and changing one token can fix all its texts at once. Links,
  pictures and fields without a name can be named right there, `Fix all` clears a whole area,
  and the selected layer shows its own problems in the edit card.
- **Calmer interface** - the bars share one height, small headings are written normally, and the
  layers, inspector, checks, tokens and project panels show less at once. A view without content
  says what belongs there and offers the first step.
- **Subtle motion** - panels, menus, dialogs and messages come and go smoothly, and the marker of
  the tabs and tools slides to the chosen one. When the system asks for reduced motion, they only
  fade.
- **Phones and tablets** - the top bar and the panels fit narrow windows without cut-off tabs.
- **Icon buttons** - secondary actions such as copy, download, import, link and undo are icons
  with a tooltip instead of long texts. Main actions and the answers of dialogs keep their words.
- **One look for all controls** - buttons, fields, switches and messages have the same sizes,
  corners and states everywhere, in the light, dark and company themes.
- **Settings** - one page with a search instead of many small ones. The theme can be switched right
  there, changed settings can be put back one by one, and resetting everything asks first. See
  [Settings](design-editor.md#settings).
- **What's new** - only offered when there is something to tell.
- **Keyboard-only audit** - panels, dialogs, the welcome tour, feature hints and context menus are reachable and dismissible with Tab, Enter, arrows and Escape, with focus returned to the opener; the static shell buttons all carry accessible names.
- **Screen map** - drawn with icons, states and labels instead of small pictures, in the
  editor and in the PDF, and large enough to read.
- **Framework and look** - both are chosen in the settings of the project. The preview and the command
  search no longer switch the look, since the framework also decides which components there are.
- **Switching the framework** - the warning lists the used components the new framework does not
  have, on which layers they are, and what the Library no longer offers.
- **Frame titles** - keep their size at every zoom, so they can be read and double-clicked to
  rename a screen when the canvas is zoomed out.
- **Checks button** - a tick, a warning triangle or an error octagon with the count.
- **Autosave** - saves once per interval while there are unsaved changes, instead of waiting for
  a pause in the editing. The interval is 30 seconds unless changed.
- **Projects folder** - projects are kept in `C:\dev\slate` on Windows, one folder each. Projects from
  the old folder are moved there on the next start. See [Projects](projects.md).
- **Loading** - everything that loads pulses, also when Windows has its animation effects off:
  boxes in the shape of what is coming, a dot next to messages like "Cloning…", and a bar at the top
  of the window while a design opens.
- **Recording** - records only the page of the Live tab where the browser can, stops with
  one click, and never shows what is typed into password fields.
- **First-run tour** - on the first start of the editor on a system, a short
  and skippable tour introduces the canvas, tools, layers, inspector and views.
  It remembers on that browser that it was seen, and can be opened again from
  Settings, the menu or the command palette.
- **Faster editing on large designs** - dragging, panning and selecting stay
  responsive in big files, text-heavy layouts and design checks run several
  times faster, and panels reuse their work when nothing visible changed.
- **Subtle interface polish** - controls respond with gentle hover and press
  transitions, and title hints on controls show as small floating
  tooltips. The command palette gained a shortcut legend, inspector fields show
  focus clearly and their section headings are crisper, settings sidebar labels
  no longer truncate, panel headers share the serif title style, template
  choices show a check mark, and selected layers get a subtle accent edge.
- **Single-file Projects note** - opening Projects from a single-file copy now
  explains calmly that workspace projects need the local server instead of
  showing a connection error.

### Fixed

- Keys such as `Delete` no longer change hidden layers while Screens, the Library or the settings are open.
- `Enter` and `Space` press the button the keyboard is on, instead of acting on the canvas.
- Hiding or locking a layer in the list of layers shows there at once.
- Scrollbars are thin and in the colors of the theme in every browser.
- The rulers lie beside the panels, where they can be seen and grabbed, instead of behind them.
- Phones and tablets no longer show keyboard shortcuts.
- An opened form file names the design after itself, and the canvas shows all of it.
- Dragging layers is smoother: the browser no longer checks the whole page again in every frame.
- The color field of the inspector stays in one line, and its picker shows the colors without
  their names on top of each other.
- A context menu near the bottom of the window is no longer cut off.
- The buttons in the bottom left corner are no longer covered by the code and the checks.
- Typing right after a double-click on the canvas replaces the new text; the focus was
  lost before.
- Editing a text that leads to a screen no longer adds the name of that screen to the text.
- Ellipses are round on the canvas.
- A drawn box screenshot shows the chosen part of a scrolled page from another address.
- Pushing a project after somebody else pushed too no longer fails on a computer where git
  does not know your name.

## 2026-12-28 · Local sharing, typography and components

### New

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

## 2026-12-24 · Documents, user stories and the screen map

### New

- **Export as PDF** - the file menu exports the design as a document typeset with
  LaTeX. Every page carries the project, the version, the export date and its page
  number.
- **What goes in** - all screens or only the selected ones, with comments, user
  stories, navigation, tasks and colors as you like. The dialog shows the finished PDF
  while you choose.
- **Changes between states** - the PDF lists what differs from a screen's default
  state and draws which condition leads to which state.
- **User stories** - write a story as steps through the screens, record it by
  clicking through the preview, and walk through it again.
- **Conditions on links** - one button can lead to several screens or states, each
  under its own condition.
- **Map of the screens** - the `Screens` tab draws every screen as a picture with its
  ways to the others. Pointing at one highlights its neighbors.
- **Where a screen sits** - the inspector and each screen page of the PDF show the
  screen's place on the map.
- **Nicer flowcharts** - start, decision and end have their own shapes and colors, and
  lines go around the boxes.
- **Devices** - the settings hold one list of device sizes for the preview, the checks
  and the screens drawn from code. Add, change, turn and remove them there.
- **Your own font** - use your own font files in the editor and in the PDF. Inter and
  JetBrains Mono come with it.
- **Clear messages** - errors, warnings, notes and successes have their own color and
  icon. Several stack up, and pointing at one keeps it open.

### Fixed

- Lines of a flowchart no longer run through boxes, and long labels are not cut off.
- The second device setting, "Drawn for", is gone. It repeated the preview's device.
- The code view knows the words of stories and conditions.
- A project made from the Rust egui template starts with the egui look, so its `Rust` tab
  is there.

## 2026-12-24 · History, pushing and the app

### New

- **History tab** - every saved version by day, with what changed in words and
  pictures. Add a note to a version, compare it or bring it back.
- **Push to a git provider** - each project can be pushed to GitHub, GitLab, Bitbucket
  or any other git server, by hand or after every save. Changes of others are merged
  first.
- **Install as an app** - Slate gets its own window and icon, opens `.slate` files and
  starts without its server or a network.
- **Notifications** - a system notification tells when an agent in T3 Code is done.
- **Icon buttons** - buttons show an icon where it is clear, with the name on hover.
- **Thin scrollbars** in all panels.
- **Cleaner title** - the file name at the top left no longer ends in `.slate`.
- **Rust only for egui** - the `Rust` tab shows for designs with the egui look only.
- **Screens from code** - their options moved from the settings to the theme panel.

### Fixed

- The editor always starts on port 4780 when it is free, so the browser finds its
  designs and settings again.

## 2026-12-24 · Requirements from Jira and Confluence

### New

- **Requirements tab** - choose epics, projects, Confluence pages or JQL queries per
  project and see which of them the design covers.
- **References on layers** - connect a layer to a requirement, also in the inspector.
  Agents are told about them.
- **Changelog link** in the settings.

## 2026-12-24 · Code editor and coding agents

### New

- **Comfortable code fields** - `.slate`, JSON and Rust have undo and redo, find and
  replace, line numbers, suggestions, matching brackets, commenting and moving of
  lines.
- **Prettify** tidies up `.slate` and JSON without changing a value.
- **Better error marks** - all mistakes are underlined at once with the reason beside
  the line, including misspelled properties and unknown tokens.
- **Syntax colors** in the code fields, the docs, comments and the diffs of versions.
- **Tag layers for the agent** - press `A` and click layers, then name them in the
  instruction: "link @1 to @2".
- **Tasks** - leave what the built-in agent cannot do on the layer, for a coding agent.
- **T3 Code** - hand an instruction or the open tasks to a new or an open thread. The
  changes show on the canvas while the agent works.
- **More for MCP** - agents can ask which design is open and what is selected or
  tagged, list all projects, and write their changes back to the file.

### Fixed

- Code that was typed but not applied stays when another tab is opened.

## 2026-12-24 · Looks and icons

### New

- **Look per project** - the project settings choose between Tabris, Material (MUI),
  daisyUI, egui and as designed. Exported pictures show it too.
- **All icons from Iconify** - with the MUI icons under their MUI names, also offline.

### Fixed

- Buttons and labels in the panels no longer break over two lines.
- Mirrored and turned icons are drawn the right way round.

## 2026-12-24 · Projects, code and live apps

### New

- **Projects behind the folder** - the folder icon at the top left opens the projects.
- **Settings page** - the settings are separate from the theme and the screen sizes.
- **Screens from code** - connect a codebase and draw its Tabris pages, dialogs and
  JSONForms forms as designs, with their translations and pictures.
- **Compare with the code** - see what differs between a design and the current code.
- **Capture a live page** - turn a page of the `Live` tab into an editable screen.
- **Reusable components** - copies follow their main version and keep their own texts,
  colors and links.
- **Compare versions** - two versions side by side or on top of each other, with a list
  of the changes. Take over a single screen.
- **Find and replace** - texts, layer names, colors and font sizes across all screens.
- **Drag layers in the layers panel** - to another place or into another frame.
- **Snapping while resizing** - edges catch the same lines as when moving.
- **Safe saving** - a save that would overwrite somebody else's change asks first.

### Fixed

- Resizing past the opposite side no longer turns a layer inside out.
- Undo after switching files no longer saves into the wrong file.
- Nested layers sit in the right place in exported PNG images, and borders are complete.
- Projects open when their folder is not a git repository.
- Links between pages of a proxied app stay in the `Live` tab.

## 2026-12-24 · Responsive screens and design checks

### New

- **Responsive screens** - in the preview, cards and rows wrap and longer text pushes
  down what is below it. Layers can stretch, stick to an edge or hide per device.
- **All devices at once** - the preview shows them side by side, or at any width.
- **Checks tab** - finds low contrast, cut-off text, small touch targets, layers that
  break on a device, missing tokens and flow problems.
- **Command search** - `Cmd+K` finds commands, screens and layers.
- **Moving layers between frames** - drag a layer into another frame or to a new place
  in a stack, group and ungroup, and even out the space between layers.
- **Copy and paste** - copy, cut and paste layers, also between designs.
- **Snapping to edges** - dragged layers catch the edges of their parent and of the
  layers beside them.
- **Choosing the component** - set which component a layer is when the look guesses
  wrong.
- **Clearer layout** - fewer tabs, a file menu, a right-click menu, a tool bar at the
  bottom and a key (`\`) that hides the side panels.
- **Buttons and fields move as one** - a click picks the whole control, `Cmd` + click
  picks its label.
- **Faster editor** - panning and dragging redraw only what changed.

### Fixed

- Editing a duplicated layer's stack, border or link no longer changes the original.
- Projects list their files and templates correctly on Windows.

## 2026-12-23 · Preview, looks and live editing

### New

- **Preview mode** - run the design as an app with `▶` or `P`: links navigate, and
  screens switch between their states and viewports.
- **Add screens and states** directly in the `Screens` tab.
- **Component looks** - show buttons, fields and cards the way MUI, egui or daisyUI
  draws them.
- **Center snapping** - dragged layers catch the center of their parent and of the
  layers beside them.
- **Mock images** - export a screen or all of its states as a PNG.
- **Live UI editing** - open a running web app by URL, edit its styles in place and
  copy the changes back as CSS.

## 2026-12-23 · Comments and documentation

### New

- **Comments on the layout** - pin a Markdown note anywhere on the canvas. Notes save
  with the design.
- **Mermaid diagrams** - flowcharts, sequence diagrams and pie charts in comments and
  docs.
- **Richer Markdown** - nested lists, task checkboxes, aligned tables, images and more.
- **Docs tab** - the documentation inside the editor.

### Fixed

- Links between documentation pages open in the `Docs` tab instead of pointing at a
  missing file.
- Emphasis across a line break is rendered.

## 2026-12-23 · Projects and code targets

### New

- **Projects** - create one from a template or import one from a git URL or a folder.
- **Templates and starter designs** - also your own `.slate` files in `.templates/`.
- **Version history** - every project is a git repository with diffs and restore.
- **JSONForms layouts** - import a ui schema, preview each control as its MUI renderer,
  edit the bindings and export back.
- **JSONForms bundle export** - layout and data schema as one file.
- **Rust · egui** - export a design as egui code and import egui code.
- **Layout MCP** - agents can compute, check and edit layouts through MCP tools.

## 2026-12-23 · The first editor

### New

- **Canvas** - frames, shapes and text with layers, an inspector and an agent.
- **Screens and links** - screens, states and navigation, exported as Mermaid or JSON.
- **Icons** - browse, place and edit icons as layers.
- **Usage** - every color, component and element with the path of each use.
- **Themes** - light, dark and a company theme.
- **Desktop, tablet and phone** - the editor adapts to every size, with touch gestures
  and keyboard shortcuts.
- **Smooth canvas** - layers update in place, so large designs stay fast.

### Fixed

- The editor works when it is served under a path prefix.
- The icon catalog is included in the static build.
- Theme changes keep native controls and the system preference in sync.
