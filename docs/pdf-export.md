# Export as PDF

`Export as PDF document…` in the file menu turns the design into a document to read, print
or attach to a ticket. The dialog shows the finished PDF and updates it with every
option.

## What is in it

- **Map of the screens** with their states and the ways between them. A click
  on a screen opens its page.
- **User stories** with their steps, pictures and expected results.
- **Requirements**, when the design has some or its project tracks some: what is designed, on which
  page, and what is still missing.
- **One section per screen**: where it sits on the map, a picture of every state, what
  differs from the default state, which condition leads where, and its comments.
- **Tasks and colors** of the design.

Start from the Review, Handoff, Presentation or Everything preset, then leave out comments,
stories, navigation, tasks or colors as needed. With frames selected on the canvas, the
document can cover those only.

Every page is marked with the project, the section, the version it was made from, the
export date and the page number. The version is the git hash of the last save.

## LaTeX

The PDF is typeset by LaTeX on your machine. When there is none, the export asks whether to
install Tectonic. Slate downloads it from its GitHub releases, checks that it is the expected
file, and puts it into its own folder, `~/.local/share/slate/tools`. It needs no administrator
rights.

To use another LaTeX, install it yourself and start the editor again:

|                                                    | How                                                            |
| -------------------------------------------------- | -------------------------------------------------------------- |
| [Tectonic](https://tectonic-typesetting.github.io) | One program, the smallest choice. Loads the packages it needs. |
| MiKTeX                                             | `winget install MiKTeX.MiKTeX` on Windows.                     |
| TeX Live                                           | From your Linux distribution, or MacTeX on macOS.              |

The editor looks for `tectonic`, `xelatex` and `lualatex`, in this order. `SLATE_LATEX`
names another program or its full path. The first export can take a few minutes while LaTeX loads
its packages.

The export needs the editor's own server and only answers requests from the machine it
runs on.

## Fonts

The document uses the font chosen in the settings under `General` > `Font`: Inter, or your own
`.ttf` or `.otf` files. Characters that no installed font has are left out, and the dialog
lists them.

## Limits

- Mermaid diagrams in comments appear as their source.
- A way from a screen to itself, such as an error state, is not on the map. It is in the
  screen's own state diagram.
