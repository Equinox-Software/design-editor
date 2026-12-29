# Projects

A project is a workspace: a folder of `.slate` designs - plus whatever else
came with it (assets, docs, a `.git` when it was cloned) - for one UI job.
The editor works on one design at a time; a project is where those designs
live together, where their versions are kept, and where the codebase the UI
belongs to is connected.

Projects sit in a workspace root on the machine running `serve.ts`:

```
~/.local/share/slate/projects      # default
$SLATE_PROJECTS                   # override
```

There is no limit on the number of projects: every folder in the root is one
workspace, and the `Projects` tab lists them all.

## The Projects tab

The `Projects` tab opens on a workspace summary with the folder on disk and
the number of projects and designs, above one card per project. Each card
shows the project's name and monogram, its `.slate` files with their sizes,
and its details below. Click a file to open it in the editor; the project with
the open file gets an **Open** chip and its active file is highlighted. The
project chip next to the file name in the top bar shows which project file the
document belongs to.

Each card also carries its **project settings** - the **Framework** the
designs are built for (`MUI (React)`, `egui (Rust)` or `daisyUI (Tailwind)`) -
its **codebase** link, its **live app** address and its **History**.
Switching the framework warns when the project's designs use components that
framework does not have.

## The wizard

**New project** creates a folder from a starter template - a blank design, the
Moonbox player, the MUI search form, the shop flow, the icon sheet, the
Reisetipps guide or a Rust egui app window - shown as cards with a short
description. Leaving the default (Blank) is fine: a workspace without a chosen
template starts from one empty Home screen. The new design opens right away.

**Import project** brings an existing project in:

- **From git** - paste an HTTPS, SSH or `git@` repository URL (or a local
  repository path). The repository is shallow-cloned into the workspace and
  its first `.slate` design opens. Private repos use the machine's git
  credentials (`~/.gitconfig`, credential helper, SSH keys).
- **Local folder** - browse the filesystem (the `↑ Up` button and the editable
  path field move around), pick a folder and it is copied into the workspace -
  skipping junk like `.git`, `node_modules`, `dist` or `.venv`.

Both import modes also take an optional **Starter design**: pick a template and
its design is added to the imported workspace (as its own file), so a cloned
code repository without `.slate` files still starts with something to design
in. The default adds nothing.

The project's folder name comes from the name field; it defaults to the
repository or folder name and is sanitized to one safe path segment.

## Templates

The built-in templates ship with the editor. To add your own, put `.slate`
files in a `.templates` folder inside the workspace root:

```
~/.local/share/slate/projects/.templates/brand-kit.slate
```

Every `.slate` there (subfolders allowed) appears in the wizard as a template
named after the file, next to the built-ins. The folder is hidden from the
projects list.

## Saving

When the open document belongs to a project, **Save** (`Cmd+S` or `Ctrl+S`)
writes it back to its file and the workspace commits that as a version. With
**Save automatically** on in the settings, a changed file is saved again after
the chosen interval in seconds. Without a project it
downloads a `.slate` file as before. The editor still autosaves the open
design to IndexedDB (including embedded pictures), migrating any legacy
`localStorage` copy and falling back to `localStorage` when IndexedDB is
unavailable, so a reload never loses work. Periodic recovery snapshots of the
open design are kept in browser storage and listed under **History**.

## Version history

Every workspace is also a git repository. Creating a project, importing a
folder and saving a design are each committed, so the workspace has a full
history of its UI changes:

- **History** on a project card lists the recent commits (hash, message,
  relative date).
- **Diff** shows a commit's patch inline.
- **Restore** puts a commit's files back and records the restore as a new
  commit - the history is append-only, nothing is ever rewritten.

A design in a project can `use "design-system.slate"` (relative to its own
folder) to share tokens, reusable components and pictures across files; the
library resolves in the canvas, preview, checks and exports, and missing files
are listed as check warnings. Shared components appear in the Components tab
with a **shared library** label.

When a save conflicts with a newer version, **Compare** shows both versions
screen by screen and layer by layer. Besides taking a whole screen over, one
layer change at a time can be taken (or restored from an older version). A
project file that changed on disk reloads by itself while it has no local
edits.

Versioning is local and best effort: the editor never pushes, and a save still
succeeds when git is unavailable. An imported git repository keeps its own
history and the workspace's versions are committed on top of it. A machine
without a configured git identity gets commits as `Slate`.

## Connecting a codebase

**Connect codebase** on a project card links the workspace to the local folder
of the codebase whose UI is being designed (picked with the same folder
browser). The link is stored in `.slate-workspace.json` inside the workspace
and shows on the card - with **Change** and **Disconnect** - so it is always
clear which code a workspace's designs belong to. **Screens in code** lists
Tabris pages and dialogs written in Java, JSONForms ui schemas, and exported
React components in `.tsx`/`.jsx` files. A React component is sketched from its
JSX: common MUI and daisyUI components (buttons, text fields, selects,
toggles, cards, lists, tables, tabs, dialogs, alerts and more), props such as
labels, placeholders and `helperText`, text, simple constants, conditionals
and `t(...)`/`formatMessage` labels. Screens get `source` metadata
(`file#Component`) so **Compare with code** redraws them too. Drawn screens use
the chosen language's texts from Java/Tabris `.properties` bundles and React
`messages.json` files in the codebase. The file is machine-local
configuration, excluded from the workspace's git, so restoring a version never
drops the link. A path that has moved away is marked `missing`; the designs
stay usable either way.

## The API

`serve.ts` exposes the workspace over HTTP (see `project-server.ts`):

| Route                                              | What it does                                                                                 |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `GET /api/projects`                                | Workspace root, templates (with descriptions) and every project with its files and codebase. |
| `POST /api/projects`                               | Create a project: `{ name, template }`.                                                      |
| `POST /api/projects/import`                        | `{ kind: "git", url, name?, template? }` or `{ kind: "folder", path, name?, template? }`.    |
| `GET /api/projects/<name>/file?path=`              | Read one file.                                                                               |
| `PUT /api/projects/<name>/file?path=`              | Write one file; returns the new version.                                                     |
| `PUT /api/projects/<name>/framework`               | Save the project's framework: `{ framework }`.                                               |
| `POST /api/projects/<name>/codebase`               | Connect a codebase: `{ path }`.                                                              |
| `DELETE /api/projects/<name>/codebase`             | Disconnect it.                                                                               |
| `GET /api/projects/<name>/history`                 | Recent commits of the workspace.                                                             |
| `GET /api/projects/<name>/history/<hash>`          | One commit with its files and patch.                                                         |
| `POST /api/projects/<name>/history/<hash>/restore` | Bring that version back as a new commit.                                                     |
| `GET /api/fs/browse?path=`                         | List folders for the folder picker.                                                          |
| `GET /api/network`                                 | The local URL and LAN `Network:` URLs, when started with `--host`.                           |

Every path resolves inside the project folder, so a request cannot read or
write outside it; `.git` and the workspace settings are not design files; and
writes from another origin are refused.

## Limits

- Projects need `serve.ts` - a static deployment serves the editor but has no
  workspace.
- Versioning needs `git` on the machine; without it saves still work but no
  history is kept.
- The editor commits but never pushes, and it does not run git hooks.
- Files are handled as text (designs, JSON, Markdown).
- React screens are sketched from JSX source, not executed: hooks, state,
  data fetching and custom component internals are not evaluated, and custom
  components are sketched from their children.
