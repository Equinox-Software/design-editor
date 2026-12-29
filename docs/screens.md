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
- **Add screen** - type a name (or leave it empty for `Screen N`) to add an empty
  375 × 640 screen to the right of the design. `Add state` on a card copies that
  screen's first frame as a new state.
- **Screen cards** - one card per screen with its states as chips (each chip
  jumps to that state's frame), its outgoing (`→`) and incoming (`←`)
  connections, and the layer that triggers each.
- **Issues** - dangling links (target screen does not exist), links to a state
  the target does not have, screens unreachable from the start, a missing start
  and several start screens.
- **Exports** - `Copy Mermaid` for docs and PRs, `Copy JSON` for a router
  skeleton, a backend or a diff, and `Export image` for a picture of the screen.

## Preview mode

`▶` in the top bar (or `P`) runs the design as an app. It opens at the selected
layer's screen, or at the start screen, and `Esc` closes it.

- **Links work** - click a linked layer to go to its screen and state. `Back`
  returns, `Restart` goes to the start screen.
- **States** - switch the current screen between its states, or pick another
  screen, without following a link.
- **Viewports** - `Design` (the size the screen was drawn at), `Phone`
  (390 × 844), `Tablet` (820 × 1180), `Desktop` (1440 × 900) or `All` three next
  to each other. The slider sets any width from 280 to 1920. Large viewports are
  scaled down to fit the window, taller screens scroll.

The same switches are in the settings (`⚙`) under `Preview`; using one there opens the preview next to the panel.

The preview never changes the design. Layers that no longer fit are counted in
the preview bar as `cut off`; hover it for their names.

### How a screen adapts

Without any rules, a layer reacts by where it sits in its frame:

- Nearly full-width layers stretch, centered layers stay centered, layers closer
  to the right edge stay at that edge, and everything else keeps its place.
- Boxes side by side share the width. When they get too narrow they wrap, and so
  do the children of a row stack.
- Text that needs more lines grows and pushes down what is below it, and the
  screen gets taller with its content.
- Bars at the bottom edge stay there, and full-height parts grow with the screen.

Where that is not what you want, set it in the inspector's `Responsive` section
or in the file. These rules win over the guesses:

```
frame "Sidebar" 0 0 200 640 {
  resize left stretch
  hide-on phone
}
```

| Property         | Values                                                                                                     |
| ---------------- | ---------------------------------------------------------------------------------------------------------- |
| `resize <x> <y>` | x: `auto`, `left`, `center`, `right`, `stretch`; y: `auto`, `top`, `center`, `bottom`, `stretch`           |
| `hide-on`        | any of `phone` (below 600), `tablet` (below 1024), `desktop`; a hidden sidebar or bar gives its space back |
| `wrap`           | on its own line after `stack row ...`: children that do not fit move to the next line, on the canvas too   |

The result is still a layout model, not a browser: check the built app as well.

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

`samples/shop-flow.slate` is a complete example (six screens,
nine frames, states and links).
