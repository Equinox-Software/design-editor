// The properties of a main version, a card for each with its type, its part and its default.

import { partKeys } from "../../core/components/component-properties.ts";
import type { ComponentProperty, DesignNode } from "../../core/design/model.ts";
import { findNode } from "../../core/design/tree.ts";
import type { Editor } from "../../core/editing/state.ts";
import { m } from "../../paraglide/messages.js";
import { NOTE, SECTION_ACTIONS } from "../../ui/classes.ts";
import { colorField } from "../../ui/color-field.ts";
import { el, option } from "../../ui/dom.ts";
import { checkboxField, ghostButton } from "../../ui/fields.ts";
import { section } from "../../ui/section.ts";
import { readOptions, readValues, renameProperty, setOrRemove, suggestProperty } from "./property-edits.ts";

const CARD =
  "prop-card flex flex-col gap-1.25 mt-1.5 p-1.5 border border-base-300 rounded-lg bg-base-200 [&_input[type=number]]:flex-[1_1_96px] [&_select]:flex-[1_1_96px] [&_input[type=text]]:flex-[1_1_110px] [&_.field]:flex-[1_1_100px] [&_.btn-outline]:self-end";

const TYPES: Record<ComponentProperty["type"], () => string> = {
  text: m.inspector_property_type_text,
  image: m.inspector_property_type_image,
  color: m.inspector_property_type_color,
  boolean: m.inspector_property_type_boolean,
  size: m.inspector_property_type_size,
};

type Options = Array<[value: string, label: string]>;

function smallInput(name: string, value: string, commit: (value: string) => void, { title = name, placeholder = "" } = {}): HTMLInputElement {
  const input = el("input", "input input-xs");
  Object.assign(input, { type: "text", value, title, placeholder });
  input.setAttribute("aria-label", name);
  input.addEventListener("change", () => commit(input.value.trim()));
  return input;
}

function smallSelect(name: string, options: Options, value: string, change: (value: string) => void, title = name): HTMLSelectElement {
  const select = el("select", "select select-xs");
  select.title = title;
  select.setAttribute("aria-label", name);
  select.append(...options.map(([id, label]) => option(id, label)));
  select.value = value;
  select.addEventListener("change", () => change(select.value));
  return select;
}

/** The layers a property can belong to. A part that no longer exists stays among them, so it is not silently lost. */
function partOptions(master: DesignNode, chosen: string): Options {
  const options: Options = [["", m.inspector_main_layer()]];
  for (const [key, { slot }] of partKeys(master)) options.push([key, slot ? m.inspector_part_slot({ part: key, slot }) : key]);
  if (!options.some(([value]) => value === chosen)) options.push([chosen, m.inspector_missing({ name: chosen })]);
  return options;
}

type Change = (change: (property: ComponentProperty) => void) => void;

function defaultField(editor: Editor, property: ComponentProperty, change: Change): HTMLElement {
  const { type, default: value } = property;
  const set = (next: ComponentProperty["default"]): void => change((target) => void (target.default = next));
  if (type === "boolean") return checkboxField(m.inspector_default(), value === true, set);
  if (type === "color") return colorField(editor, typeof value === "string" ? value : "#000000", set);
  const commit = (text: string): void => {
    const isNumber = type === "size" && /^-?\d+(?:\.\d+)?$/.test(text);
    change((target) => setOrRemove(target, "default", isNumber ? Number(text) : text));
  };
  return smallInput(m.inspector_property_default(), value === undefined ? "" : String(value), commit, {
    title: m.inspector_default_value(),
    placeholder: m.inspector_default_placeholder(),
  });
}

function propertyCard(editor: Editor, master: DesignNode, index: number, update: (mutate: (list: ComponentProperty[]) => void) => void): HTMLElement {
  const properties = master.properties!;
  const property = properties[index];
  const { name, type, part = "", field = "", options = [], values } = property;
  const change: Change = (mutate) => update((list) => mutate(list[index]));

  const rename = (next: string): void => {
    if (!next || (next !== name && properties.some((entry) => entry.name === next))) return editor.emit();
    editor.update((doc) => {
      const target = findNode(doc.root, master.id);
      if (target) renameProperty(doc, target, index, next);
    });
  };
  const setValues = (json: string): void => {
    const read = json ? readValues(json) : undefined;
    if (read === null) editor.emit();
    else change((target) => setOrRemove(target, "values", read));
  };

  const card = el("div", CARD);
  card.append(
    smallInput(m.inspector_property_name(), name, rename),
    smallSelect(
      m.inspector_property_type(),
      Object.entries(TYPES).map(([id, label]) => [id, label()]),
      type,
      (value) => change((target) => void (target.type = value as ComponentProperty["type"])),
    ),
    smallSelect(
      m.inspector_property_part(),
      partOptions(master, part),
      part,
      (value) => change((target) => setOrRemove(target, "part", value)),
      m.inspector_property_part_title(),
    ),
    smallInput(m.inspector_property_field(), field, (value) => change((target) => setOrRemove(target, "field", value)), {
      title: m.inspector_property_field_title(),
      placeholder: m.inspector_property_field_auto(),
    }),
    defaultField(editor, property, change),
    smallInput(m.inspector_property_options(), options.join(", "), (value) => change((target) => setOrRemove(target, "options", readOptions(value))), {
      title: m.inspector_property_options_title(),
      placeholder: m.inspector_property_options_example(),
    }),
    smallInput(m.inspector_property_values(), values ? JSON.stringify(values) : "", setValues, {
      title: m.inspector_property_values_title(),
      placeholder: m.inspector_property_values_example({ example: '{"small":12}' }),
    }),
    ghostButton("×", m.inspector_remove_property(), () => update((list) => void list.splice(index, 1))),
  );
  return card;
}

export function renderMasterProperties(editor: Editor, container: HTMLElement, master: DesignNode): void {
  const update = (mutate: (list: ComponentProperty[]) => void): void =>
    editor.update((doc) => {
      const target = findNode(doc.root, master.id);
      if (!target) return;
      const list = structuredClone(target.properties ?? []);
      mutate(list);
      if (list.length > 0) target.properties = list;
      else delete target.properties;
    });
  const actions = el("div", SECTION_ACTIONS);
  actions.append(ghostButton(m.inspector_add_property(), m.inspector_add_property_title(), () => update((list) => void list.push(suggestProperty(master)))));
  section(container, m.inspector_properties()).append(
    el("p", NOTE, m.inspector_properties_note()),
    ...(master.properties ?? []).map((_, index) => propertyCard(editor, master, index, update)),
    actions,
  );
}
