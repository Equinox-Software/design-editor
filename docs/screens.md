# Screens, states and links

A Slate design can also describe an app's structure: its screens, the states
of each screen, and how a user gets from one to another. It is part of the
same `.slate` document - no separate prototype file - so the design, the flow
and the exported code stay in sync.

## The model

- **A screen is a root frame.** Its screen id defaults to the frame name.
- **A state is another root frame with the same screen id.** Frames that share
  an id are states of one screen, so a screen can be drawn in several frames
  side by side: `Login`, `Login · error`, `Login · loading`.
- **A link is navigation on any layer.** A button, a card or a whole screen can
  link to a screen, optionally to one named state of it.

Root frames may carry `screen "id"`, `state "name"` and `start`; any layer may
carry `link "Screen"` or `link "Screen" state "loading"`:

```
frame "Login" 40 80 320 480 {
  screen "Login"
  start

  frame "Sign in button" 24 264 272 44 {
    link "Home"
  }
  text "Show error" 24 330 272 20 {
    link "Login" state "error"
  }
}

frame "Login error" 400 80 320 480 {
  screen "Login"
  state "error"
}
```

The start screen is the first frame marked `start`. Two frames of the same
screen can both be marked, but only the first counts - the report warns about
it.

## The Screens tab

The `Screens` tab is the overview:

- **Flow graph** - one box per screen (start marked with `▶`), a labelled arrow
  per link (`layer name → target state`). Click a box to jump to the screen's
  first frame, an arrow to jump to the layer that triggers it.
- **Screen cards** - one card per screen with its states as chips (each chip
  jumps to that state's frame), its outgoing (`→`) and incoming (`←`)
  connections, and the layer that triggers each.
- **Issues** - dangling links (target screen does not exist), links to a state
  the target does not have, screens unreachable from the start, a missing start
  and several start screens.
- **Exports** - `Copy Mermaid` for docs and PRs, `Copy JSON` for a router
  skeleton, a backend or a diff, and `Export image` for a picture of the screen.

## Mock images

A screen can be exported as an image straight from the Screens tab - the frames
drawn as on the canvas, without editor chrome:

- **Export image** on a screen card draws every state of the screen side by
  side in one image, each state under its own title.
- **PNG** next to a state chip exports just that state; when several frames
  carry the same state they are drawn side by side as well, numbered.

The image is a 2x PNG with a light background, so it can go into a PR, a ticket
or a slide. The same rendering is available to agents through the
`slate-layout` MCP server as `mock_export`, which returns SVG text.

## Editing

- **Inspector** - select a root frame for its `Screen` section: screen id,
  state, `Start screen`, and `Add state` (duplicates the frame as a new state
  of the same screen, placed to the right). Any layer gets a `Link` section
  with its target screen and state, `Go` and `Clear`.
- **Link tool** - with something selected, press `L` (or `Pick target`) and
  click a screen frame on the canvas to link the selection to it.
- **Following links** - double-click a linked layer, or press `Enter` on it,
  to jump to its target screen.
- **Agent** - `new screen Checkout`, `add state loading`, `link to Home state
  loading`, `state empty`, `start screen`.
- **MCP** - the `slate-layout` server exposes `flow_overview`, `flow_link`,
  `flow_screen`, `flow_export` and `mock_export`, so a coding LLM can read the
  flow, wire navigation and export screen images without guessing.

## Exports

`flowToMermaid` produces a `flowchart LR` with one node per screen (states in
the label) and one labelled edge per link. `flowToJson` produces:

```json
{
  "start": "Login",
  "screens": [{ "id": "Login", "start": true, "states": [{ "name": "default", "frames": ["n1"] }] }],
  "links": [{ "from": "Login", "to": "Home", "layer": "Sign in button", "path": ["Login", "Sign in button"] }]
}
```

`design-editor/samples/shop-flow.slate` is a complete example (six screens,
eight frames, states and links).
