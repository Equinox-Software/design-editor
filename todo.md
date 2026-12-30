# Remaining work

In the order of the most effect for the least work. "P" is the number in [pain-points.md](pain-points.md), the links lead to
[ideas.md](ideas.md).

## Next

- [ ] Give each window its own design, so that two windows cannot overwrite each other (P1, [idea](ideas.md#one-design-per-window)).
- [ ] Keep and report unknown lines of `.slate` files instead of dropping them (P2, [idea](ideas.md#nothing-gets-lost-in-a-file)).
- [ ] Limit the answers of `layout_compute` and `checks_run`, and end `slate check` with a count (P11, P13, [idea](ideas.md#answers-of-a-bearable-size)).
- [ ] Repair the samples and check them in CI (P4, [idea](ideas.md#clean-samples)).
- [ ] Try the update with the real file dialog of Chrome and Edge, with and without a restart of the browser (P18).

## Translation

- [ ] Connect the finished but unused messages (`project_wizard_*`, `projects_*`, `doc_*`, `screens_*` and others, about 100), or delete those that no longer fit (P5).
- [ ] Translate the remaining visible English-only UI modules: inspector, messages of `toast`, screens, library, find, history, git, project wizard, PDF export dialog, agent.
- [ ] Add automated i18n coverage: English/German key parity, placeholder parity, unused keys, literal texts with a list of exceptions, German shell and picker strings, `document.documentElement.lang`, and language switching.
- [ ] Decide on the language of the news (P6).
- [ ] Run a final pass over generated Paraglide output, docs, and changelog once the remaining translations are in.

## Checks that cannot be forgotten

- [ ] Type-check the tests: 114 errors to repair, then add `test` to `tsconfig.json` (P20).
- [ ] Run `bun run bench -- --samples=1` in CI, and repair the scenario `checks panel` (P21).
- [ ] Compare SVGs of the samples, two builds of a commit and the sizes of the page with stored values.
- [ ] Axe for every view in CI, starting with the small chips in Overview (P24).
- [ ] After publishing, let CI read the branch `web` and compare the checksum.
- [ ] Reuse prepared repositories in the git tests, and name the groups of tests in `package.json` (P22).

## Speed

- [ ] Work through the [next steps](docs/performance.md#next-steps) for large designs (P7 to P9).

## Later

- [ ] Save into the opened file (P3, [idea](ideas.md#save-into-the-opened-file)).
- [ ] Updates from a plain folder, a way back, and signed versions (P15 to P17, [idea](ideas.md#updates-one-can-undo-and-trust)).
- [ ] Token export, then `slate diff` for pull requests, then code export.
