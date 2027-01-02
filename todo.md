# Open tasks

What is still to do, the most useful first in each section. What is done is in the [changelog](docs/changelog.md), and how to
measure and speed up large designs in [Performance](docs/performance.md#next-steps).

## Started, and worth finishing first

- [ ] **Link a T3 Code thread or a Claude session in the AI menu.** The server can list, read and continue them:
      `workspace/agents/{thread,claude-sessions,t3}.ts`, `GET /api/agent/sessions?project=`, `GET /api/agent/thread?reference=`,
      `GET` and `POST /api/agent/sessions/<id>`. Missing: the picker and the linked conversation in `src/features/agent/`, the
      requests in `src/api/agents.ts`, the messages in both languages, `docs/agents.md` and the changelog.
- [ ] **Projects without a server.** On the page from disk: open a folder of this computer as a project (File System Access
      API), keep projects in the browser where that is missing, and import from a folder, a public repository or dropped files.
- [ ] **A calmer project panel.** A compact list with small previews, one `New` button for every way to start, and a menu for
      each row instead of many buttons.
- [ ] **Code export in the editor.** `slate export` and the tool `code_export` exist; the interface needs a way to copy and save
      the code of a layer, a screen or the theme (`exportCode` in `src/exchange/web/export-code.ts`).

## Keeping work safe

- [ ] **One design per window.** Two windows write to the same key `doc`, and the last one wins. Keep each design as `doc:<id>`,
      remember the id in `sessionStorage`, hold a lock with `navigator.locks`, and offer "Open a copy" or "Continue here".
- [ ] **Save into the opened file.** A `.slate` file from this computer is saved as a new download each time. Use the File System
      Access API, and compare with the file on disk before writing.
- [ ] A text edit is lost when a script changes the view while it is open.

## Language

- [ ] Translate what the core and the server say: names of components, problems in forms and code, server errors, reports and PDFs.
- [ ] Decide on the language of "What's new", which quotes the English changelog.
- [ ] Editing a translated label in the canvas replaces its message key with the text.
- [ ] The controls of the preview reset an unknown `session.language` while they are drawn. Drawing should not change anything.

## Editor

- [ ] The badge of the checks counts layers and ends at "99+". Count causes, as the cards of the checks do.
- [ ] Say "Press F6 for the canvas" at the first stop of `Tab`. Without it, the canvas is 20 stops away.
- [ ] Name the state after connecting Jira and Confluence to Claude Code "Added, sign in with /mcp" instead of "Connected".
- [ ] Chips in Overview and the name of the design on a phone are smaller than 24 x 24 pixels.
- [ ] The color swatch does not follow the name of a color that is typed.
- [ ] An icon is not painted again when only its `fill` changes.
- [ ] Every new button gets the id `button`. Derive it from the label and keep it unique.

## Large designs

- [ ] Show screens as pictures when zoomed out, so that the number of elements depends on what can be seen.
- [ ] The command search takes about 280 ms before it shows anything. Open it at once and fill it in pieces.
- [ ] Each press of an arrow key writes the whole history. Group the steps of a held key.

## Live mode

- [ ] Sign-in does not work when the app sends people to another site for it.
- [ ] Slate and the app behind the proxy share one `localStorage`.
- [ ] `import()` in scripts that are not modules, and in files of workers, is not sent through the proxy.
- [ ] Capture misses masked icons, line breaks in text areas, italic and underlined text, and text directly in `body`. It draws
      outlines through floating labels and leaves a gap of one pixel in the heads of tables.

## Server-driven modules

- [ ] The drawn navigation is stale after a page is deleted or renamed.
- [ ] A duplicated page keeps the id of its screen and is left out of the export.
- [ ] Some parts look different from the app: navigation, the Clear button of a search, sliders, tabs, steppers and details of rows.

## New features

- [ ] **Design from a ticket.** `Start from this story` gives chosen stories to the agent with the components of the project: one
      screen and its error state for each, linked with `tracks`.
- [ ] **Copy for Jira.** A picture of the screens and a table of what they cover, ready to paste. Slate itself keeps to reading.
- [ ] **Interactions beyond links.** Open and close an overlay, go back, scroll, and react to hover and focus. `link` stays as it is.
- [ ] **Forms to try out.** Type, toggle, validate and apply rules in the preview of JSONForms.
- [ ] **Comments on layers.** A pin follows its layer, and has replies.

## Code

- [ ] `src/canvas/input/layer-drag.ts` belongs to the layers panel, which is its only user.
- [ ] Work through the known limits in [Code for the web](docs/code-export.md).

## To try by hand

- [ ] Download an update through the browser with a real sign-in to a Bitbucket server.
- [ ] `bun run setup` on a Linux desktop: the systemd timer and the link that the settings open.
