// Everything about the selected layers that can be changed.

import { deleteSelection, duplicateSelection } from "../../canvas/editing/actions.ts";
import { createComponent } from "../../canvas/editing/component-actions.ts";
import type { Framework } from "../../core/components/components.ts";
import { icons } from "../../core/icons/icons.ts";
import { componentObstacle } from "../../core/components/instances.ts";
import type { DesignNode } from "../../core/design/model.ts";
import { findNode } from "../../core/design/tree.ts";
import type { Editor } from "../../core/editing/state.ts";
import { CARD_NAME, CARD_TITLE } from "../../ui/classes.ts";
import { el } from "../../ui/dom.ts";
import { section } from "../../ui/section.ts";
import { glyph, type Glyph, glyphButton } from "../../ui/glyphs.ts";
import { keepingFocus } from "../../ui/keep-focus.ts";
import { SCRUB_END, SCRUB_START } from "../../ui/number-input.ts";
import { showsShortcuts } from "../../ui/shortcut-label.ts";
import { selectionKey, stale } from "../../ui/stale.ts";
import { appearanceFields } from "./appearance.ts";
import { renderComponentInspector } from "./component.ts";
import { renderGeometry } from "./geometry.ts";
import { renderIconInspector } from "./icon.ts";
import { renderJsonFormsInspector } from "./jsonforms.ts";
import { renderLayoutInspector } from "./layout.ts";
import { renderLinkInspector } from "./links.ts";
import { renderImageInspector } from "./picture.ts";
import { renderResponsiveInspector } from "./responsive.ts";
import { renderScreenInspector } from "./screen.ts";
import { renderSelectionInspector } from "./several.ts";
import { renderSizingInspector } from "./sizing.ts";
import { renderSlotInspector } from "./slot.ts";
import { renderTextInspector } from "./text.ts";
import { trackingField } from "./tracking-field.ts";
import { m } from "../../paraglide/messages.js";

const LAYER_TYPES: Record<DesignNode["type"], () => string> = {
  frame: m.inspector_type_frame,
  rect: m.inspector_type_rect,
  ellipse: m.inspector_type_ellipse,
  text: m.inspector_type_text,
  icon: m.inspector_type_icon,
  image: m.inspector_type_image,
};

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
  /** Differs when `issues` has something else to show. */
  issuesKey?: string;
}

export function renderInspector(editor: Editor, container: HTMLElement, { framework = "mui", issues, issuesKey = "" }: InspectorOptions = {}): void {
  const ids = editor.selectedIds();
  const node = ids.length === 1 ? (editor.layout().get(ids[0])?.node ?? findNode(editor.doc.root, ids[0])) : null;
  const iconRevision = node?.type === "icon" ? icons.revision : 0;
  if (
    !stale(
      container,
      `${editor.docRevision}:${selectionKey(editor)}:${editor.cropId ?? ""}:${iconRevision}:${editor.trackedRevision}:${framework}:${issuesKey}`,
      editor,
    )
  )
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
  section(container, m.inspector_appearance()).append(...appearanceFields(editor, node));
  renderComponentInspector(editor, container, node);
  renderSlotInspector(editor, container, node);
  renderScreenInspector(editor, container, node);
  renderLinkInspector(editor, container, node);
  renderSizingInspector(editor, container, node);
  renderResponsiveInspector(editor, container, node, framework);
  const covered = node.tracks?.length ?? 0;
  section(container, m.inspector_requirements(), { open: covered > 0, hint: covered > 0 ? String(covered) : "" }).append(trackingField(editor, [node.id]));
  renderJsonFormsInspector(editor, container, node);
}

/** The name of the layer, and what can be done with all of it. */
function renderTitle(editor: Editor, node: DesignNode): HTMLElement {
  const title = el("div", CARD_TITLE);
  const kind = glyph(node.type === "image" ? "image" : `layer-${node.type}`);
  kind.removeAttribute("aria-hidden");
  kind.setAttribute("role", "img");
  kind.setAttribute("aria-label", LAYER_TYPES[node.type]());
  const name = el("input", CARD_NAME);
  name.defaultValue = node.name;
  name.title = node.name;
  name.setAttribute("aria-label", m.inspector_layer_name());
  name.addEventListener("change", () => {
    editor.update((doc) => {
      const target = findNode(doc.root, node.id);
      if (target) target.name = name.value.trim() || target.name;
    });
  });
  const action = (icon: Glyph, label: string, run: () => void, hint = label): HTMLButtonElement => glyphButton("btn btn-ghost btn-xs", icon, label, hint, run);
  const lock = action(node.locked ? "lock" : "unlock", node.locked ? m.layers_unlock() : m.layers_lock(), () =>
    editor.update((doc) => {
      const target = findNode(doc.root, node.id);
      if (!target) return;
      if (target.locked) delete target.locked;
      else target.locked = true;
    }, m.inspector_lock_step()),
  );
  lock.setAttribute("aria-pressed", String(node.locked === true));
  title.append(kind, name, lock);
  if (componentObstacle(editor.doc, node.id) === null) title.append(action("component", m.inspector_create_component(), () => createComponent(editor)));
  title.append(
    action("duplicate", m.inspector_duplicate(), () => duplicateSelection(editor)),
    action("trash", m.inspector_delete(), () => deleteSelection(editor), m.inspector_delete_title()),
  );
  return title;
}

function emptyHint(): HTMLElement {
  const empty = el(
    "div",
    "insp-empty py-4 px-3.25 text-base text-muted leading-[1.55] [&_kbd]:font-mono [&_kbd]:text-xs [&_kbd]:bg-base-200 [&_kbd]:rounded-sm [&_kbd]:py-px [&_kbd]:px-1.25",
  );
  empty.innerHTML =
    `<p class="insp-empty-hint mt-0 mb-2.5 mx-0 text-muted">${m.inspector_empty_hint()}</p>` +
    (showsShortcuts()
      ? `<div class="pt-2.5 border-t border-t-base-300 text-muted"><kbd>V</kbd> ${m.inspector_empty_select()} &nbsp; <kbd>R</kbd> ${m.inspector_empty_rectangle()} &nbsp; <kbd>T</kbd> ${m.inspector_empty_text()}<br />` +
        `<kbd>${m.ui_key_space()}</kbd>+${m.inspector_empty_pan()} &nbsp; <kbd>${m.ui_key_ctrl()}</kbd>+${m.inspector_empty_zoom()}<br />` +
        `<kbd>?</kbd> ${m.inspector_empty_shortcuts()}</div>`
      : "");
  return empty;
}
