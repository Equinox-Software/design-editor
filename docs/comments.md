# Comments

Comments are review notes pinned to the layout. Pick the comment tool (`C`),
click anywhere on the canvas and write your note - it is saved with the design,
not in a separate side channel.

## Writing a comment

The composer supports full Markdown with a live preview while you type:

- headings, paragraphs, **bold**, _italic_, ~~strikethrough~~, `code`
- links, images, autolinks, ordered/unordered and task lists
- tables with column alignment, blockquotes, fenced and indented code
- fenced `mermaid` blocks, rendered as diagrams

Raw HTML is shown as text, never executed - a comment can't inject markup.

## Mermaid diagrams

These diagram types render inline:

- `flowchart` / `graph` (all directions, labelled edges, common node shapes)
- `sequenceDiagram` (participants, notes, loops/alt frames, self messages)
- `pie`

```mermaid
flowchart LR
  A[Draft] --> B{Review}
  B -->|changes| A
  B -->|ok| C[Ship]
```

```mermaid
sequenceDiagram
  participant U as User
  participant S as Server
  U->>S: POST /login
  S-->>U: 200 token
  Note over U,S: cached for a day
```

```mermaid
pie title Diagram types
  "flowchart": 3
  "sequence": 2
  "pie": 1
```

Anything else (class diagrams, gantt, ...) falls back to the diagram source as
a code block, so nothing is lost.

## The comments panel

The `Comments` button in the dock opens the list. Each entry shows its number,
author, canvas position and the rendered note, with `Resolve`/`Reopen` and
`Delete` actions, plus a reply field for threads. Use the All, Open and Resolved
filters at the top of the panel to focus the list. Pins on the canvas carry the
same number: click a pin to jump to its entry. Everything is undoable like any
other design change.

## In the .slate file

Comments serialize at document level, after tokens and JSONForms data and
before the layer tree:

````
name "Checkout"

comment 120 80 {
  Is this button **too low**?

  ```mermaid
  flowchart TD
    Cart --> Checkout --> Done
  ```
}

comment 240 160 author "Nina" resolved {
  Fixed in the last pass.
}

frame "Checkout" 0 0 375 812 {
  ...
}
````

- The opening line is `comment <x> <y>` with optional `author "<name>"` and
  `resolved`.
- The body is raw Markdown until a line that is exactly `}` at column 0.
  Fenced code blocks are skipped while looking for the closer, so diagrams
  containing braces are safe.
- Replies are indented blocks inside the comment, written as
  `  reply "<author>" { ... }` with the reply text indented by four spaces.
- The serializer indents the body by two spaces; the parser strips that
  indentation, so nested Markdown structure survives a round-trip.
