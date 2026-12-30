# Projects

A project is a workspace: a folder of `.slate` designs - plus whatever else
came with it (assets, docs, a `.git` when it was cloned) - for one UI job.
The editor works on one design at a time; a project is where those designs
live together, where their versions are kept, and where the codebase the UI
belongs to is connected.

Projects sit side by side in one folder, the workspace root, on the machine running `serve.ts`:

```
C:\dev\slate                       # default on Windows
~/.local/share/slate/projects      # default on macOS and Linux
$SLATE_PROJECTS                    # override
```

If `C:\dev\slate` does not exist yet when the editor starts on Windows, projects in
`~\.local\share\slate\projects` are moved there.

Every folder in the root is one project. The folder icon at the top left lists them
with their designs, the open project first and then the ones changed last; a click opens a design.
The name beside the icon shows which project file is open. From four projects on, a field searches
the names of projects and designs.

## Keeping order

- `+` on a project makes a **new design** in it. Slashes in the name make folders: `checkout/payment`.
- The menu of a project (`…`) also **adds files**, or the open design while that belongs to no project,
  and **renames** or **removes** the project. Files can be dropped on a project too.
- The menu of a design **renames**, **duplicates** or **deletes** it. Each of these is a version, so a
  deleted design comes back from the `History` of the project.
- A removed project is not deleted: its folder moves to `.trash` in the workspace root. Move it back to
  have it again, or delete it there for good.

The open design follows when it or its project gets another name.

## Project settings

`Settings` on a card holds its **project settings** - the **framework** the designs are built for
(`MUI (React)`, `egui (Rust)` or `daisyUI (Tailwind)`), its [look](design-editor.md#component-looks-and-frameworks),
the git repository it is pushed to and its **codebase** link - and its **History**. Switching the
framework warns when the project's designs use components that framework does not have.

## Creating and importing

**New project** creates a folder from a starter template, shown as a searchable
gallery grouped by use case: mobile apps (Moonbox player, shop flow, Reisetipps
guide), dashboards (operations dashboard), settings pages (account settings),
form flows (MUI search form), desktop apps (Rust egui window) and reference
sheets (icon sheet), plus a blank design. Each card has a short description.
Leaving Blank is fine: a workspace without a chosen template starts from one
empty Home screen. The new design opens right away.

**Import** makes a project of something that is there already:

- **Files** - drop `.slate` designs, JSONForms layouts or app modules (`.json`), or choose them. Dropping
  them anywhere on the list of projects opens the import with them.
- **Git** - paste an HTTPS, SSH or `git@` repository URL (or a local
  repository path). The repository is shallow-cloned into the workspace and
  its first `.slate` design opens. Private repos use the machine's git
  credentials (`~/.gitconfig`, credential helper, SSH keys).
- **Folder** - pick a folder and it is copied into the workspace -
  skipping junk like `.git`, `node_modules`, `dist` or `.venv`. The picker starts where it was last, can
  be searched, and leaves out hidden folders until you ask for them.
- **App code** - connects a new project to a codebase, which stays where it is (see
  [Connecting a codebase](#connecting-a-codebase)).

**More options** has the look of the project and, for a repository or a folder, a **Starter design**: pick a template and
its design is added to the imported workspace (as its own file), so a cloned
code repository without `.slate` files still starts with something to design
in. The default adds nothing.

The project's folder name comes from the name field, which follows the file, repository or folder until
you type one. It is sanitized to one safe path segment.

## Templates

The built-in templates ship with the editor. To add your own, put `.slate`
files in a `.templates` folder inside the workspace root:

```
<workspace root>/.templates/brand-kit.slate
```

Every `.slate` there (subfolders allowed) appears in the wizard's gallery under
**Your templates**, named after the file, next to the built-ins. The folder is
hidden from the projects list.

## Saving

When the open document belongs to a project, **Save** (`Cmd+S` or `Ctrl+S`)
writes it back to its file and the project keeps that as a version. With
**Save automatically** on in the settings, unsaved changes are saved once per
interval (30 seconds unless changed), also while you keep editing. Without a project it
downloads a `.slate` file as before. The editor still autosaves the open
design to IndexedDB (including embedded pictures), migrating any legacy
`localStorage` copy and falling back to `localStorage` when IndexedDB is
unavailable, so a reload never loses work. Periodic recovery snapshots of the
open design are kept in browser storage and listed in the undo history.

If the file was changed by somebody else in the meantime, for example by an agent, saving
asks first and can show both versions side by side.

## Version history

Every project is a git repository, and every save is a version. `Screens` > `History` lists the
versions of the open file by day, with what changed in words and pictures:

- **Compare** shows a version beside the open design, or on top of it with a slider.
- **Bring back** puts a version onto the canvas. Nothing is overwritten until you save.
- A note describes the next version, and saves it.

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

`History` on a project card covers all of its files: the diff of each version, and `Restore`, which
records the old files as a new version. History is never rewritten.

An imported git repository keeps its own history, and new versions are added on top. Versions
carry the git name and email of the machine, or `Slate` when none is set up.

Without Git on the machine, designs are saved but there are no versions. Slate then offers to install
it, with winget on Windows, Homebrew on a Mac, or the package manager of a Linux desktop.

## Pushing to a git provider

`Push to a git provider` in the project's settings takes the address of a repository on GitHub,
GitLab, Bitbucket or any other git server, and the branch. Then push from the file menu, or after
every save.

- Git signs in as it does in a terminal, with the machine's credential manager or SSH key.
  Slate stores no password.
- The address is tried before it is kept, so a wrong one or a missing sign-in shows right away.
- For Bitbucket Cloud, git needs an API token instead of your password. Addresses of a Bitbucket server
  (`ssh://git@host:7999/…` or `https://host/scm/…`) work as well, and versions link to its pages.
- Versions others pushed are merged first. When both changed the same place, nothing is changed
  or pushed, and the message says so.
- The whole project is pushed with its history. Check for real customer data before pushing to
  a public repository.

## Connecting a codebase

`Connect codebase` on a project card links the project to a local folder with the code its UI
belongs to. `Screens in code` then lists what Slate can draw from it:

- **Tabris, RAP and SWT pages and dialogs** in Java. Slate runs the code that builds the page and
  lays it out like the app does. Data from services stays unknown, so lists show a sample row.
- **JSONForms forms**: ui schemas with their data schema, translations and pictures.
- **React components** exported from `.tsx` and `.jsx` files, sketched from their JSX: common MUI and
  daisyUI components, props such as labels, placeholders and `helperText`, text, simple constants,
  conditionals and `t(...)`/`formatMessage` labels.

Texts come in the chosen language from Java/Tabris `.properties` bundles and React `messages.json` files.

Pick screens and `Add to canvas`. The codebase is only read, never changed. The panel `Theme and screens`
sets the language of the texts. A drawn screen remembers its code: `Compare with the code`
in the file menu shows what differs by now.

The link is stored in `.slate-workspace.json`, which is kept out of the project's git. A folder
that has moved away is marked `missing`; the designs stay usable.

A project can also keep the address of its running app, for the [`Live` tab](live.md).

## The API

`serve.ts` exposes the workspace over HTTP (see `server/project-server.ts`):

| Route                                                          | What it does                                                                                                                                                                                                    |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/projects`                                            | Workspace root, templates (with descriptions) and every project with its files and codebase.                                                                                                                    |
| `POST /api/projects`                                           | Create a project: `{ name, template }`.                                                                                                                                                                         |
| `POST /api/projects/import`                                    | `{ kind: "git", url }`, `{ kind: "folder", path }` or `{ kind: "codebase", path, liveUrl? }`, each with `name?` and all but the last with `template?`; or `{ kind: "files", name, designs: [{ path, text }] }`. |
| `PUT /api/projects/<name>/name`, `DELETE /api/projects/<name>` | Rename a project: `{ name }`, or move it to `.trash`.                                                                                                                                                           |
| `POST /api/projects/<name>/files`                              | Add a blank design `{ name }`, or `{ designs: [{ path, text }] }`; never replaces a file.                                                                                                                       |
| `PUT /api/projects/<name>/file/name?path=`                     | Rename a design: `{ path }`.                                                                                                                                                                                    |
| `POST /api/projects/<name>/file/copy?path=`                    | Duplicate a design.                                                                                                                                                                                             |
| `DELETE /api/projects/<name>/file?path=`                       | Delete a design; it stays in the history.                                                                                                                                                                       |
| `GET /api/projects/<name>/file?path=`                          | Read one file.                                                                                                                                                                                                  |
| `PUT /api/projects/<name>/file?path=`                          | Write one file; returns the new version, or 409 when it was changed in the meantime.                                                                                                                            |
| `PUT /api/projects/<name>/framework`                           | Save the project's framework: `{ framework }`.                                                                                                                                                                  |
| `POST /api/projects/<name>/codebase`                           | Connect a codebase: `{ path }`.                                                                                                                                                                                 |
| `DELETE /api/projects/<name>/codebase`                         | Disconnect it.                                                                                                                                                                                                  |
| `GET`, `POST /api/projects/<name>/screens`                     | List the screens in the code, and draw some of them.                                                                                                                                                            |
| `PUT /api/projects/<name>/live`, `look`, `tracking`            | The address of the running app, the component look, the sources of requirements.                                                                                                                                |
| `GET /api/projects/<name>/history`                             | Recent commits of the workspace.                                                                                                                                                                                |
| `GET /api/projects/<name>/history/<hash>/file?path=`           | A file as it was in that version.                                                                                                                                                                               |
| `GET /api/projects/<name>/history/<hash>`                      | One commit with its files and patch.                                                                                                                                                                            |
| `POST /api/projects/<name>/history/<hash>/restore`             | Bring that version back as a new commit.                                                                                                                                                                        |
| `GET`, `PUT`, `DELETE /api/projects/<name>/remote`             | Where the project is pushed to.                                                                                                                                                                                 |
| `POST /api/projects/<name>/remote/push`, `pull`                | Exchange versions with it.                                                                                                                                                                                      |
| `GET /api/fs/browse?path=`                                     | List folders for the folder picker.                                                                                                                                                                             |
| `GET /api/network`                                             | The local URL and LAN `Network:` URLs, when started with `--host`.                                                                                                                                              |

Every path resolves inside the project folder, so a request cannot read or
write outside it; `.git` and the workspace settings are not design files; and
writes from another origin are refused.

## Limits

- Projects need `serve.ts` - a static deployment serves the editor but has no
  workspace.
- Versioning needs `git` on the machine; without it saves still work but no
  history is kept.
- Slate does not run git hooks.
- Files are handled as text (designs, JSON, Markdown).
- React screens are sketched from JSX source, not executed: hooks, state,
  data fetching and custom component internals are not evaluated, and custom
  components are sketched from their children.
