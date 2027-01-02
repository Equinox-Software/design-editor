# Code for the web

A design can be written as code: its colors and text styles as a theme, and its screens as React components with
[MUI](https://mui.com) or as HTML with [daisyUI](https://daisyui.com). The code is a start for an app, not a copy of
the picture: a button of the design becomes the button of the library, with the theme of the design.

```sh
bun run slate export shop.slate --as mui-theme --out src/theme.ts
bun run slate export shop.slate --as react --screen Login --out src/Login.tsx
```

Agents get the same from the `code_export` tool of the [MCP server](agents.md#the-mcp-server), which can also write a
single layer. The same design always gives the same code.

| Format          | What it is                                                       |
| --------------- | ---------------------------------------------------------------- |
| `css`           | CSS custom properties                                            |
| `json`          | Colors, text styles and corners as JSON                          |
| `mui-theme`     | `createTheme()` for MUI                                          |
| `daisyui-theme` | A theme for daisyUI 5, and the other colors for Tailwind CSS 4   |
| `react`         | One typed component for each screen, which needs the `mui-theme` |
| `daisyui`       | HTML with classes, which needs the `daisyui-theme`               |

## The theme

- **Colors** come from the tokens. Their names tell what they are for: `primary` or `accent`, `bg`, `surface`, `ink`,
  `muted`, `line`, `danger`, `on-primary` and the like. All others keep their names, as `tokens.sun` in MUI and
  `bg-sun` in Tailwind CSS.
- **Text styles** come from the texts. The larger and bolder ones become headings, the most common size the body text.
- **Corners** come from the boxes and fields of the design.
- daisyUI needs more colors than most designs have. What is missing is derived, or taken from daisyUI's own theme and
  marked with a comment.

## Screens

- **Stacks** become flex boxes with their gap, padding and alignment. _Fill_ grows, _hug_ takes the size of its
  content, _fixed_ keeps its width. A wrapping row of equal boxes becomes a grid.
- **Free layouts** are read as rows and columns from where the layers are. Layers that overlap keep their exact places.
- **Components** become those of the library: buttons, fields, checkboxes, cards, tabs, tables, dialogs, alerts and
  more. Slate knows them by the names of the layers, like the [looks](design-editor.md) do. A text above a field
  becomes its label.
- **Links** lead to `#screen` or `#screen/state`, to be replaced with the routes of the app. A React component gets a
  prop such as `onSaveChanges` for every button without a link.
- **Icons** are imported from `@mui/icons-material` or drawn with `@iconify/react`; HTML uses `iconify-icon`.
- **Images** are expected in `/images/`.

## Limits

- Heights follow the content, so a screen can be a little taller or shorter than in the design.
- Free layouts are a guess. Use stacks where the code has to grow and shrink in a certain way.
- A layer in a stack that is as wide as the stack is taken for _fill_, even when its width is fixed.
- A component that holds more than the one of the library can show is written layer by layer. So are trees, carousels,
  tooltips and windows.
- Of a link with conditions, only the first target is written.
- States of a screen are separate components.
- MUI and daisyUI draw controls in their own sizes and shades.
