# Performance

Slate is a visual editor, so it feels good only when it reacts immediately:
moving a layer, panning the canvas, selecting something or opening a panel
should never make you wait. This page explains in plain language how Slate
stays fast on large `.slate` files, how to measure a change before and after
you make it, and what to watch out for when adding a cache.

If you are new to the codebase, read this page together with
[Development](development.md). You do not need to know every module to get
started - the mental model and the checklist below are enough to make safe
performance changes.

## The short version

- The document is plain data: a tree of layers in `DesignDoc`.
- Layout turns that tree into rectangles on the canvas (`src/core/geometry/layout.ts`).
- Rendering compares the new state with what is already on screen and writes
  only what changed (`src/canvas/` for the canvas, `src/features/` for
  the panels).
- Panels, checks, text measuring and flow reports cache work they already did.
- `bun run bench` measures all of this with real timings in a simulated DOM.
  Use it before and after a change, and compare averages across several runs
  instead of trusting one number.
- `bun run perf:smoke` checks load, drag frames and panel switches in real
  headless Chromium against budgets in CI.

## A beginner's mental model

### From document to pixels

When you open a design, Slate keeps the design as a simple tree of nodes
(frames, rectangles, text, images, icons). Nothing in the saved `.slate` file
is a DOM element - the tree is just readable data.

To show that data, Slate does three jobs:

1. **Layout** (`computeLayout` in `src/core/geometry/layout.ts`). This walks the tree and
   calculates where every layer ends up, including frames that stack their
   children, fill the available width or hug their content. The result is a
   `Map` from node id to a `LayoutEntry` with `x`, `y`, `w`, `h` and parent
   information.
2. **Canvas rendering** (`renderCanvas` in `src/canvas/canvas.ts`). This turns each
   layer into a DOM element (a `div` with a class like `node-frame`), applies
   its position and look, and draws the selection handles, guides and other
   overlays on top.
3. **Panels** (`src/features/`). The Layers, Inspector, Tokens, Overview,
   Screens, Checks and Comments panels are normal DOM views built from the
   same document. They are separate from the canvas.

Everything interactive goes through the same loop:

```text
user action -> change the document or selection -> editor.emit()
            -> main.ts render(): canvas + visible panels -> screen updates
```

The loop is deliberately synchronous: when a click selects a layer, the
selection box and inspector are already correct before the browser paints the
next frame. That is simple to reason about, but it means a slow step in that
loop is immediately noticeable as lag.

### Why large files can get slow

A small design has ten layers, so even naive code is fast. With 1,800 layers,
the same code runs 180 times per frame, on every pointer move. The usual
causes of slowness are easy to spot once you know them:

- rebuilding DOM elements that did not change;
- writing CSS properties (or `dataset` values) that already have the same
  value;
- walking the whole tree several times just to find one node or its parent;
- creating strings or objects for every node on every frame;
- doing text wrapping or color parsing over and over for the same input;
- running design checks or rebuilding panels while a drag is in progress.

Most of Slate's performance work is about avoiding repeated work, not making
one clever algorithm.

## What Slate optimizes

Here is what each part of the editor does today, written so you can find it
in the code later.

### Layout

- `Editor.layout()` caches the layout map per document revision. Asking for
  the layout several times in one render returns the same map.
- While dragging, only the root layers that changed are recalculated
  (`updateLayout`), instead of recomputing every screen in the file.
- Stack and hug calculations avoid unnecessary allocations and use the same
  helper data in more than one place.
- The layout module stays pure: no DOM, no globals. That makes it easy to
  test and fast to call.

### Canvas DOM rendering (`src/canvas/layers/`, `src/canvas/overlay/`)

The canvas keeps one DOM element per layer and reuses it across renders.
Each layer has a small `LayerView` record that remembers what was last
applied (position, size, paint values, text, title, image, icon and so on).

On a render, the code compares the desired state with that record and only
writes the properties that actually changed:

- Moving a layer changes only `left` and `top`, not its fill, text or child
  elements.
- Changing a color changes only its paint styles; geometry is untouched.
- Unchanged nodes return early before touching the DOM.
- A generation counter (instead of a `Set` of visited ids) detects removed
  layers when sweeping the view map.
- Child lists are reconciled only when the list of child elements actually
  changes.
- Selection boxes, handles and guide lines have a key and are reused by
  `OverlayPainter` instead of being created again on every frame.
- Resolved token colors are cached for the duration of one render.

A new visual property goes into `Paint` in `src/canvas/layers/paint.ts`, and into
`paintOf` and `isPaintOf` there. If you forget the comparison, the canvas will keep
showing the old value. `isPaintOf` runs for every layer on every render and makes no
objects: one object per layer doubled the time of a full render of 1800 layers.

### Text measuring and wrapping (`src/core/design/text-metrics.ts`)

Texts are measured very often, so the code:

- looks up ASCII character widths in a table in a single pass;
- has a linear-time wrapping fast path (`wrapTextSpaced`) used by checks,
  viewport fitting, preview and image export;
- keeps the custom `widthOf` callback working for callers that need exact
  browser measurements (the canvas text editor still uses it).

If you change wrapping, check both `wrapText` and `wrapTextSpaced`; they are
designed to give the same line breaks for the default width function.

### Design checks and viewports (`src/core/checks/checks.ts`, `src/core/geometry/adapt-width.ts`)

Design checks inspect every layer for contrast, text fit, small targets,
layouts that break on other screen sizes, missing tokens and flow issues.
They are useful but expensive if done naively, so:

- `designChecks(doc, lines, layout)` accepts an already computed layout
  instead of always recomputing one.
- Line counts are cached per node and width, and contrast ratios are cached
  per resolved color pair.
- Viewport fitting reuses a per-fit memo for hidden descendants and can
  compare against precomputed width fits.
- Checks are deferred while a drag is in progress. The corner checks badge
  keeps showing its last result until the drag finishes, so pointer movement
  never pays for running the full audit. A large design also has to rest first.

### Panels (`src/features/`, `src/ui/stale.ts`)

Panels rebuild their DOM when their state changes, which is simple and hard
to get out of sync. To keep large documents responsive, each panel first
checks whether it needs to rebuild at all:

- **Revision cache:** each panel remembers the document revision it last
  rendered. If nothing in the document changed, re-rendering is nearly free.
- **Content cache:** a revision can change without changing what a panel
  shows (for example, moving a layer does not change the Overview paths or
  the Screens flow). Panels like Overview, Screens, Checks and Comments build
  a content key from the data they display and skip the DOM rebuild when the
  key is unchanged.
- **Layers window:** for trees with hundreds of layers, only rows near the
  scroll position are rendered, with spacers above and below.
- **Inspector:** geometry fields are updated in place while dragging, without
  rebuilding the inspector, and the selected node comes from the cached layout.
- **Icons:** failed network loads are remembered instead of being retried in
  an endless render loop; the icon browser updates grids incrementally instead
  of rebuilding every cell when more data arrives.

### Small hot paths (`src/core/`, `src/exchange/diagrams/overview.ts`)

Several helpers are called on every render or panel build, so small savings
add up:

- `resolveColor` looks up tokens directly instead of allocating a merged
  token object for every call.
- `usageReport` collects colors, components and elements in one tree walk;
  the Overview panel uses that single report instead of walking the tree
  several times.
- `flowOf` reads the screens and links once per change for all panels, and `readFlow` walks the tree once with a shared path trail and uses an index
  loop for breadth-first search instead of `Array.shift()`.
- `findNode`, `findParent`, `textOfNode` and snapshot comparison have fast
  paths for common cases.

## Measuring performance

Performance intuition is useful, but measurements keep you honest. A change
that feels faster can be slower in a benchmark, and a tiny code change can
look faster or slower simply because the computer was busy.

### What the benchmark measures

`bench/render.bench.ts` runs a set of small scenarios against generated
designs in a simulated DOM (happy-dom). It covers:

- computing the full layout and incremental layout on 120, 600 and 1,800
  node documents;
- full canvas renders and pan/selection frames;
- stack layouts with wrapped text;
- a simulated drag frame (layout + canvas + inspector geometry sync);
- color resolution and long-paragraph text wrapping;
- design checks, `.slate` parsing and serialization;
- Layers, Inspector, Checks, Screens and Overview panel renders.

Every scenario has to change the page or return another result in each run;
otherwise the benchmark names it and ends with exit code 1. A scenario marked as
cached measures how fast a panel notices that nothing changed, and must not
build its elements again. Neither looks at the time.

happy-dom is used so results are deterministic and do not require opening a
browser. It is a simplified DOM, so absolute milliseconds are not the same as
Chrome or Firefox. Compare **relative changes** on the same machine rather
than expecting the numbers to match a real browser.

### Running the benchmark

From the repository root:

```sh
bun run bench
```

That prints one line per scenario with the mean time per run. You can pass
options after `--`:

```sh
# More samples for a more stable mean
bun run bench -- --samples=9

# Only scenarios whose name contains "canvas"
bun run bench -- --filter=canvas

# Machine-readable output (useful for scripts and A/B comparisons)
bun run bench -- --json --samples=5 > bench-result.json
```

Each sample is one timed run of every iteration in that scenario after a
short warm-up. Warm-up lets the JavaScript engine optimize the code and fills
caches before the timed part starts. The report shows:

- **mean:** the average milliseconds per run;
- **SD (standard deviation):** how spread out the samples were; smaller is
  steadier;
- **median:** the middle sample; useful when one slow sample skews the mean.

If the standard deviation is large compared with the mean (for example
`0.80 ± 0.30 ms`), the result is noisy. Increase `--samples`, close other
heavy programs, and run the comparison again.

### A simple A/B workflow

An A/B test means: run the old code and the new code under the same
conditions and compare their means. Do not just run before once and after
once - alternate the versions over several rounds so that machine noise
affects both sides similarly.

A beginner-friendly way to keep the old code beside your changes:

```sh
# Save a clean copy of the current commit in a separate folder
git worktree add /tmp/slate-baseline HEAD

# Make sure both copies can find node_modules
ln -s "$PWD/node_modules" /tmp/slate-baseline/node_modules

# If the baseline bench file is old and lacks --json/--samples,
# copy the current benchmark harness into the baseline copy
cp bench/*.ts /tmp/slate-baseline/bench/
```

Then alternate running the benchmark on the baseline and your working tree,
for example five rounds each with three samples:

```sh
for i in 1 2 3 4 5; do
  (cd /tmp/slate-baseline && bun run bench -- --json --samples=3 > /tmp/base-$i.json)
  bun run bench -- --json --samples=3 > /tmp/current-$i.json
done
```

Finally, compute the mean of the per-run means for each scenario and divide
baseline by current to get a speedup ratio. A small Python one-liner works
well:

```sh
python3 - <<'PY'
import glob, json, statistics
def collect(kind):
    data = {}
    for file in sorted(glob.glob(f"/tmp/{kind}-*.json")):
        for row in json.load(open(file))["results"]:
            data.setdefault(row["label"], []).append(row["mean"])
    return data
base, current = collect("base"), collect("current")
for label in base:
    b = statistics.mean(base[label])
    c = statistics.mean(current[label])
    print(f"{label:42s} {b:8.3f} -> {c:8.3f} ms  ({b / c:.2f}x)")
PY
```

A few rules make A/B tests much easier to trust:

- run the baseline and current benchmark in the same terminal session;
- do not run tests, builds or other benchmarks at the same time;
- keep the sample count and scenarios identical on both sides;
- look at the whole table: a big win in one scenario should not hide a
  regression in another;
- for a quick check use `--filter=` so the runs finish faster.

### A real browser sanity check

happy-dom is fast and deterministic, but it is not a browser layout engine.
For changes that touch animations, real scrolling or CSS style recalculations,
also check in a browser. Two practical ways are:

1. Open the editor, load a large `.slate` file (or paste one into the app) and
   use the browser's **Performance** tab. Record a drag or a panel switch and
   look for long tasks (yellow blocks) and layout/style recalculations
   (purple blocks).
2. Run `bun run perf:smoke`. It starts a temporary server, drives headless
   Chromium over the DevTools protocol and checks load, drag-frame and
   Checks/canvas switch budgets; `--json` gives the raw timings and
   `PERF_SMOKE_*_MS` environment variables tune the budgets. It measures
   once more before it fails. CI runs it on every push and pull request.
3. For comparing two builds, measure from code with `performance.now()` around
   a synchronous event dispatch, or use a small browser script to alternate
   old and new builds automatically.

A quick example of the kind of difference a real-browser check can show:
on a generated 1,800-node stack-and-text design in headless Chromium, the
drag pointer-move path dropped from roughly 205 ms per move to around 1 ms,
page load dropped from roughly 449 ms to 186 ms, and releasing a drag dropped
from roughly 271 ms to 23 ms. Exact numbers vary by machine and browser - the
important thing is that the old and new numbers were measured the same way.

## Large designs, measured

Measured on 2026-12-30 with the single-file page in headless Chrome, 1400 x 850, on a design of 60 screens and 7,260 layers.
Medians of three runs that alternate between the page before and after the changes below, on a busy computer: good for
comparing the two columns, not as limits. Restyled elements are the same on every computer.

| What                                         | Before | After  | Elements restyled, before and after |
| -------------------------------------------- | ------ | ------ | ----------------------------------- |
| One step of the wheel, whole design          | 163 ms | 68 ms  | 23,650 and 309                      |
| One step of the wheel, at 100 %              | 122 ms | 33 ms  | 23,650 and 309                      |
| Pan by one step, whole design, at 100 %      | 68, 32 | 62, 32 | 7 and 7                             |
| Arrow key, until the page can go on          | 133 ms | 51 ms  | about 500 for both                  |
| Undo, until the page can go on               | 105 ms | 32 ms  | about 500 for both                  |
| Select a layer                               | 18 ms  | 20 ms  | about 500 for both                  |
| Open Overview, until it is painted           | 700 ms | 160 ms | 70,830 and 9,549                    |
| Open the checks, until they are painted      | 212 ms | 99 ms  | 24,617 and 955                      |
| Open Texts, until they are painted           | 471 ms | 133 ms | 25,102 and 1,440                    |
| Open the command search, until it is painted | 181 ms | 197 ms | 24,952 and 25,015                   |

Without a page, reading the file takes 23 ms, the layout 3 ms, all checks 66 ms and writing the file 18 ms. Opening the file
until its layers are there took 421 ms, most of it for 24,241 elements below `#world`.

What made the difference:

- **No inherited property changes above the layers.** `--zoom` on `#world`, `--ruler-x` on `#viewport` and `visibility`
  on `#world` each restyled every layer. `--zoom` ends at the content of a screen, the rulers carry their own place, and
  another view hides the canvas with `content-visibility`.
- **Screens outside of the window are skipped** (`content-visibility: auto` on the content of screens that clip). Titles and
  selection frames lie outside of the content.
- **The checks of a large design wait until it rests** for 300 ms (`src/app/panels/checks.ts`), from 1,200 layers on. Until then the
  badge and the edit card show the last findings, and none when another document took the place of the checked one.
  Who asks for the findings, such as the checks page, gets them at once.
- **An arrow key names the screen it stays within** (`Editor.update`), as a drag does, so layout and canvas skip the others.
- **Overview fills in portions** (`src/ui/fill.ts`): the first rows at once, the rest while the browser is idle, in parts it can skip.
- **`textRows` finds the key of a text without searching all rows**, which took time with the square of the number of texts.

The single file has 3.46 MB: 1.46 MB icons, 0.93 MB script, 0.59 MB fonts and 0.26 MB styles, the rest is mostly documentation. It loads
in 340 to 450 ms from disk.

### Next steps

One at a time, each measured before and after, and dropped when it does not help:

1. **Pictures instead of layers when zoomed out.** With the whole design in view, most of a step of the wheel is drawing its
   pixels. Below 25 % nobody can edit a layer inside of a screen. `src/canvas/screen-picture.ts`
   already draws a screen; keep the picture until a layer of that root changes (`changedRoots`).
2. **Open the command search without a modal dialog.** `showModal` makes everything behind it inert, which restyles every
   layer in view; collecting and listing the commands takes about 10 ms. Needs its own way to hold the focus and to keep screen readers inside.
3. **Do less for the history.** An arrow key writes the whole document as text twice and reads it once to name the step.
   That is about half of what is left of it.
4. **Checks in a worker.** The core has no page in it, so `designChecks` runs there unchanged. The document goes over as
   text, which takes about 40 ms to write and read, but not on the thread that paints. Only worth it above 1,200 layers.

Tried, and not worth it:

- **`will-change: transform` on `#world`** draws fewer pixels while the wheel turns, but at 100 % a step took longer (46 instead of 34 ms),
  and the picture would have to be made sharp again afterwards.
- **Icons as `<script type="text/plain">`** instead of a string in a script save 3.5 ms of 210 ms at load.

### Limits that do not depend on the computer

Times differ from run to run, so CI can only have generous limits for them. Counts are the same everywhere and
catch most mistakes earlier: elements below `#world` for each layer (3.3 now), elements restyled by one step of the wheel (from a trace, see
`test/e2e/browser.e2e.test.ts`), elements changed by one arrow key (seen with a `MutationObserver`), calls of `computeLayout` and `designChecks` for one action, and the bytes of each part of the page.
`ideas.md` in the repository lists them with the other planned checks.

## Where to look when something feels slow

| Symptom                      | Start here                                                                                    | What to check                                                                                              |
| ---------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Dragging or resizing lags    | `src/canvas/layers/tree.ts`, `src/main.ts`                                                    | Are panels rebuilding during the drag? Is `changedRoots` passed? Are styles rewritten for unchanged nodes? |
| Panning lags                 | `src/canvas/layers/tree.ts`                                                                   | Is the canvas walking the whole tree when revision did not change? Is the overlay rebuilt every frame?     |
| Selecting a layer feels slow | `src/features/inspector/`, `src/core/editing/state.ts`                                        | Inspector rebuild work, `findNode`/`findParent` walks, layout lookups.                                     |
| Text-heavy files lag         | `src/core/design/text-metrics.ts`, `src/core/geometry/layout.ts`, `src/core/checks/checks.ts` | Line wrapping called repeatedly, hug sizing, duplicate `computeLayout` calls.                              |
| Checks take long             | `src/core/checks/checks.ts`, `src/core/geometry/adapt-width.ts`, `src/app/panels/checks.ts`   | Layout passed in once? Line/contrast caches used? Checks deferred during drag?                             |
| Panel switches stutter       | `src/features/`, `src/ui/stale.ts`                                                            | Does the panel cache on revision/content? Is the Layers panel windowing long lists?                        |
| Loading a file is slow       | `src/core/format/`, `src/core/design/text-metrics.ts`                                         | Unnecessary full-tree walks at startup, eager panel renders, JSON snapshots for history.                   |

## Adding a safe optimization

Before you edit, write down what the code does now and which scenario in
`bun run bench` should get faster. After the edit, run the same scenario and
the tests.

A checklist that prevents most bugs:

1. **Identify the exact cost.** Use a profiler or the benchmark first. A
   guess like "the DOM is slow" is rarely specific enough.
2. **Prefer skipping work over caching.** For example, comparing a numeric
   field is cheaper than creating a signature string, and skipping an
   unchanged DOM write is safer than caching the resulting element.
3. **Choose the right cache key.**
   - Keyed by document revision: safe for data that only changes when
     `docRevision` changes, like layout.
   - Keyed by rendered content: safe when the output only depends on that
     content, like the Overview groups.
   - Keyed by an object or token string: only safe while that object is
     immutable or keyed by its value.
4. **Invalidate carefully.** Nodes are mutated in place by the editor, so a
   `WeakMap<DesignNode, ...>` that stores derived values can go stale when a
   field changes. Store the inputs you compared, or recompute per render.
5. **Keep tests honest.** Add a regression test when a cache has an
   invalidation case (change the input and check that the output updates, not
   just that the cache hits).
6. **Do not change behaviour to make a benchmark faster.** The `.slate`
   format, layout results, checks, keyboard shortcuts and DOM selectors are
   contracts. A faster wrong result is still wrong.
7. **Keep the core pure.** `text-metrics.ts`, `layout.ts`, `checks.ts` and
   `flow.ts` should not touch the DOM; that keeps them easy to test and
   usable from the CLI and MCP tools.
8. **Measure again.** Run the same A/B comparison as before. If a benchmark
   gets slower for no good reason, investigate before committing.

## Verification commands

Before committing a performance change, run:

```sh
bun run typecheck
bun test
bun run build
bun run bench
```

`bun test` includes the unit, integration and end-to-end suites. `bun run
build` checks the static export, including the self-contained `dist/index.html`
and the Android/desktop assets. If your change touches only documentation,
`bun test test/features/docs.test.ts` is enough for a quick check, but running the full
suite before pushing is cheap and catches accidental imports.

## Glossary

- **Render:** one pass that updates the visible document on screen.
- **Reconcile:** compare the desired DOM with the existing DOM and change only
  what differs, keeping elements reusable.
- **Revision (`docRevision`):** a number that increases whenever the document
  content changes. Panels and layout caches use it to know when old results
  are invalid.
- **Cache invalidation:** deciding when a stored result is no longer true.
  Most bugs in performance work are invalidation bugs, not slow code.
- **Frame:** one browser repaint opportunity (about 16 ms at 60 fps). Work
  that takes longer than that shows up as stutter.
- **Hot path:** code that runs very often (for example on every pointer move
  or for every node), where small costs add up.
- **Mean / median / standard deviation:** average, middle value, and spread
  of a set of measurements.
- **A/B test:** compare two versions under the same conditions and run them
  alternately so noise affects both fairly.
- **Geometric mean (geomean):** a way to average speedup ratios across
  scenarios that have very different absolute costs.
- **happy-dom:** a lightweight DOM implementation used by the tests and the
  benchmark so they run without a browser.
- **Headless browser:** a real browser (for example Chromium) controlled by a
  script without showing a window.
