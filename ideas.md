# Ideas for Slate

A working list of product and engineering improvements that fit Slate's core
constraints: `.slate` stays readable text, the core stays dependency-free
TypeScript, and the editor remains useful without a server.

Each idea names the problem, a concrete first slice, and why it is worth doing.

## Design & editing

### Real stack layout: fill, hug and constraints

**Problem:** stacks currently control direction, gap, padding and wrapping, but
children keep fixed sizes. Designers emulate fill/hug with hand-tuned numbers,
which breaks at other widths and makes code export guesswork.

**First slice:** per-child sizing modes (`fixed`, `fill`, `hug`), alignment and
justification on frames, min/max width and height, per-side padding, and a clip
toggle. Serialize only non-default values in `.slate`; reuse the same rules in
layout, preview and exported code.

**Why:** this is the single biggest gap between a sketch tool and a layout tool
that can produce layouts developers trust.

### Rich text and typography controls

**Problem:** a text layer has one font size, weight and color. Real screens need
inline emphasis, links, mixed colors, font families, line height and letter
spacing.

**First slice:** add font family, line height and letter spacing to text layers
(including inspector controls and text measurement), then support simple inline
runs (bold/color/link). Keep the plain string as the fast path for existing
files.

**Why:** typography is most of UI quality, and accurate wrapping matters for the
existing text and viewport checks.

### Component properties, slots and variants

**Problem:** reusable components currently copy the whole main layer and track
overrides. A button cannot expose "label", a card cannot expose a slot, and
there is no variant set for states like primary/secondary or error.

**First slice:** named text/image/color properties on a master with values on
copies, plus a simple boolean/size variant set. Slots can start as designated
child frames.

**Why:** turns the Components tab into a small design system instead of a copy
shortcut.

### Measurements, guides and multi-select editing

**Problem:** while dragging or resizing there is no distance readout between
neighbors, and guides are implicit. Multi-selection only aligns and groups.

**First slice:** show live `x/y/w/h` and spacing labels during drags; add
manually placed ruler guides; edit shared properties (fill, radius, typography,
opacity) across a multi-selection.

**Why:** small quality-of-life improvements that designers use constantly.

### Image fit, crop and paste-to-image

**Problem:** image layers always use `contain`. Designers need cover/fill/crop
and usually expect pasting a screenshot or dropping a file onto the canvas to
work.

**First slice:** fit mode and focal point in the inspector, crop rectangle in
the canvas, clipboard image paste and file drop. Reuse the existing embedded
`image-data` storage.

**Why:** image-heavy screens are a common starting point for a design, and the
current placeholder-to-upload flow is still a detour.

### SVG import as editable layers

**Problem:** SVGs uploaded as images are raster display assets, not editable
shapes. Copying a small icon or illustration from a design system currently
means redrawing it.

**First slice:** parse basic SVG primitives (rect, circle, ellipse, line,
polyline, polygon, simple path bounds, text) into frames, shapes and text;
fall back to an image layer for gradients/clip paths/filters.

**Why:** makes Slate a practical place to clean up real assets without adding a
vector engine.

## Prototype & preview

### Interactions beyond links

**Problem:** prototypes only support click-through links and viewport changes.
They cannot open a sheet/dialog, return to a previous state, or react to
hover/focus.

**First slice:** layer interactions with trigger (`tap`, `hover`, `focus`),
action (`navigate`, `open overlay`, `close overlay`, `back`, `scroll to`) and
optional target state. Keep the existing `link` shorthand compatible.

**Why:** prototypes become useful for flows that are not just page-to-page
navigation, while staying readable in `.slate`.

### Interactive form preview

**Problem:** JSONForms forms are drawn as static previews; typing, toggles,
validation and visibility rules are not exercised until the React app runs.

**First slice:** make controls interactive in Preview mode for the common
JSONForms kinds (text, select, checkbox, switch, radio, slider, date), evaluate
simple `rule` conditions against local values, and show validation errors.

**Why:** catches form flow and layout problems early; the data schema and rules
are already in the document.

### Layer-anchored comments

**Problem:** comment pins are stored at canvas coordinates, so moving or
resizing a layer leaves its comment behind. Threads also have no replies or
assignment.

**First slice:** optionally anchor a comment to a layer id (serialized as a
layer reference instead of `x y` only), keep pins following when layers move,
and support simple replies/resolution history.

**Why:** review notes stay attached to the thing being reviewed and are more
useful in shared project history.

## Code & handoff

### React/MUI and daisyUI code export

**Problem:** the project framework can be MUI, egui or daisyUI, and the canvas
can render those looks, but only egui and JSONForms have a code bridge. React
teams get a picture, not a starting component.

**First slice:** export a screen as a JSX/TSX component for MUI and a daisyUI
HTML/Tailwind fragment, with tokens mapped to theme variables and stacks mapped
to flex/grid classes. Add round-trip import for the generated subset later.

**Why:** closes the gap between "designed in the look of the framework" and
"starts the implementation".

### Translation workbench

**Problem:** codebase messages can be read and JSONForms messages can be edited,
but there is no view of missing keys across languages, no preview per language,
and no check for text that only overflows after translation.

**First slice:** a Languages tab in JSONForms/Projects that lists keys per
locale, shows missing/fallback values, flags text that would clip in each
language using the existing viewport/text measurement, and previews the current
screen in another language.

**Why:** German compound words regularly break layouts; catching that while
designing is much cheaper than after localization.

### Design spec export

**Problem:** PNG mock sheets are useful for sharing, but handoff needs tokens,
components, links, checks and annotations together.

**First slice:** export a Markdown/HTML spec bundle (or optional PDF) with the
screen PNGs, token table, component usage, flow links and open checks. Keep it
deterministic so it diffs in git.

**Why:** gives non-designers and agents one readable handoff artifact without
requiring access to the editor.

### Token and theme code export

**Problem:** color tokens and company themes live in Slate, but developers
retype them as CSS variables, MUI palette values or daisyUI theme entries.

**First slice:** copy/download tokens as CSS custom properties, JSON, MUI theme
fragment and daisyUI theme block from the Tokens panel.

**Why:** small effort, removes drift between design and code from day one.

## Checks & accessibility

### More checks with quick fixes

**Problem:** Checks already cover contrast, clipping, touch targets, tokens and
flow, but many issues are still only found by eye. Findings also stop at
"something is wrong".

**First slice:** add overlapping interactive targets, spacing below 8px between
touch targets, missing i18n keys/overflow, hardcoded colors when a matching
token exists, and inconsistent component naming. Add one-click fixes for safe
cases (apply token, resize box to fit text, center in parent).

**Why:** makes the shield button proactive rather than just a report.

### Editor keyboard and screen-reader workflow

**Problem:** the canvas itself is pointer-first. Layer reordering, property
editing and selection are not fully usable with the keyboard or a screen reader.

**First slice:** keyboard navigation in the layer tree with move up/down/into/
out actions, a focus-visible selection model, live region announcements for
selection and check results, and documented shortcuts for common inspector
controls.

**Why:** improves accessibility of the editor and speeds up power users.

## Projects & collaboration

### Review-only share mode

**Problem:** share links currently carry the whole design in the URL and open
the full editor. Stakeholders who only need to comment get an editing tool.

**First slice:** a `?view=review` mode that hides editing chrome, allows pan/
zoom/screen navigation, comments and check viewing, and optionally links back
to a project file. Keep the compressed URL format for static sharing.

**Why:** lowers friction for feedback without adding a backend requirement.

### Cross-file design systems

**Problem:** reusable components, tokens and framework settings live per
project, but components cannot be shared between `.slate` files in the same
project, and token edits do not propagate between files.

**First slice:** project-level token and component library files referenced by
relative path from a `.slate` document, with resolution in the canvas, preview
and exports (and graceful fallback when the file is missing).

**Why:** real apps span multiple screens/files; a design system should too.

### Smarter file merging

**Problem:** when the open project file has a newer version, the choices are
compare, open theirs or overwrite with mine. Comparing only allows taking whole
screens.

**First slice:** layer-level compare/apply for conflicting changes, plus auto-
reload when the open file changed on disk and the editor has no local edits.

**Why:** removes the most annoying part of using an external editor or another
window alongside Slate.

## Codebase & live apps

### Higher-fidelity live capture and layer binding

**Problem:** capturing a live page measures boxes, text and pictures, but loses
pseudo-elements, gradients, shadows, transforms and hover/scroll states. The
captured layers are also not linked back to their DOM selectors.

**First slice:** capture common CSS backgrounds/shadows and `::before/::after`
content when simple; store selector metadata on captured layers so a later
capture can update matching layers instead of duplicating them.

**Why:** makes repeated capture useful for iterating on a real app screen.

### React/Tabris source adapters

**Problem:** codebase scanning currently covers Tabris/Java pages and JSONForms
forms. React apps using MUI/daisyUI outside JSONForms are invisible to the
screen list.

**First slice:** add a lightweight TSX/JSX scanner for top-level components and
forms (prop names, labels, common MUI components, text) that draws a sketch
screen with source metadata, similar to the existing Java scanner.

**Why:** broadens the "design from code" workflow to the framework the editor
already targets.

## AI agents & automation

### Expand the MCP server from layout to full editing

**Problem:** agents can compute/place/stack layout, manage flow and forms, and
export mocks, but cannot add layers, set tokens, create components, read design
checks or render screenshots.

**First slice:** add `node_add`, `node_update`, `node_delete`, `token_set`,
`component_create`, `checks_run`, `render_png` and `i18n_export` tools sharing
the same pure core functions used by the editor.

**Why:** lets an agent do a complete design edit loop (inspect, modify, check,
render) without brittle text editing of `.slate`.

### `slate` CLI for CI and agent loops

**Problem:** validation, formatting, linting, rendering and diffing currently
require opening the browser or wiring the MCP server.

**First slice:** a `bun run slate` CLI with `fmt`, `check` (design checks exit
code), `render` (screen/state PNG), `flow export`, and `convert` (JSONForms /
messages). Reuse pure modules and `export-image.ts`.

**Why:** puts design files into the same CI pipeline as code and gives shell-
based agents a simple deterministic interface.

### Agent edits with explicit before/after preview

**Problem:** the local Agent panel applies results immediately as "To Review"
steps. For complex edits it is hard to see exactly what changed or to accept
only part of a suggestion.

**First slice:** show a compact node diff (added/removed/changed layers) before
applying, allow toggling individual changes, and keep undo as the fallback.
Later, allow a model-backed planner to emit the same structured operations.

**Why:** keeps trust high while agent-driven editing grows more ambitious.

## Performance & reliability

### IndexedDB storage for large designs and images

**Problem:** designs and embedded pictures are saved in `localStorage`, which
has a small quota. Large captured screens or image-heavy files trigger the
"too big for browser memory" warning.

**First slice:** move `slate.doc` and project images to IndexedDB with a small
localStorage fallback/migration, keeping the same autosave and restore flow.

**Why:** prevents data loss for realistic image-heavy designs and raises the
ceiling for live captures.

### Undo history timeline and recovery snapshots

**Problem:** undo is a fixed stack of 80 snapshots with no labels. Users cannot
see what steps exist or jump back to a named point after many edits.

**First slice:** record short action labels (`Moved 3 layers`, `Changed fill`,
`Imported form`), show a history list with jump-to-step, and keep periodic
recovery snapshots in browser storage.

**Why:** makes editing safer and helps compare iterations without git commits.

### Virtualized heavy panels and incremental layout for huge files

**Problem:** very large documents rebuild the whole layout map on each change and
render whole layer/icon lists. Most designs are small, but large sheets slow
down.

**First slice:** layout caching per frame subtree when only one root changed,
windowed layer-tree rendering for hundreds of layers, and chunked icon grids.
Measure with `bun run bench` before and after.

**Why:** keeps the editor fast without changing the simple architecture.
