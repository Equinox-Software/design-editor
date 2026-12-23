# Projects

A project is a folder of `.slate` designs - plus whatever else came with it
(assets, docs, a `.git` when it was cloned). The editor works on one design at
a time; a project is where those designs live together.

Projects sit in a workspace on the machine running `serve.ts`:

```
~/.local/share/slate/projects      # default
$SLATE_PROJECTS                   # override
```

## The Projects tab

The `Projects` tab lists every project in the workspace with its `.slate`
files. Click a file to open it in the editor; the project chip next to the file
name in the top bar shows which project file the document belongs to.

## The wizard

**New project** creates a folder from a starter template - a blank design, the
Moonbox player, the MUI search form, the shop flow, the icon sheet or the
Reisetipps guide - and opens its first design.

**Import project** brings an existing project in:

- **From git** - paste an HTTPS, SSH or `git@` repository URL (or a local
  repository path). The repository is shallow-cloned into the workspace and
  its first `.slate` design opens. Private repos use the machine's git
  credentials (`~/.gitconfig`, credential helper, SSH keys).
- **Local folder** - browse the filesystem (the `↑ Up` button and the editable
  path field move around), pick a folder and it is copied into the workspace -
  skipping junk like `.git`, `node_modules`, `dist` or `.venv`.

The project's folder name comes from the name field; it defaults to the
repository or folder name and is sanitized to one safe path segment.

## Saving

When the open document belongs to a project, **Save** (`Cmd+S`) writes it back
to its file. Without a project it downloads a `.slate` file as before. The
editor still autosaves to localStorage, so a reload never loses work.

## The API

`serve.ts` exposes the workspace over HTTP (see `project-server.ts`):

| Route | What it does |
| --- | --- |
| `GET /api/projects` | Workspace root, templates and every project with its files. |
| `POST /api/projects` | Create a project: `{ name, template }`. |
| `POST /api/projects/import` | `{ kind: "git", url, name? }` or `{ kind: "folder", path, name? }`. |
| `GET /api/projects/<name>/file?path=` | Read one file. |
| `PUT /api/projects/<name>/file?path=` | Write one file. |
| `GET /api/fs/browse?path=` | List folders for the folder picker. |

Every path resolves inside the project folder, so a request cannot read or
write outside it, and writes from another origin are refused.

## Limits

- Projects need `serve.ts` - a static deployment serves the editor but has no
  workspace.
- Git imports are shallow clones; the editor does not commit or push.
- Files are handled as text (designs, JSON, Markdown).
