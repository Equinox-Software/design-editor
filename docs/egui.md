# Designing egui apps

[egui](https://github.com/emilk/egui) is the immediate-mode GUI library for
Rust, usually run through `eframe`. Apps like
[local-llm](https://github.com/PXNX/local-llm) build their whole window from
`egui::TopBottomPanel`, `SidePanel`, `ScrollArea`, `ui.horizontal`,
`ui.heading`, `ui.button` and friends.

The design editor's `Code` > `Rust` tab bridges the canvas and that code: it exports
the design as an egui module and imports egui code back onto the canvas, so a
UI can be sketched, inspected and edited visually before it goes into a Rust
app.

The tab shows for designs with the egui look. Choose it in the settings, or start a project
from the Rust egui template.

## Workflow

1. Open the **Rust** tab - the code of the current design is generated
   automatically.
2. **Generate from canvas** refreshes it after edits.
3. **Apply to canvas** parses the code in the box into a design (replacing the
   current one), so existing egui code can be sketched as layers.
4. **Copy** puts the code on the clipboard and **Download .rs** saves it as
   `<design>_ui.rs`.

## What is exported

- Color **tokens** become `egui::Color32` constants (`@token` references are
  resolved first).
- Every root frame becomes one `pub fn <screen>(ui: &mut egui::Ui)`, plus a
  `pub fn show(ctx: &egui::Context)` that calls the start screen (or the
  first).
- Frames with a row stack become `ui.horizontal(|ui| { … })`, column stacks
  `ui.vertical`, frames named like `Scroll` a
  `egui::ScrollArea::vertical()`, and other frames `ui.group`.
- Text becomes `ui.heading` (font size ≥ 20), a small or strong
  `ui.label(egui::RichText…)`, or a plain `ui.label`. Linked text becomes
  `ui.link` with a `TODO` naming the target screen.
- Rectangles with a text child become `ui.button`, empty ones
  `ui.separator`, ellipses `ui.spinner`, icons a labelled placeholder.
- Stack gaps become `ui.add_space`.

egui lays widgets out in a flow, so canvas coordinates (x/y/width) are not
exported - layer order, nesting and stacks carry the layout. egui has no
icons of its own either: an icon layer exports as a comment plus a text label
you replace with your icon font.

## What is imported

The importer understands the builder calls that carry structure:

| egui code                                                                                        | design                                                                   |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| `TopBottomPanel::top/bottom`, `SidePanel::left/right`, `CentralPanel`                            | a root frame (`Top bar`, `Bottom bar`, `Sidebar`, `Right panel`, `Main`) |
| `egui::Window::new("…")`                                                                         | a root frame with that title                                             |
| `pub fn page(&mut self, ui: &mut egui::Ui)`                                                      | a root frame named after the function                                    |
| `ui.horizontal`, `ui.vertical`, `ui.group`, `ScrollArea`, `Grid`, `CollapsingHeader`, `ComboBox` | nested frames with the matching stack                                    |
| `ui.heading`, `ui.label`, `ui.small`, `RichText`                                                 | text layers (font size and weight follow)                                |
| `ui.button`, `ui.small_button`                                                                   | a button rectangle with its label                                        |
| `ui.checkbox`, `ui.selectable_value`, `Slider`, `TextEdit`                                       | labelled text layers                                                     |
| `ui.separator`, `ui.spinner`                                                                     | a rule / an ellipse                                                      |

Everything else - `impl` blocks, `if`, `match`, helper functions, comments -
is ignored, and frames are sized around their content afterwards, so a real
app file imports as a usable sketch instead of failing on the parts the editor
does not model. Braces are tracked exactly, so malformed snippets still
import what they can.

## Limits

- Import is a sketch: it reads structure and labels, not styling (colors,
  fonts, icons, spacing overrides).
- Export targets egui 0.3x through `eframe::egui`; widget names are stable
  across those versions.
- Only `ui`-style code is imported - a design that lives entirely in custom
  painting (`ui.painter()`) comes back empty.
