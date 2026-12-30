// What a main version or a copy can do, and the values a copy has for its properties.

import { countOverrides, detachCopy, dissolveComponent, resetCopy, selectedCopy } from "../../canvas/editing/component-actions.ts";
import { mastersOf, setInstanceProps } from "../../core/components/instances.ts";
import type { ComponentProperty, DesignNode } from "../../core/design/model.ts";
import { findNode } from "../../core/design/tree.ts";
import type { Editor } from "../../core/editing/state.ts";
import { m } from "../../paraglide/messages.js";
import { NOTE } from "../../ui/classes.ts";
import { colorField } from "../../ui/color-field.ts";
import { el } from "../../ui/dom.ts";
import { checkboxField, labeledSelect, numberField, textField } from "../../ui/fields.ts";
import { type Glyph, glyphButton } from "../../ui/glyphs.ts";
import { section } from "../../ui/section.ts";
import { renderMasterProperties } from "./component-properties.ts";
import { updateSelected } from "./selection.ts";

function action(icon: Glyph, label: string, run: () => void, isDisabled = false): HTMLButtonElement {
  const node = glyphButton("btn btn-outline btn-sm", icon, label, label, run);
  node.disabled = isDisabled;
  return node;
}

function actionRow(...actions: HTMLElement[]): HTMLElement {
  const row = el("div", "flex flex-wrap gap-1.5");
  row.append(...actions);
  return row;
}

function copyNote(name: string, count: number): string {
  if (count === 0) return m.inspector_copy_of({ name });
  return count === 1 ? m.inspector_copy_of_one({ name }) : m.inspector_copy_of_many({ name, count });
}

/** What a main version or a copy can do; offered for the parts of a copy too. */
export function renderComponentInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const copy = selectedCopy(editor);
  if (copy) renderCopy(editor, container, copy);
  else if (node.master) renderMaster(editor, container, node, node.master);
}

function renderMaster(editor: Editor, container: HTMLElement, node: DesignNode, current: string): void {
  const rename = (value: string): void => {
    const name = value.trim();
    if (!name || name === current || mastersOf(editor.doc).has(name)) editor.emit();
    else updateSelected(editor, (selected) => void (selected.master = name));
  };
  section(container, m.inspector_component()).append(
    textField(m.inspector_component_name(), current, rename),
    el("p", NOTE, m.inspector_main_note()),
    actionRow(action("detach", m.menu_dissolve_component(), () => dissolveComponent(editor, current))),
  );
  renderMasterProperties(editor, container, node);
}

function renderCopy(editor: Editor, container: HTMLElement, copy: DesignNode): void {
  const name = copy.instance!;
  const master = mastersOf(editor.doc).get(name);
  const count = countOverrides(editor, copy);
  const isUnchanged = count === 0 && copy.w === master?.w && copy.h === master?.h;
  const showMaster = (): void => {
    if (master) window.dispatchEvent(new CustomEvent("editor:jump", { detail: { id: master.id } }));
  };
  section(container, m.inspector_component()).append(
    el("p", NOTE, copyNote(name, count)),
    actionRow(
      action("target", m.inspector_go_to_main(), showMaster),
      action("restore", m.inspector_reset_changes(), () => resetCopy(editor, copy.id), isUnchanged),
      action("unlink", m.menu_detach_copy(), () => detachCopy(editor, copy.id)),
    ),
  );
  if (master?.properties?.length) renderCopyProperties(editor, container, copy, master.properties);
}

// ------------------------------------------------------------ values of a copy

type Value = string | number | boolean;

/** Gives a copy its own value, or none when it is what the main version has anyway. */
function setValue(editor: Editor, copyId: string, { name, default: fallback }: ComponentProperty, value: Value): void {
  editor.update((doc) => {
    const copy = findNode(doc.root, copyId);
    const master = copy?.instance && mastersOf(doc).get(copy.instance);
    if (!copy || !master) return;
    const props = { ...copy.props };
    if (value === fallback) delete props[name];
    else props[name] = value;
    setInstanceProps(master, copy, props);
  });
}

function colorRow(editor: Editor, name: string, current: Value | undefined, set: (value: Value) => void): HTMLElement[] {
  const row = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
  row.append(colorField(editor, typeof current === "string" ? current : "#000000", set));
  return [el("div", "m-0 text-muted text-sm leading-[1.45]", name), row];
}

function sizeField({ name, options }: ComponentProperty, current: Value | undefined, set: (value: Value) => void): HTMLElement {
  if (!options?.length) return numberField(name, Number(current ?? 16), set);
  return labeledSelect(
    name,
    options.map((entry) => [entry, entry]),
    String(current ?? options[0]),
    set,
  );
}

function valueFields(editor: Editor, property: ComponentProperty, current: Value | undefined, set: (value: Value) => void): HTMLElement[] {
  const { name, type } = property;
  switch (type) {
    case "boolean":
      return [checkboxField(name, Boolean(current), set)];
    case "color":
      return colorRow(editor, name, current, set);
    case "size":
      return [sizeField(property, current, set)];
    case "text":
    case "image":
      return [textField(name, String(current ?? ""), set, type === "image" ? m.inspector_image_name() : "")];
  }
}

function renderCopyProperties(editor: Editor, container: HTMLElement, copy: DesignNode, properties: ComponentProperty[]): void {
  section(container, m.inspector_properties()).append(
    ...properties.flatMap((property) =>
      valueFields(editor, property, copy.props?.[property.name] ?? property.default, (value) => setValue(editor, copy.id, property, value)),
    ),
  );
}
