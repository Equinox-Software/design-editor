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
import { colorField, glyphAction, numberField, section } from "../../ui/fields.ts";
import { glyphButton } from "../../ui/glyphs.ts";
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

export function renderInspector(editor: Editor, container: HTMLElement, framework: Framework = "mui"): void {
  const ids = editor.selectedIds();
  const node = ids.length === 1 ? (editor.layout().get(ids[0])?.node ?? findNode(editor.doc.root, ids[0])) : null;
  const iconRevision = node?.type === "icon" ? icons.revision : 0;
  if (!stale(container, `${editor.docRevision}:${selectionKey(editor)}:${editor.cropId ?? ""}:${iconRevision}:${editor.trackedRevision}:${framework}`, editor))
    return;
  container.replaceChildren();

  if (ids.length === 0) {
    container.appendChild(emptyHint());
    return;
  }

  if (ids.length > 1) {
    renderSelectionInspector(editor, container, ids);
    return;
  }

  if (!node) return;

  const title = el("div", "insp-title");
  const nameInput = document.createElement("input");
  nameInput.value = node.name;
  nameInput.setAttribute("aria-label", "Layer name");
  nameInput.addEventListener("change", () => {
    editor.update((doc) => {
      const target = findNode(doc.root, node.id);
      if (target) target.name = nameInput.value.trim() || target.name;
    });
  });
  const kind = el("span", "kind");
  kind.textContent = node.type;
  const lock = glyphButton(
    "btn btn-outline btn-xs insp-lock",
    node.locked ? "unlock" : "lock",
    node.locked ? "Unlock layer" : "Lock layer",
    node.locked ? "Unlock layer" : "Lock layer",
    () =>
      editor.update((doc) => {
        const target = findNode(doc.root, node.id);
        if (!target) return;
        if (target.locked) delete target.locked;
        else target.locked = true;
      }, "Changed lock"),
  );
  title.append(nameInput, kind, lock);
  container.appendChild(title);

  renderGeometry(editor, container, node);

  const appearance = section(container, "Appearance");
  const fillRow = el("div", "insp-row");
  fillRow.append(
    colorField(editor, node.fill, (value) =>
      updateSelected(editor, (target) => {
        target.fill = value;
      }),
    ),
    numberField("R", node.radius, (value) =>
      updateSelected(editor, (target) => {
        target.radius = Math.max(0, value);
      }),
    ),
  );
  appearance.append(fillRow);
  const appearanceRow = el("div", "insp-row");
  appearanceRow.append(
    numberField("Opacity", node.opacity, (value) =>
      updateSelected(editor, (target) => {
        target.opacity = Math.min(1, Math.max(0, value));
      }),
    ),
  );
  appearance.append(appearanceRow);

  if (node.type === "text") renderTextInspector(editor, container, node);
  if (node.type === "frame") renderLayoutInspector(editor, container, node);
  renderComponentInspector(editor, container, node);
  renderSlotInspector(editor, container, node);
  if (node.type === "icon") renderIconInspector(editor, container, node);
  if (node.type === "image") renderImageInspector(editor, container, node);
  renderSizingInspector(editor, container, node);
  renderResponsiveInspector(editor, container, node, framework);
  renderScreenInspector(editor, container, node);
  renderLinkInspector(editor, container, node);
  section(container, "Requirements").appendChild(trackingField(editor, [node.id]));
  renderJsonFormsInspector(editor, container, node);

  const actions = el("div", "insp-actions");
  actions.append(
    glyphAction("duplicate", "Duplicate", "Duplicate", () => duplicateSelection(editor)),
    glyphAction("trash", "Delete", "Delete (Del)", () => deleteSelection(editor)),
  );
  if (componentObstacle(editor.doc, node.id) === null)
    actions.append(glyphAction("component", "Create component", "Create component", () => createComponent(editor)));
  container.appendChild(actions);
}

/** Position and size, and centering in the parent frame. */
function renderGeometry(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const geometry = section(container, "Position and size");
  const row1 = el("div", "insp-row");
  row1.append(
    numberField("X", node.x, (value) =>
      updateSelected(editor, (target) => {
        target.x = value;
      }),
    ),
    numberField("Y", node.y, (value) =>
      updateSelected(editor, (target) => {
        target.y = value;
      }),
    ),
  );
  const row2 = el("div", "insp-row");
  row2.append(
    numberField("W", node.w, (value) =>
      updateSelected(editor, (target) => {
        target.w = Math.max(1, value);
      }),
    ),
    numberField("H", node.h, (value) =>
      updateSelected(editor, (target) => {
        target.h = Math.max(1, value);
      }),
    ),
  );
  for (const field of [...row1.children, ...row2.children] as HTMLElement[]) field.dataset.geometry = field.textContent ?? "";
  geometry.append(row1, row2);
  if (centeringParent(editor.doc, node.id)) {
    const centerRow = el("div", "insp-row");
    for (const [axis, label] of [
      ["x", "Center horizontally"],
      ["y", "Center vertically"],
    ] as const) {
      centerRow.append(glyphAction(`center-${axis}`, label, `${label} in the parent frame`, () => editor.update((doc) => centerInParent(doc, node.id, axis))));
    }
    geometry.appendChild(centerRow);
  }
}

function emptyHint(): HTMLElement {
  const empty = el("div", "insp-empty");
  const brandSrc = brandMarkSrc().replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  empty.innerHTML =
    `<div class="insp-empty-brand"><img src="${brandSrc}" alt="" width="24" height="24" /><strong>Slate</strong></div>` +
    '<p class="insp-empty-tagline">Design lives next to code</p>' +
    '<p class="insp-empty-hint">Select a layer on the canvas to edit its layout, type and style.</p>' +
    '<div class="insp-empty-keys"><kbd>V</kbd> select &nbsp; <kbd>R</kbd> rectangle &nbsp; <kbd>T</kbd> text<br />' +
    "<kbd>Space</kbd>+drag to pan &nbsp; <kbd>Ctrl</kbd>+scroll to zoom<br />" +
    "<kbd>?</kbd> all shortcuts</div>";
  return empty;
}
