# Icons

All icons come from [Iconify](https://iconify.design): every icon of every set
it hosts, and with them the **MUI icons**. MUI's icons are Google's Material
Icons, which Iconify carries as the set `ic`; the editor shows them under the
names `@mui/icons-material` uses, so what you pick is what you import.

An icon is a layer of its own: it has a position, size, color, opacity and a
reference to one icon.

## The Icons tab

The picker at the top chooses the set:

- **MUI icons (Material)** - all 2202 icons of `@mui/icons-material` in their
  five styles: Filled, Outlined, Rounded, Sharp, Two-tone. Search by MUI name
  (`PlayArrow` or `play arrow`).
- **All Iconify sets** - a card per set (name, icon count, samples); click one
  to list its icons. The search field searches every set at once.
- Any single set, from the same picker. When a search finds little there,
  `Search all Iconify sets` widens it.

Clicking an icon places it at the center of the canvas, or retargets the
selected icon layer. The last pick is what the icon tool (`I`) places on the
next click.

## The inspector

An icon layer gets an `Icon` section: a preview, the icon - a MUI name like
`Home` or an Iconify name like `mdi:home` -, the style for MUI icons, the color
and a `Browse all icons` button that opens the tab at the current icon.

## The .slate format

An icon layer is `icon "name" x y w h { ... }` with an `icon` property:

```
icon "Home" 24 24 32 32 {
  icon iconify ic baseline-home
  color @ink
}

icon "Cart" 64 24 32 32 {
  icon iconify mdi cart-outline
  color @accent
}
```

`icon iconify <set> <name>` is what the editor writes. When writing a file by
hand, MUI names work too: `icon mui <Name>
[filled|outlined|rounded|sharp|twoTone]`. They are translated to the Iconify
icon on reading: `icon mui Home` becomes `icon iconify ic baseline-home`.

## MUI names

`src/core/mui-icons.ts` translates between MUI and Iconify names. Most follow a
rule (`PlayArrow` outlined is `ic:outline-play-arrow`), the rest are in tables:
spelled-out numbers (`EightK`), and about 60 icons that `ic` lacks under their
own name. Those use the closest icon of another set, for example `GitHub` is
`mdi:github` and `EditSquare` is `material-symbols:edit-square`.

## Where the data comes from

- The **MUI icons** are bundled: `data/icons-ic.json.gz` is a copy of Iconify's
  `ic` set (1.1 MB, Apache 2.0), loaded on first use, so they work without a
  network connection. Rebuild it with:

  ```sh
  curl -sL https://registry.npmjs.org/@iconify-json/ic/-/ic-<version>.tgz | tar xz -C /tmp
  bun run tools/vendor-icons.ts /tmp/package
  ```

- **Every other set** is fetched from Iconify's public API
  (`https://api.iconify.design`) on demand and cached in memory. Without a
  connection these show an error with a retry.
- Icon SVG markup is sanitized before it reaches the canvas: only shape tags
  and attributes survive, never scripts, event handlers or external links.

## Agent and MCP

The agent understands `add icon Home outlined`, `add icon mdi:cart` and, with
a selection, `icon Favorite` or `icon mdi:home`. The `slate-layout` MCP's
`layout_compute` tree and `layout_node` description show each icon layer's
reference, so a coding LLM can reason about them like any other layer.

## Example

`samples/icons.slate` is a small icon sheet with MUI icons in all five styles,
icons of other sets and three icon sizes.
