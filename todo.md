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

- [ ] Translate what the core and the server say: components, problems in forms and code, server errors, reports and PDFs (P5).
- [ ] Decide on the language of the news (P6).

## Checks that cannot be forgotten

- [ ] Let the benchmark scenario `checks panel` do real work, and fail when a scenario takes no time (P21).
- [ ] Reuse prepared repositories in the git tests (P22).
- [ ] Fail when a suite writes outside of its temporary folder (P23).
- [ ] Refuse or keep properties of a `.slate` file that Slate does not know.

## Speed

- [ ] Work through what is left of the [next steps](docs/performance.md#next-steps) for large designs (P7 to P9): pictures of
      screens when zoomed out, then the command search.

## Later

- [ ] Save into the opened file (P3, [idea](ideas.md#save-into-the-opened-file)).
- [ ] Updates from a plain folder, a way back, and signed versions (P15 to P17, [idea](ideas.md#updates-one-can-undo-and-trust)).
- [ ] Token export, then `slate diff` for pull requests, then code export.
