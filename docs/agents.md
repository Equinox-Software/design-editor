# Agents

`Cmd+J` opens the agent panel. The select at its top decides who gets the instruction.

## The built-in agent

It understands short commands and runs in the browser: "add a card", "3 variants",
"radius to 16", "stack selection column gap 12", "new screen Checkout", "link @1 to @2".
Results stay marked as _To review_ until you resolve them.

**Starter prompts** above the input run common requests in one click:

- **Make this screen responsive** adds explicit resize rules to the selected or
  first screen's layers.
- **Fix contrast issues** repairs low-contrast text and icons to WCAG AA colors.
- **Rename layers meaningfully** gives generic names readable labels from their text
  and role.
- **Create a matching empty state** adds a centered empty-state card using the
  design's tokens.

Every suggested change is previewed before it touches the design. Each change row
has **Accept** and **Reject** controls (and a checkbox), so only the changes you keep
are applied; **Discard** drops the whole preview.

## Task history

The panel keeps a short **Task history** for the session. Each entry names the
request, lists what changed, has **Show layers** to select and jump to the
resulting layers, and **Undo** to revert those changes on top of later edits.
Saved tasks are listed there too and can be undone the same way.

## Tags and tasks

Press `A` and click layers to tag them. They get the numbers `@1`, `@2`, … on the canvas, and
the instruction can name them.

What the built-in agent cannot do can be saved as a **task** on the tagged layers. It is part
of the file, so a coding agent finds it there:

```
frame "Pay button" 24 600 272 44 {
  task "Show a spinner while the payment runs"
}
```

## T3 Code

With T3 Code installed on the same machine, the panel can hand an instruction or the open
tasks to a new or an open thread, in the connected codebase or beside the designs. This needs a
design that belongs to a project; it is saved first. The changes show on the canvas while
the agent works, and its answer appears in the panel with a link to the thread. The bell turns
on a notification for when it is done.

`T3_BIN` names the command line tool if it is not found.

## The MCP server

`mcp/slate-layout.ts` lets any coding agent read and change designs. For Claude Code, `Settings` >
`Connections` adds it with one click, tests that it answers, and says when Claude still starts another copy
of Slate. It can add Atlassian's own server too, so that Claude reads the tickets behind a design; Claude asks you to
sign in there with `/mcp`. The setup for T3 Code and other agents is there to copy. By hand it is:

```sh
claude mcp add --scope user slate-layout -- bun /path/to/design-editor/mcp/slate-layout.ts
```

A running editor also answers MCP over HTTP at `http://localhost:4780/mcp`.

| Tool                                       | What it does                                                           |
| ------------------------------------------ | ---------------------------------------------------------------------- |
| `editor_context`                           | the open design, and the layers that are selected or tagged            |
| `design_list`                              | every project with its files, codebase and open tasks                  |
| `agent_tasks`, `agent_task_done`           | read the tasks on layers, and finish one                               |
| `requirements_list`                        | what the design has to do, from it and from Jira, and what is open     |
| `requirement_link`, `requirement_add`      | say which layer covers a requirement or issue, write new requirements  |
| `layout_compute`                           | the layers as a tree with ids and places, of all or of one screen      |
| `layout_node`                              | one node by id: rectangles, style, text, children                      |
| `layout_check`                             | overflow beyond a frame, unknown tokens, empty sizes, overlaps         |
| `layout_place`, `layout_stack`             | move or resize a node, make a frame a stack                            |
| `layout_fit`                               | the zoom and pan a viewport of a given size would get                  |
| `flow_overview`, `flow_export`             | read the screens and links, also as Mermaid, JSON or BPMN 2.0          |
| `flow_link`, `flow_screen`                 | link a layer (`when` and `add` for conditions), name a screen or state |
| `mock_export`, `render_png`                | a screen and its states as SVG or PNG                                  |
| `node_add`, `node_update`, `node_delete`   | add, change and remove layers                                          |
| `token_set`, `component_create`            | set a color token, make a reusable component                           |
| `design_review`                            | whether a change is good: see below                                    |
| `checks_run`                               | the design checks by `screen`, `under` a layer or `kind`, text or JSON |
| `code_export`                              | themes and screens as CSS, React with MUI or HTML with daisyUI         |
| `i18n_export`                              | the texts in one language as `messages.json` or `.properties`          |
| `form_import`, `form_export`, `form_check` | convert and check JSONForms ui schemas                                 |

Node ids are index paths (`0`, `0.1`, `0.1.2`). Tools take the design inline (`design`) or from
a file (`path`). With `path` and `save: true` a change is written to the file, gets a
version like a save in the editor, and shows in an open editor at once.

A change answers with the lines it changed and the problems it brought or solved; only an inline
design comes back as a whole. No answer is longer than 20,000 characters. Of a large design
`layout_compute` lists the upper layers and `checks_run` counts the findings by screen: both take
`screen`, `under` (a node id) and `kind` to ask for a part. Exports that would be longer, such as
`mock_export`, say how to get them as a file instead.

`design_review` answers "is it good?" with one call. It compares the file with the newest version that differs from it, or
with the commit or branch in `since`, and tells which layers changed, which problems are new and which are solved, which
requirements belong to the touched screens but are still open, and which ones no layer covers any more. A small picture shows
up to three touched screens with the changed layers framed.

Agents can only be reached from the machine the editor runs on. A design handed to an
agent is sent to its provider, so remove real customer data first.
