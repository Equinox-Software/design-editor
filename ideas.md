# Ideas for Slate

A working list of product and engineering improvements that fit Slate's core
constraints: `.slate` stays readable text, the core stays dependency-free
TypeScript, and the editor remains useful without a server.

Each idea names the problem, a concrete first slice, why it is worth doing, and how a machine can tell that it works.
Numbers such as "pain point 3" refer to [pain-points.md](pain-points.md). The order of work is in [todo.md](todo.md).

| Idea                                                                   | Effect | Effort | Solves pain point |
| ---------------------------------------------------------------------- | ------ | ------ | ----------------- |
| [One design per window](#one-design-per-window)                        | high   | small  | 1                 |
| [Nothing gets lost in a file](#nothing-gets-lost-in-a-file)            | high   | small  | 2                 |
| [Save into the opened file](#save-into-the-opened-file)                | high   | medium | 3                 |
| [Finish the translation](#finish-the-translation)                      | high   | medium | 5, 6              |
| [Clean samples](#clean-samples)                                        | medium | small  | 4                 |
| [Answers of a bearable size](#answers-of-a-bearable-size)              | high   | small  | 11, 12, 13        |
| [Token and theme code export](#token-and-theme-code-export)            | high   | small  |                   |
| [Draw only what can be seen](#draw-only-what-can-be-seen)              | high   | medium | 7, 8              |
| [Design from a ticket](#design-from-a-ticket)                          | high   | medium |                   |
| [Design review in pull requests](#design-review-in-pull-requests)      | high   | medium |                   |
| [React/MUI and daisyUI code export](#reactmui-and-daisyui-code-export) | high   | large  |                   |
| [Updates one can undo and trust](#updates-one-can-undo-and-trust)      | medium | medium | 15, 16, 17        |
| [Interactive form preview](#interactive-form-preview)                  | medium | medium |                   |
| [Interactions beyond links](#interactions-beyond-links)                | medium | large  |                   |
| [Layer-anchored comments](#layer-anchored-comments)                    | medium | small  |                   |

## Keeping work safe

### One design per window

**Problem:** all windows keep their design under one key in the browser. The one that writes last wins, and the other
design is gone after a reload.

**First slice:** give each design an id and keep it as `doc:<id>`; the window remembers its id in `sessionStorage`, which
survives a reload. A window without an id takes the last design. Hold `navigator.locks` for the id, and when it is taken,
offer "open a copy" or "continue here". Keep the last ten designs and list them under `Open`, which also gives the page
without a server something like projects. Read the old key `doc` once.

**Why:** the only known way to lose work without doing anything wrong.

**Check:** the browser test of pain point 1 with two pages in one context, and a unit test for the move from the old key.

### Nothing gets lost in a file

**Problem:** the parser skips properties it does not know, and the next save drops them. A typing error of a person or an
agent, or a file of a newer Slate, silently loses its content.

**First slice:** collect unknown lines in `node.unknown` with their text, write them back in place, and report each as a
warning with line and suggestion ("`opacty`: did you mean `opacity`?"). The names come from the same list that the
suggestions of the code view use. `slate fmt --check` and the MCP tools name them too.

**Why:** a text format is a promise that the text is safe. It also lets old and new versions of Slate share a repository.

**Check:** a property test that puts a random unknown line into every kind of block and expects it back unchanged.

### Save into the opened file

**Problem:** designs from this computer are saved as downloads, each time a new copy.

**First slice:** where the browser has `showOpenFilePicker`, open and save with a handle, remember the last ones in
IndexedDB, and show the file name with a saved or unsaved dot. Before writing, compare the text on disk with what was
opened, and reuse the comparison of projects when somebody else changed it. Dropping a file on the canvas gives a handle too
(`getAsFileSystemHandle`). Automatic saving then works for these files as well.

**Why:** makes the single file in a bookmark a full editor for a folder of designs in a git repository.

**Check:** unit tests with a handle in memory, as in `test/features/update-dialog.test.ts`, for changed on disk, refused and
moved files.

### Updates one can undo and trust

**Problem:** the updater reads only public git hosts, cannot go back, and trusts whoever can write to the branch.

**First slice:** keep the page that is replaced in IndexedDB and offer "Back to the version of ..." in the settings. Take
the address of a folder (`https://intranet/slate/` with CORS) besides git addresses. Sign `version.json` in CI with an
Ed25519 key and check it with `crypto.subtle` before anything is written.

**Why:** a tool that replaces itself has to be the most careful part of it.

**Check:** a changed byte in the page, the version or the signature has to end in an unchanged file.

## First steps and interface

### Finish the translation

**Problem:** the German interface changes to English in the edit card, the library and most messages.

**First slice:** connect the hundred finished but unused messages, then translate by how often a part is seen: edit card,
messages, screens, library, find, project wizard, agent. Add the check for literal texts below at the same time, with
the files that are not done as a list that may only get shorter.

**Why:** a mixed interface looks unfinished in the first ten seconds, however good the rest is.

**Check:** see [literal texts](#deterministic-checks), and a browser test that opens each view in German and looks for a list
of English words.

### Clean samples

**Problem:** seven of eight samples have findings, among them the welcome design.

**First slice:** apply the suggested fixes, mark a start screen, and leave one design with mistakes on purpose, named "Checks
to try out", for the introduction.

**Why:** a badge that is green at the start means something when it changes.

**Check:** `slate check --strict` on all samples but that one in CI.

### A calmer start and top bar

**Problem:** with a waiting update, two filled buttons compete, a large design covers its own screens with a notice, and
the badge counts to "99+".

**First slice:** the update button becomes an outlined icon with a dot; the notice moves into the pile of messages with
its two actions; the badge counts causes. Show "Press F6 for the canvas" as the first stop of `Tab`, next to the existing
link to skip to the canvas.

**Why:** small things, each seen all day.

**Check:** a test that at most one `.btn-primary` is visible in the top bar, and one for the number of the badge.

### Say that something is coming

**Problem:** on large designs the command search blocks for about 200 ms before it shows anything, Overview, checks and Texts for 100 to 160 ms.

**First slice:** switch the tab at once, paint the existing skeleton, and fill it in the next frame when the design has more than
1,200 layers. Do the work in pieces with `scheduler.yield()` where there is one.

**Why:** the same time feels half as long when the click is answered.

**Check:** `perf:smoke` measures the time from the click to the first change on screen, with a budget of 100 ms.

## From requirement to screen

### Design from a ticket

**Problem:** the Requirements tab knows the epic and its stories, but each screen is still started by hand. The button for a new
screen makes an empty frame with the title.

**First slice:** `Start from this story` lets a person choose the stories and hands them to the agent of the panel with the
components of the project's framework: one screen and its error state for each story, linked with `tracks`. The result is a
suggestion that can be taken layer by layer. Without an agent it makes frames from the acceptance criteria as notes.

**Why:** connects the three things Slate already has, which are tickets, agents and the diff of suggestions.

**Check:** every new root frame has a reference, and `requirements_list` with `show: "open"` no longer lists the chosen stories.

### Tell the ticket about the design

**Problem:** Slate only reads. Whoever looks at the Jira issue does not see that a design exists, or an old picture of it.

**First slice:** `Copy for Jira`: a picture of the covering screens and a short table of what is covered, ready to paste. This needs no
rights to write. As a second step and only when switched on, a link from the issue to the review page.

**Why:** brings the design to those who never open Slate, without weakening "Slate only reads".

**Check:** the text is the same for the same design, compared with a stored example.

### Coverage as a report

**Problem:** which stories are not designed yet can only be seen in the tab.

**First slice:** `slate requirements <file> [--json] [--fail-open]` with the numbers of the tab, and a page in the PDF.

**Why:** makes "is it designed?" a question a pipeline can answer.

**Check:** the command and the MCP tool share one function and are compared in a test.

## Prototype and preview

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

## Code and handoff

### React/MUI and daisyUI code export

**Problem:** the project framework can be MUI, egui or daisyUI, and the canvas
can render those looks, but only egui and JSONForms have a code bridge. React
teams get a picture, not a starting component.

**First slice:** export a screen as a JSX/TSX component for MUI and a daisyUI
HTML/Tailwind fragment, with tokens mapped to theme variables and stacks mapped
to flex/grid classes. Add round-trip import for the generated subset later.

**Why:** closes the gap between "designed in the look of the framework" and
"starts the implementation".

### Token and theme code export

**Problem:** color tokens and company themes live in Slate, but developers
retype them as CSS variables, MUI palette values or daisyUI theme entries.

**First slice:** copy/download tokens as CSS custom properties, JSON, MUI theme
fragment and daisyUI theme block from the Tokens panel.

**Why:** small effort, removes drift between design and code from day one.

### Design review in pull requests

**Problem:** `.slate` files are text, but a reviewer of a pull request sees numbers change, not a screen.

**First slice:** `slate diff <old> <new> --out folder` writes pictures of before and after for each changed screen, with the changed
layers framed, and a Markdown summary with new findings. A documented CI step puts it into the pull request. The comparison
of the editor already has the logic in `src/core/editing/compare.ts`.

**Why:** "design lives next to code" pays off at the moment of the review.

**Check:** the same two files give the same bytes; stored examples for added, moved, renamed and removed layers.

## Agents

### Answers of a bearable size

**Problem:** two tools answer with up to 391,000 characters, and the list of tools costs 26,000 before any work starts.

**First slice:** a common limit of about 20,000 characters for each answer, with a summary by screen first and a sentence on how to
ask for less. `screen`, `under` and `kind` as arguments of `layout_compute` and `checks_run`. A change answers with the
changed lines and their findings instead of the whole design. Shorter descriptions.

**Why:** agents get slower and worse with every page they do not need.

**Check:** a test calls all tools with the design of 7,260 layers and fails above the limit.

### One call for "is it good?"

**Problem:** after a change an agent has to call `layout_check`, `checks_run` and `render_png`, and often forgets one.

**First slice:** `design_review` compares with the last saved version and answers with new and solved findings, the open requirements
of the touched screens, and a small picture.

**Why:** a fixed end of every task gives the same quality each time, whatever the agent.

**Check:** a design with one planted mistake of each kind; the answer has to name exactly these.

## Large designs

### Draw only what can be seen

**Problem:** every layer is an element of the page, also when it lies far outside or is smaller than a pixel.

**First slice:** below about 25 % zoom show screens that are not selected as pictures, kept until the screen changes. Screens outside of the window are skipped already. Details and the order of trials are in [performance.md](docs/performance.md#next-steps).

**Why:** time then depends on what is on screen, not on the size of the file.

**Check:** a budget for the number of elements below `#world` at 16 % and 100 % zoom, which is the same on every computer.

## Deterministic checks

Checks that answer yes or no in the same way on each computer. Times are not among them: they belong to `perf:smoke`,
with generous limits. Beside these there are formatting, lint, types, the layers of the architecture, and the build and
smoke tests of the packages. Where each check lives is in [Development](docs/development.md#checks).

| Check                     | What it fails on                                                                      | State today                                |
| ------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------ |
| Literal texts             | A text for people in `src/{app,canvas,features,ui}` that does not come from `m`       | checked, 96 known, none of them for people |
| Messages                  | A key or placeholder missing in a language, a key nobody uses                         | checked                                    |
| Types of the tests        | Tests that call what is not there any more                                            | checked by `typecheck`                     |
| Unreachable code          | A file nothing imports, an export nobody else uses                                    | checked                                    |
| Borders of the code       | DOM, requests, dialogs, programs or chance in a folder that has no business with them | checked                                    |
| Benchmark runs            | A scenario that throws, does nothing, or builds a cached panel again                  | checked                                    |
| Unknown properties        | A line in a `.slate` file that Slate would drop                                       | dropped without a word                     |
| Read and write again      | A random design that is different after writing and reading                           | checked with 200 designs                   |
| Samples                   | A sample with findings, or not in the form `slate fmt` writes                         | checked, 7 have known findings             |
| Pictures of the samples   | `slate render --svg` gives another picture than the stored one                        | checked                                    |
| Same build                | Two builds of a commit that differ                                                    | checked                                    |
| Size of the page          | Parts above a budget                                                                  | checked                                    |
| Number of elements        | Too many elements for a layer below `#world`                                          | checked                                    |
| Size of answers           | An MCP tool above 20,000 characters, the tool list above 28,600                       | checked, 2 tools known to be longer        |
| Accessibility             | An axe finding in 11 views: light, dark, on a phone and in German                     | checked in Chrome                          |
| Quiet page                | A request of the page from disk to anything but the update repository                 | checked in Chrome                          |
| Published version         | `version.json` that does not match its `index.html`                                   | checked before publishing                  |
| Tests stay in their place | A suite that starts a program with the home of the person who runs it                 | checked, the home is temporary             |

Lists of known exceptions may only get shorter: a check compares with the stored list and also fails when an entry is no
longer needed. That way each check can start before everything is repaired.

## Done

Ideas of the first list that are built. Their history is in the [changelog](docs/changelog.md).

| Idea                                           | Where it is                                                       |
| ---------------------------------------------- | ----------------------------------------------------------------- |
| Real stack layout: fill, hug and constraints   | `src/core/geometry/stack-layout.ts`, sizing in the edit card      |
| Rich text and typography controls              | `runs` of a text layer, text part of the edit card                |
| Component properties, slots and variants       | `src/core/components/component-properties.ts`, Library            |
| Measurements, guides and multi-select editing  | rulers, distances while dragging, edit card for several layers    |
| Image fit, crop and paste-to-image             | `src/canvas/image-import.ts`                                      |
| SVG import as editable layers                  | `src/exchange/image/svg-import.ts`                                |
| Translation workbench                          | Library > Texts                                                   |
| Design spec export                             | [PDF export](docs/pdf-export.md)                                  |
| More checks with quick fixes                   | `src/features/checks/`                                            |
| Editor keyboard and screen-reader workflow     | [Shortcuts](docs/shortcuts.md#without-a-mouse)                    |
| Review-only share mode                         | `Copy review link`                                                |
| Cross-file design systems                      | `use "file"`                                                      |
| Smarter file merging                           | comparison with single layers to take over, reload from disk      |
| Higher-fidelity live capture and layer binding | shadows, `::before`, `::after` and selectors from `page/capture/` |
| React/Tabris source adapters                   | `codebase/react/`, `codebase/java/`                               |
| Expand the MCP server to full editing          | 29 tools, see [Agents](docs/agents.md)                            |
| `slate` CLI for CI and agent loops             | `slate.ts`                                                        |
| Agent edits with explicit before/after preview | `src/features/agent/agent-diff.ts`                                |
| IndexedDB storage                              | `src/platform/design-storage.ts`                                  |
| Undo history timeline and recovery snapshots   | `src/features/versions/`                                          |
| Virtualized panels and incremental layout      | [Performance](docs/performance.md)                                |
