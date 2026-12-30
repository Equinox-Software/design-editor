# Designing JSONForms layouts

[JSONForms](https://jsonforms.io) renders forms from two JSON documents:

- a **data schema** (JSON Schema) describing the data, and
- a **ui schema** describing the layout: `VerticalLayout`, `HorizontalLayout`,
  `Group`, `Categorization`/`Category`, `Label`, and `Control` elements that
  point at a property with a `scope` like `#/properties/city`.

The design editor's `Code` > `JSONForms` tab turns a ui schema into a design on the
canvas and back, so a form can be laid out, inspected and edited visually
before it goes into a React app.

## Workflow

1. Open the **JSONForms** tab.
2. Paste a data schema and a ui schema (or use **Open** on a `.ui.json` file
   or a `{ "uiSchema": ..., "dataSchema": ... }` bundle).
3. **Import into canvas** - the layout becomes a tree of layers, one per ui
   schema element.
4. Edit it:
   - select a layer and use the inspector's **JSONForms** section to change
     the element type, the `scope`, the label, `options` or a `rule`;
   - a layout's inspector has a palette (`+ Field`, `+ Row`, `+ Column`,
     `+ Group`, `+ Label`) that adds child elements and resizes the layout;
   - the canvas draws each control as the MUI control it will become, with a
     badge naming the renderer.
5. **Export from canvas** (or **Download .ui.json**) writes the ui schema back;
   **Download layout + data** saves one bundle file with the ui schema _and_
   the data schema, which **Open** reads back in a single step.

Forms of a connected codebase can be drawn without copying them here, see
[Connecting a codebase](projects.md#connecting-a-codebase).

The data schema is kept in the `.slate` file, so reopening a design restores
the previews and scope suggestions.

## Translations (i18n)

Labels can use message keys as `${key}` placeholders. The **Messages
(i18n)** field in the JSONForms tab holds the texts as a JSON object
(`{"plant.name": "Plant name"}`); nested objects and react-intl descriptors
(`{"plant.name": {"defaultMessage": "Plant name"}}`) are flattened to dot keys
as well. Importing translates the labels on the canvas, editing a label or
text refreshes it, and the texts are saved with the design (`jf-messages` in
`.slate`).

Two downloads turn the texts into app files:

- **messages.json** - a flat React `messages.json` file;
- **messages.properties** - a Java/Tabris resource bundle the way NLS and
  `ResourceBundle` read it (with `\uXXXX` escapes for non-ASCII text).

A bundle downloaded with **Download bundle** also carries the messages, so
**Open** reads a form back with its translations. When screens are drawn from
a connected codebase, Slate reads both React `messages.json` files and Java
`.properties` bundles in `messages`, `i18n` and `locales` folders and picks the
language chosen in the project's **Screens in code** bar. Other languages are
translated under [Texts](translations.md).

## Server-driven modules

A service can publish a whole app module as one JSONForms document, with its pages and
navigation as well as its forms:

```json
{ "formatVersion": 1, "schema": { ... }, "uischema": { "type": "Categorization", "options": { "variant": "navigation" }, "elements": [ ... ] } }
```

**Open** such a file, or paste it into the **UI schema** field and import it. Every page
(a `Category` with an `id`, `route` and `icon`) becomes a screen with the navigation on the
left. `samples/items-module.json` is an example.

| Element                                          | On the canvas                                                      |
| ------------------------------------------------ | ------------------------------------------------------------------ |
| `VerticalLayout` with `variant: "search"`        | Form with a search button that leads to its `resultRoute`          |
| `Control` of an array with `columns`             | Table with sample rows, its `actions`, switches and row `detail`   |
| `Button` with a `route`                          | Button linked to the page of that route                            |
| `Modal`                                          | Button with the content of the dialog below it, ready to be edited |
| `Icon`, `Image`, `Label` with `{resource.field}` | MUI icon, picture placeholder, headline                            |

- **Routes are links.** The preview follows them, and the Screens tab draws them. The
  navigation connects every page with every other, so the map shows its links only to pages
  that nothing else leads to.
- **Edit it like any design.** The **JSONForms** section adds fields, buttons and dialogs. Renaming
  a screen renames its page, and linking a button to another page changes its route. A new
  screen becomes a page when you bind it as `Category`. Links of row actions and
  searches follow the routes in their options, so change those there.
- **Export** with **Download bundle** or `slate convert module.slate`. The file has the same
  format as the one the service publishes: other keys of the file, the order of its keys and the order of its
  messages stay as they were. Screens that are not bound as a page, and further states of a page, are left out.
- **Checks** also find routes without a page, duplicate ids and routes, columns and
  placeholders without a field, and resources that have no link they are loaded from.

## What the MUI renderers will show

The preview follows the testers of JSONForms' MUI renderer set: the data
schema at a control's scope decides the component, and `options` can override
it.

| Scope schema / options                     | MUI component                |
| ------------------------------------------ | ---------------------------- |
| `string`                                   | `MuiTextField`               |
| `string` + `enum`                          | `MuiSelect`                  |
| `enum` + `options.autocomplete`            | `MuiAutocomplete`            |
| `array` of `enum` + `options.autocomplete` | `MuiAutocomplete` (multiple) |
| `boolean`                                  | `MuiCheckbox`                |
| `boolean` + `options.toggle`               | `MuiSwitch`                  |
| `number` / `integer`                       | `MuiTextField` (number)      |
| number + `options.slider`                  | `MuiSlider`                  |
| `string` + `format: date`                  | `MuiDatePicker`              |
| `string` + `options.multi`                 | `MuiTextField` (multiline)   |
| enum + `options.format: "radio"`           | `MuiRadioGroup`              |
| `options.format: "radio"`                  | `MuiRadioGroup`              |

Custom renderers are fine too: unknown element types, options and keys are
kept verbatim in the ui schema round-trip; only the preview falls back.

## A MUI search form

`samples/search-form.*` is a Bodensee place search:

- `search-form.data.json` - query, city, category, tags, date, open-now,
  rating and sort.
- `search-form.ui.json` - a `VerticalLayout` with two filter rows in a
  "Find a place" group, and a "More filters" group shown by a rule when
  "Open now" is true.
- `search-form.slate` - the same form as an editable design (open it in the
  editor or read it as the format example below).

A search form's submit button is app chrome, not a JSONForms element: in the
design it is just an unbound rectangle and text, and it is skipped on export.
The same goes for any decoration - unbound layers never reach the ui schema.

## The .slate representation

A layer that stands for a ui schema element carries it as one `jf` line, and
the document can hold the data schema in a `jf-data` block:

```
name "Search form"

jf-data {
  {
    "type": "object",
    "properties": { "city": { "type": "string", "enum": ["Lindau"] } }
  }
}

frame "Find a place" 64 64 480 200 {
  jf {"label":"Find a place","type":"Group"}
  stack column gap 12 pad 16

  frame "HorizontalLayout" 0 0 400 80 {
    jf {"type":"HorizontalLayout"}
    stack row gap 12 pad 8

    frame "City" 0 0 240 64 {
      jf {"scope":"#/properties/city","type":"Control"}
    }
  }
}
```

`elements` are not written out: the layer's children are the elements, in
order. On export a layout becomes `{ ...meta, elements: [...] }`, a control
keeps its meta, and several bound roots are wrapped in a `VerticalLayout`.
The metadata keeps the order of its keys, so an unchanged form is exported as it was
imported. An empty `elements` marks the place of the children when other keys follow it.

## Checks

The JSONForms tab lists problems as you edit:

- **errors** - a control without a scope, a scope that does not exist in the
  data schema, a `Categorization` child that is not a `Category`;
- **warnings** - a scope bound twice, a required property without a control,
  an empty layout, an unlabelled group, a rule whose condition scope does not
  resolve.

## Limits

- JSONForms layouts have no width or height. The canvas sizes are previews;
  only structure, `options`, `label`, `rule` and scope are exported.
- The data schema stays in the `.slate` and is not part of the downloaded
  ui schema - JSONForms receives it separately.
- Multi-line `options` JSON is supported through the inspector, but the
  `.slate` file keeps each `jf` object on one line.
