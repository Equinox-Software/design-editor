// Everything about the selected layers that can be changed.

import { deleteSelection, duplicateSelection } from "../../canvas/actions.ts";
import { createComponent } from "../../canvas/component-actions.ts";
import type { Framework } from "../../core/components.ts";
import { icons } from "../../core/icons.ts";
import { componentObstacle } from "../../core/instances.ts";
import { type DesignNode, findNode } from "../../core/model.ts";
import { centeringParent, centerInParent } from "../../core/snap.ts";
import type { Editor } from "../../core/state.ts";
import { brandMarkSrc } from "../../ui/brand.ts";
import { el } from "../../ui/dom.ts";
import { colorField, inRange, numberField, opacityField, section } from "../../ui/fields.ts";
import { glyph, type Glyph, glyphButton } from "../../ui/glyphs.ts";
import { keepingFocus } from "../../ui/keep-focus.ts";
import { SCRUB_END, SCRUB_START } from "../../ui/number-input.ts";
import { showsShortcuts } from "../../ui/shortcut-label.ts";
import { selectionKey, stale } from "../../ui/stale.ts";
import { renderComponentInspector, renderSlotInspector } from "./component.ts";
import { renderIconInspector, renderImageInspector } from "./images.ts";
import { renderJsonFormsInspector } from "./jsonforms.ts";
import { renderLayoutInspector } from "./layout.ts";
import { renderLinkInspector } from "./links.ts";
import { renderResponsiveInspector } from "./responsive.ts";
import { renderScreenInspector } from "./screen.ts";
import { updateSelected } from "./selection.ts";
import { renderSelectionInspector } from "./several.ts";
import { renderSizingInspector } from "./sizing.ts";
import { renderTextInspector } from "./text.ts";
import { trackingField } from "./tracking-field.ts";

/** Shows the position and size of a layer while it is dragged, without rebuilding the inspector. */
export function syncInspectorGeometry(editor: Editor, container: HTMLElement): void {
  if (editor.selection.size !== 1) return;
  const node = editor.layout().get(editor.selectedIds()[0])?.node;
  if (!node) return;
  for (const label of ["X", "Y", "W", "H"] as const) {
    const input = container.querySelector<HTMLInputElement>(`[data-geometry="${label}"] input`);
    const value = String(node[label.toLowerCase() as "x" | "y" | "w" | "h"]);
    if (input && input.value !== value) input.value = value;
  }
}

/**
 * Lets the labels of number fields be dragged, with the whole drag as one
 * step, and Escape take back what was typed. Called once for the panel.
 */
export function attachInspector(editor: Editor, container: HTMLElement): void {
  container.addEventListener("change", ({ target }) => {
    if (target instanceof HTMLInputElement) target.defaultValue = target.value;
  });
  container.addEventListener("keydown", (event) => {
    const { target } = event;
    if (event.key !== "Escape" || !(target instanceof HTMLInputElement) || target.value === target.defaultValue) return;
    event.stopPropagation();
    target.value = target.defaultValue;
    target.select();
  });
  container.addEventListener(SCRUB_START, (event) => {
    if (editor.isPending()) return;
    event.preventDefault();
    editor.beginHistory();
  });
  container.addEventListener(SCRUB_END, () => {
    if (!editor.isPending()) return;
    editor.commitHistory();
    editor.touchDoc();
  });
}

export interface InspectorOptions {
  framework?: Framework;
  /** What to improve about the layer, shown above its settings. */
  issues?: (id: string) => HTMLElement | null;
}

export function renderInspector(editor: Editor, container: HTMLElement, { framework = "mui", issues }: InspectorOptions = {}): void {
  const ids = editor.selectedIds();
  const node = ids.length === 1 ? (editor.layout().get(ids[0])?.node ?? findNode(editor.doc.root, ids[0])) : null;
  const iconRevision = node?.type === "icon" ? icons.revision : 0;
  if (!stale(container, `${editor.docRevision}:${selectionKey(editor)}:${editor.cropId ?? ""}:${iconRevision}:${editor.trackedRevision}:${framework}`, editor))
    return;
  const { scrollTop } = container;
  const isSame = container.dataset.shows === selectionKey(editor);
  container.dataset.shows = selectionKey(editor);
  keepingFocus(container, () => {
    container.replaceChildren();
    if (ids.length === 0) container.append(emptyHint());
    else if (ids.length > 1) renderSelectionInspector(editor, container, ids);
    else if (node) renderLayer(editor, container, node, framework, issues);
  });
  container.scrollTop = isSame ? scrollTop : 0;
}

function renderLayer(editor: Editor, container: HTMLElement, node: DesignNode, framework: Framework, issues: InspectorOptions["issues"]): void {
  container.append(renderTitle(editor, node));
  const toImprove = issues?.(node.id);
  if (toImprove) container.append(toImprove);
  renderGeometry(editor, container, node);
  if (node.type === "text") renderTextInspector(editor, container, node);
  if (node.type === "icon") renderIconInspector(editor, container, node);
  if (node.type === "image") renderImageInspector(editor, container, node);
  if (node.type === "frame") renderLayoutInspector(editor, container, node);
  renderAppearance(editor, container, node);
  renderComponentInspector(editor, container, node);
  renderSlotInspector(editor, container, node);
  renderScreenInspector(editor, container, node);
  renderLinkInspector(editor, container, node);
  renderSizingInspector(editor, container, node);
  renderResponsiveInspector(editor, container, node, framework);
  const covered = node.tracks?.length ?? 0;
  section(container, "Requirements", { open: covered > 0, hint: covered > 0 ? String(covered) : "" }).append(trackingField(editor, [node.id]));
  renderJsonFormsInspector(editor, container, node);
}

/** The name of the layer, and what can be done with all of it. */
function renderTitle(editor: Editor, node: DesignNode): HTMLElement {
  const title = el("div", "insp-title");
  const kind = glyph(node.type === "image" ? "image" : `layer-${node.type}`);
  kind.removeAttribute("aria-hidden");
  kind.setAttribute("role", "img");
  kind.setAttribute("aria-label", node.type);
  const name = el("input", "insp-name");
  name.defaultValue = node.name;
  name.title = node.name;
  name.setAttribute("aria-label", "Layer name");
  name.addEventListener("change", () => {
    editor.update((doc) => {
      const target = findNode(doc.root, node.id);
      if (target) target.name = name.value.trim() || target.name;
    });
  });
  const action = (icon: Glyph, label: string, run: () => void, hint = label): HTMLButtonElement => glyphButton("btn btn-ghost btn-xs", icon, label, hint, run);
  const lock = action(node.locked ? "lock" : "unlock", node.locked ? "Unlock layer" : "Lock layer", () =>
    editor.update((doc) => {
      const target = findNode(doc.root, node.id);
      if (!target) return;
      if (target.locked) delete target.locked;
      else target.locked = true;
    }, "Changed lock"),
  );
  lock.setAttribute("aria-pressed", String(node.locked === true));
  title.append(kind, name, lock);
  if (componentObstacle(editor.doc, node.id) === null) title.append(action("component", "Create component", () => createComponent(editor)));
  title.append(
    action("duplicate", "Duplicate", () => duplicateSelection(editor)),
    action("trash", "Delete", () => deleteSelection(editor), "Delete (Del)"),
  );
  return title;
}

function renderAppearance(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const appearance = section(container, "Appearance");
  const fill = colorField(editor, node.fill, (value) =>
    updateSelected(editor, (target) => {
      target.fill = value;
    }),
  );
  fill.prepend(el("span", "", "Fill"));
  const row = el("div", "insp-row");
  row.append(
    inRange(
      numberField("Radius", node.radius, (value) =>
        updateSelected(editor, (target) => {
          target.radius = Math.max(0, value);
        }),
      ),
      0,
    ),
    opacityField(node.opacity, (value) =>
      updateSelected(editor, (target) => {
        target.opacity = value;
      }),
    ),
  );
  appearance.append(fill, row);
}

/** Position and size, and centering in the parent frame. */
function renderGeometry(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const geometry = section(container, "Position and size");
  const grid = el("div", "insp-row insp-geometry");
  const field = (key: "x" | "y" | "w" | "h", least?: number): HTMLElement => {
    const label = key.toUpperCase();
    const made = numberField(label, node[key], (value) =>
      updateSelected(editor, (target) => {
        target[key] = least === undefined ? value : Math.max(least, value);
      }),
    );
    made.dataset.geometry = label;
    return least === undefined ? made : inRange(made, least);
  };
  const center = (axis: "x" | "y", label: string): HTMLElement =>
    glyphButton("btn btn-ghost btn-xs", `center-${axis}`, label, `${label} in the parent frame`, () =>
      editor.update((doc) => centerInParent(doc, node.id, axis)),
    );
  const canCenter = centeringParent(editor.doc, node.id) !== null;
  grid.classList.toggle("with-centering", canCenter);
  grid.append(field("x"), field("y"), ...(canCenter ? [center("x", "Center horizontally")] : []));
  grid.append(field("w", 1), field("h", 1), ...(canCenter ? [center("y", "Center vertically")] : []));
  geometry.append(grid);
}

function emptyHint(): HTMLElement {
  const empty = el("div", "insp-empty");
  const brandSrc = brandMarkSrc().replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  empty.innerHTML =
    `<div class="insp-empty-brand"><img src="${brandSrc}" alt="" width="24" height="24" /><strong>Slate</strong></div>` +
    '<p class="insp-empty-tagline">Design lives next to code</p>' +
    '<p class="insp-empty-hint">Select a layer on the canvas to edit its layout, type and style.</p>' +
    (showsShortcuts()
      ? '<div class="insp-empty-keys"><kbd>V</kbd> select &nbsp; <kbd>R</kbd> rectangle &nbsp; <kbd>T</kbd> text<br />' +
        "<kbd>Space</kbd>+drag to pan &nbsp; <kbd>Ctrl</kbd>+scroll to zoom<br />" +
        "<kbd>?</kbd> all shortcuts</div>"
      : "");
  return empty;
}
