# Pain points

What gets in the way when Slate is really used. From a session on 2026-12-30 with the build of `41be98f`: the single-file
page in headless Chrome 1400 x 850 in German and English, a generated design of 7,260 layers, the command line and the
MCP tools on the designs in `samples/`, and the setup of Jira, Confluence and Claude Code.

Worst first in each section. Numbers stay: new points go to the end of the numbering, and a fixed one is marked
**Fixed** with what happens now. What to build next is in [ideas.md](ideas.md), the order of work in [todo.md](todo.md),
and the speed of large designs in [docs/performance.md](docs/performance.md#large-designs-measured).

## Lost work

1. **Two windows overwrite each other's design.** Window A renamed its design to "From A", window B its own to "From B".
   After a reload, A showed "From B". Every window keeps its design under the same key `doc`, and nothing listens for
   changes of another window (no `BroadcastChannel`, no `storage` event in `src/`). A recovery snapshot may still have the
   design, but only one is taken every two minutes and only six are kept. Fix: a key for each window and design, a lock
   with `navigator.locks`, and the question which one to go on with when both hold the same design.
2. **A misspelled property disappears on save.** `fil #ff0000` and `opacty 0.5` in a frame are skipped while reading. The
   next save writes the file without them, `designChecks` reports nothing, and an agent gets no hint either. Only the code
   view marks them. Fix: keep unknown lines on the layer and write them back, and report them with line number and the
   closest known name in `slate check`, the checks and the answers of the MCP tools.
3. **Saving a file from disk makes a copy.** A `.slate` file opened with `Ctrl+O` is saved as a download, so the
   folder fills with `shop (1).slate`. This hurts most on the page without a server, where files are the only place for
   designs. Fix: open with the File System Access API and write back, as `src/platform/page-file.ts` does for updates.

## First impression

4. **The welcome design is reported as faulty.** `samples/moonbox.slate` opens with a badge of 12 warnings, before the person
   has done anything. Of the eight samples only `dashboard.slate` is clean; `reisetipps.slate` has 21 warnings and
   `shop-flow.slate` 18. It teaches people to ignore the badge. Fix: repair the samples, and test that they stay clean.
5. **The German interface is half English. Partly fixed**: the texts of every panel, menu, message and undo step come from the
   message files, and a test finds new ones that do not. The 96 literals left are layer names, product names and prompts for
   agents. Still English are what the core and the server say: names and descriptions of components, problems in forms and
   code, reasons of a failed SVG import, errors of the server, and the content of reports and PDFs. Fix: let these name the
   kind of a problem, as focus problems do, and translate it in the interface.
6. **News are English in every language.** The dialogs after and before an update quote `docs/changelog.md`. Fix: a short
   German line for each entry, or say in the dialog that details are in English.

## Large designs

7. **Zooming stutters. Partly fixed**: a step of the wheel restyles 309 elements instead of 23,650 and takes 33 ms at 100 % and 68 ms
   with the whole design in view, where drawing the pixels is left. At 7,260 layers a frame takes about 100 ms while zooming with the wheel; panning takes about 24 ms.
   Every layer is in the page (24,241 elements), also those too small to read. See
   [the measurements](docs/performance.md#large-designs-measured).
8. **Each press of an arrow key blocks for about 80 ms**, and undo for 56 ms. Moving with a held key lags behind.
   **Partly fixed**: both take about a third of that time, as the checks wait until the design rests. Writing the history is left.
9. **Opening Overview takes 424 ms, the checks 371 ms, the command search 279 ms and Texts 258 ms** without any sign that
   something is coming. **Partly fixed**: Overview, the checks and Texts show in a quarter to a half of the time, and Overview fills in
   the rest while nothing else happens. The command search is as slow as before.
10. **The badge of the checks says "99+"** on a design where one mistake is repeated in each row. Fix: count causes, as the
    checks page does with its cards, not layers.

## Working with agents

11. **Answers can fill the whole context of an agent.** On the large design `layout_compute` answers with 391,083
    characters and `checks_run` with 278,509. Neither has a limit or says how to ask for less. Fix: at most 200 entries
    with a summary by screen, and `screen`, `under` and `kind` to narrow it down, as `requirements_list` already does.
12. **The tool list costs every conversation about 26,000 characters**, for 29 tools. The three `form_*` tools and
    `mock_export` are rarely needed. Fix: shorten the descriptions, and measure them in a test.
13. **`slate check` ends with exit code 0 when there are warnings**, and prints the hint of the last finding as its last line.
    A script that reads the end sees "Fix: Use #75726b for readable text" and no total. Fix: end with a count.
14. **Connecting Atlassian to Claude Code still ends outside of Slate**: the person has to type `/mcp` in Claude Code and
    sign in. Slate cannot see whether that happened and shows "Connected" already. Fix: name the state "Added, sign in
    with /mcp".

## Updates of the single file

15. **A company repository on a Bitbucket server cannot offer updates.** Such a server needs a sign-in and lets no other page
    read it. The settings say so, but give no way out. Fix: also take the address of a plain folder on a web server or
    network drive that holds the three files.
16. **There is no way back.** When a new version has a fault, the old file is gone. Fix: keep the previous page in IndexedDB
    and offer it in `Settings` > `Updates`.
17. **The checksum protects against broken downloads, not against a taken-over repository**, because `version.json` comes from
    the same branch as the page. Fix: sign `version.json` in CI and check it with a public key in the page.
18. **Picking the file has only been tried with a stand-in**, since a headless browser cannot open the system dialog. The real
    dialog of Chrome and Edge, and whether they remember the permission for `file://` pages, needs a test by hand.

## Developing Slate

19. **The benchmark was broken and nobody noticed.** `bun run bench` ended with `window is not defined` and then
    `check is not a function`, because `bench/` was not type-checked. **Fixed**: it runs again and `tsconfig.json` includes it.
20. **Fixed.** The tests are not type-checked. Adding `test` to `tsconfig.json` gives 114 errors, 20 of them in
    `interaction-shortcuts.test.ts`. Tests can call functions in ways that no longer exist and still pass.
21. **Fixed.** One scenario of the benchmark measures nothing: `checks panel` takes 0.001 ms, because the panel sees the same
    findings and returns early, and so do the screens and the overview. Now each of them gets something new in every run and
    has a cached scenario beside it, and the benchmark fails and names a scenario that does nothing.
22. **The slow tests are very slow on Windows.** The server suite took 141 s and the end-to-end suite 115 s side by side; both
    start many git processes. The groups have names now (`test:unit`, `test:server`, `test:e2e`). Fix that remains: reuse a
    prepared repository instead of making one for each test.
23. **A trial of the Claude setup changed the real `~/.claude.json`** of the machine, because a started program did not see a
    changed `process.env`. The code passes the environment on now. Fix that remains: a test that fails when a suite
    writes outside of its temporary folder.

## Smaller things

24. **Partly fixed**, the chips are large enough. The chips in Overview are smaller than 24 x 24 pixels (24 of them on the welcome design), and so is the name of the
    design on a phone (10 pixels wide).
25. **Fixed.** The notice about a large design covers the names of the first row of screens.
26. **Fixed.** While an update waits, the top bar has two filled blue buttons next to each other, for the preview and the update.
27. It takes 20 presses of `Tab` to get from the start of the page to the canvas. `F6` is quicker, but nothing says so there.
28. **Fixed.** The initial focus of "What's new" is on the X, so its frame is the first thing one sees.

## What worked

- Axe finds nothing in Canvas, Screens, Texts, Icons, Components, Tokens and Requirements (WCAG 2.2 AA).
- Reading and writing is stable: for all samples, writing what was read a second time gives the same bytes.
- Two builds of the same commit are identical byte by byte.
- Parsing 7,260 layers takes 23 ms, the layout 3 ms and all checks 66 ms. The time goes into the page, not into the core.
- All 1,017 messages exist in both languages with the same placeholders.
