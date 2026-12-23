# Icons

An icon is a layer of its own: it has a position, size, color, opacity and a
reference into one of two catalogs - **MUI icons** (`@mui/icons-material`,
every icon in all five themes) or **Iconify** (every icon of every set it
hosts). The `Icons` tab browses both, and the inspector edits one icon layer.

## The Icons tab

The toggle at the top switches catalogs:

- **MUI icons** - the complete `@mui/icons-material` set (2202 icons), in
  Material Design's five themes: Filled, Outlined, Rounded, Sharp, Two-tone.
  Search by name, filter by theme, click an icon to place it.
- **Iconify** - all Iconify collections. With no search you get a card per
  collection (name, icon count, samples); click one to list its icons. The
  search field searches every collection at once, and the collection picker
  narrows the list.

Clicking an icon places it at the center of the canvas, or retargets the
selected icon layer. The last pick is what the icon tool (`I`) places on the
next click.

## The inspector

An icon layer gets an `Icon` section: a preview, the library toggle, the MUI
theme (or the Iconify collection and icon name), the icon color and a
`Browse all icons` button that opens the tab at the current reference. The
usual position/size/fill/opacity fields apply as for any layer.

## The .slate format

An icon layer is `icon "name" x y w h { ... }` with an `icon` property:

```
icon "Home" 24 24 32 32 {
  icon mui Home filled
  color @ink
}

icon "Cart" 64 24 32 32 {
  icon iconify mdi cart-outline
  color @accent
}
```

`icon mui <Name> [filled|outlined|rounded|sharp|twoTone]` and
`icon iconify <set> <name>`. The layer name is independent of the reference,
so it survives renames in the catalogs.

## Where the data comes from

- **MUI** is vendored: `design-editor/data/mui-icons.json.gz` holds the SVG
  children of every icon in every theme (568 KB gzipped, from
  `@mui/icons-material` 9.6.0), loaded on first use. Regenerate it from an
  extracted package with:

  ```sh
  curl -sL https://registry.npmjs.org/@mui/icons-material/-/icons-material-<version>.tgz | tar xz -C /tmp
  bun run design-editor/tools/build-mui-icons.ts /tmp/package
  ```

- **Iconify** is fetched from its public API (`https://api.iconify.design`) on
  demand - collections, a set's icon names, search and the SVG bodies - and
  cached in memory. The browser's HTTP cache keeps the responses, so a set
  loads once. Without a network connection the MUI catalog still works; the
  Iconify side shows an error with a retry.
- Icon SVG markup is sanitized before it reaches the canvas: only shape tags
  and attributes survive, never scripts, event handlers or external links.

## Agent and MCP

The agent understands `add icon Home outlined`, `add icon mdi:cart` and, with
a selection, `icon mui Favorite filled` or `icon mdi:home`. The `slate-layout`
MCP's `layout_compute` tree and `layout_node` description show each icon
layer's reference, so a coding LLM can reason about them like any other layer.

## Example

`design-editor/samples/icons.slate` is a small icon sheet with both libraries,
all five MUI themes and three icon sizes.
