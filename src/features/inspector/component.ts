// What a main version, a copy or a slot offers.

import { countOverrides, detachCopy, dissolveComponent, resetCopy, selectedCopy } from "../../canvas/editing/component-actions.ts";
import { mastersOf, setInstanceProps } from "../../core/components/instances.ts";
import type { ComponentProperty, DesignNode } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { SECTION_ACTIONS } from "../../ui/classes.ts";
import { el } from "../../ui/dom.ts";
import { checkboxField, colorField, ghostButton, labeledSelect, numberField, section, textField } from "../../ui/fields.ts";
import { updateSelected } from "./selection.ts";
import { glyphButton, type Glyph } from "../../ui/glyphs.ts";
import { m } from "../../paraglide/messages.js";
import { findNode, findParent, walkNodes } from "../../core/design/tree.ts";
import { partKeys } from "../../core/components/component-properties.ts";

const PROPERTY_TYPES: Record<ComponentProperty["type"], () => string> = {
  text: m.inspector_property_type_text,
  image: m.inspector_property_type_image,
  color: m.inspector_property_type_color,
  boolean: m.inspector_property_type_boolean,
  size: m.inspector_property_type_size,
};

function copyNote(name: string, count: number): string {
  if (count === 0) return m.inspector_copy_of({ name });
  return count === 1 ? m.inspector_copy_of_one({ name }) : m.inspector_copy_of_many({ name, count });
}

/** What a main version or a copy can do; offered for the parts of a copy too. */
export function renderComponentInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const copy = selectedCopy(editor);
  if (!node.master && !copy) return;
  const target = section(container, m.inspector_component());
  const note = el("p", "my-1.5 mx-0 text-muted text-sm leading-[1.45]");
  const actions = el("div", "flex flex-wrap gap-1.5");
  const button = (icon: Glyph, label: string, run: () => void, isDisabled = false): void => {
    const element = glyphButton("btn btn-outline btn-sm", icon, label, label, run);
    element.disabled = isDisabled;
    actions.appendChild(element);
  };
  if (copy) {
    const master = mastersOf(editor.doc).get(copy.instance!);
    const count = countOverrides(editor, copy);
    note.textContent = copyNote(copy.instance!, count);
    button("target", m.inspector_go_to_main(), () => {
      if (master) window.dispatchEvent(new CustomEvent("editor:jump", { detail: { id: master.id } }));
    });
    button("restore", m.inspector_reset_changes(), () => resetCopy(editor, copy.id), count === 0 && copy.w === master?.w && copy.h === master?.h);
    button("unlink", m.menu_detach_copy(), () => detachCopy(editor, copy.id));
    target.append(note, actions);
    if (master?.properties?.length) renderCopyProperties(editor, container, copy, master);
    return;
  }

  target.appendChild(
    textField(m.inspector_component_name(), node.master!, (value) => {
      const name = value.trim();
      if (!name || name === node.master || mastersOf(editor.doc).has(name)) {
        editor.emit();
        return;
      }
      updateSelected(editor, (selected) => {
        selected.master = name;
      });
    }),
  );
  note.textContent = m.inspector_main_note();
  button("detach", m.menu_dissolve_component(), () => dissolveComponent(editor, node.master!));
  target.append(note, actions);
  renderMasterProperties(editor, container, node);
}

/** Named properties of a main version, with defaults and variant options. */
function renderMasterProperties(editor: Editor, container: HTMLElement, master: DesignNode): void {
  const box = section(container, m.inspector_properties());
  const hint = el("p", "my-1.5 mx-0 text-muted text-sm leading-[1.45]");
  hint.textContent = m.inspector_properties_note();
  box.appendChild(hint);
  const properties = master.properties ?? [];
  const keys = [...partKeys(master)].map(([key, part]) => [key, part] as const);
  const partOptions: Array<[string, string]> = [
    ["", m.inspector_main_layer()],
    ...keys.map(([key, part]) => [key, part.slot ? m.inspector_part_slot({ part: key, slot: part.slot }) : key] as [string, string]),
  ];

  const update = (mutate: (list: ComponentProperty[], target: DesignNode) => void): void => {
    editor.update((doc) => {
      const target = findNode(doc.root, master.id);
      if (!target) return;
      const list = structuredClone(target.properties ?? []);
      mutate(list, target);
      if (list.length > 0) target.properties = list;
      else delete target.properties;
    });
  };

  const uniqueName = (base: string): string => {
    const taken = new Set(properties.map((property) => property.name));
    if (!taken.has(base)) return base;
    for (let count = 2; ; count += 1) {
      const name = `${base} ${count}`;
      if (!taken.has(name)) return name;
    }
  };

  properties.forEach((property, index) => {
    const card = el(
      "div",
      "prop-card flex flex-col gap-1.25 mt-1.5 p-1.5 border border-base-300 rounded-lg bg-base-200 [&_input[type=number]]:flex-[1_1_96px] [&_select]:flex-[1_1_96px] [&_input[type=text]]:flex-[1_1_110px] [&_.field]:flex-[1_1_100px] [&_.btn-outline]:self-end",
    );
    const nameInput = el("input", "input input-xs");
    nameInput.type = "text";
    nameInput.value = property.name;
    nameInput.title = m.inspector_property_name();
    nameInput.setAttribute("aria-label", m.inspector_property_name());
    nameInput.addEventListener("change", () => {
      const next = nameInput.value.trim();
      if (!next || (next !== property.name && properties.some((entry) => entry.name === next))) {
        editor.emit();
        return;
      }
      editor.update((doc) => {
        const target = findNode(doc.root, master.id);
        if (!target?.properties?.[index]) return;
        const old = target.properties[index].name;
        target.properties[index].name = next;
        const instanceName = target.master;
        walkNodes(doc.root, (entry) => {
          if (entry.instance !== instanceName || !entry.props || !(old in entry.props)) return;
          const props = { ...entry.props };
          props[next] = props[old];
          delete props[old];
          entry.props = props;
        });
      });
    });
    const typeSelect = el("select", "select select-xs");
    typeSelect.title = m.inspector_property_type();
    typeSelect.setAttribute("aria-label", m.inspector_property_type());
    for (const [type, label] of Object.entries(PROPERTY_TYPES)) {
      const option = document.createElement("option");
      option.value = type;
      option.textContent = label();
      if (type === property.type) option.selected = true;
      typeSelect.appendChild(option);
    }
    typeSelect.addEventListener("change", () =>
      update((list) => {
        list[index].type = typeSelect.value as ComponentProperty["type"];
      }),
    );
    const partSelect = el("select", "select select-xs");
    partSelect.title = m.inspector_property_part_title();
    partSelect.setAttribute("aria-label", m.inspector_property_part());
    for (const [value, label] of partOptions) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      if (value === (property.part ?? "")) option.selected = true;
      partSelect.appendChild(option);
    }
    // Keep a part that no longer exists selectable so it is not silently lost.
    if (property.part && !partOptions.some(([value]) => value === property.part)) {
      const option = document.createElement("option");
      option.value = property.part;
      option.textContent = m.inspector_missing({ name: property.part });
      option.selected = true;
      partSelect.appendChild(option);
    }
    partSelect.addEventListener("change", () =>
      update((list) => {
        if (partSelect.value) list[index].part = partSelect.value;
        else delete list[index].part;
      }),
    );
    card.append(nameInput, typeSelect, partSelect);

    const fieldInput = el("input", "input input-xs");
    fieldInput.type = "text";
    fieldInput.placeholder = m.inspector_property_field_auto();
    fieldInput.value = property.field ?? "";
    fieldInput.title = m.inspector_property_field_title();
    fieldInput.setAttribute("aria-label", m.inspector_property_field());
    fieldInput.addEventListener("change", () =>
      update((list) => {
        const field = fieldInput.value.trim();
        if (field) list[index].field = field;
        else delete list[index].field;
      }),
    );
    card.appendChild(fieldInput);

    if (property.type === "boolean") {
      card.appendChild(
        checkboxField(m.inspector_default(), property.default === true, (value) =>
          update((list) => {
            list[index].default = value;
          }),
        ),
      );
    } else if (property.type === "color") {
      card.appendChild(
        colorField(editor, typeof property.default === "string" ? property.default : "#000000", (value) =>
          update((list) => {
            list[index].default = value;
          }),
        ),
      );
    } else {
      const defaultInput = el("input", "input input-xs");
      defaultInput.type = "text";
      defaultInput.placeholder = m.inspector_default_placeholder();
      defaultInput.value = property.default === undefined ? "" : String(property.default);
      defaultInput.title = m.inspector_default_value();
      defaultInput.setAttribute("aria-label", m.inspector_property_default());
      defaultInput.addEventListener("change", () => {
        const raw = defaultInput.value.trim();
        update((list) => {
          if (raw === "") delete list[index].default;
          else if (property.type === "size" && /^-?\d+(?:\.\d+)?$/.test(raw)) list[index].default = Number(raw);
          else list[index].default = raw;
        });
      });
      card.appendChild(defaultInput);
    }

    const optionsInput = el("input", "input input-xs");
    optionsInput.type = "text";
    optionsInput.placeholder = m.inspector_property_options_example();
    optionsInput.value = (property.options ?? []).join(", ");
    optionsInput.title = m.inspector_property_options_title();
    optionsInput.setAttribute("aria-label", m.inspector_property_options());
    optionsInput.addEventListener("change", () =>
      update((list) => {
        const options = optionsInput.value
          .split(",")
          .map((entry) => entry.trim())
          .filter(Boolean);
        if (options.length > 0) list[index].options = options;
        else delete list[index].options;
      }),
    );
    card.appendChild(optionsInput);

    const valuesInput = el("input", "input input-xs");
    valuesInput.type = "text";
    valuesInput.placeholder = m.inspector_property_values_example({ example: '{"small":12}' });
    valuesInput.value = property.values ? JSON.stringify(property.values) : "";
    valuesInput.title = m.inspector_property_values_title();
    valuesInput.setAttribute("aria-label", m.inspector_property_values());
    valuesInput.addEventListener("change", () => {
      const raw = valuesInput.value.trim();
      if (raw === "") {
        update((list) => {
          delete list[index].values;
        });
        return;
      }
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
        const values: Record<string, string | number | boolean> = {};
        for (const [key, value] of Object.entries(parsed)) {
          if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") values[key] = value;
        }
        update((list) => {
          list[index].values = values;
        });
      } catch {
        editor.emit();
      }
    });
    card.appendChild(valuesInput);

    card.appendChild(
      ghostButton("×", m.inspector_remove_property(), () =>
        update((list) => {
          list.splice(index, 1);
        }),
      ),
    );
    box.appendChild(card);
  });

  const add = el("div", SECTION_ACTIONS);
  add.appendChild(
    ghostButton(m.inspector_add_property(), m.inspector_add_property_title(), () => {
      const firstText = keys.find(([, part]) => part.type === "text");
      const firstImage = keys.find(([, part]) => part.image !== undefined);
      const choice = (type: ComponentProperty["type"]): ComponentProperty => {
        const partNode = type === "text" || type === "size" ? firstText?.[1] : type === "image" ? firstImage?.[1] : master;
        if (type === "boolean") return { name: uniqueName("shown"), type, default: true };
        if (type === "size")
          return {
            name: uniqueName("size"),
            type,
            ...(firstText ? { part: firstText[0] } : {}),
            default: partNode?.fontSize ?? 16,
            options: ["small", "medium", "large"],
          };
        if (type === "color") return { name: uniqueName("color"), type, default: master.fill === "none" ? "#000000" : master.fill };
        if (type === "image") return { name: uniqueName("picture"), type, ...(firstImage ? { part: firstImage[0] } : {}), default: partNode?.image ?? "" };
        return { name: uniqueName("label"), type, ...(firstText ? { part: firstText[0] } : {}), default: partNode?.text ?? "" };
      };
      const nextType: ComponentProperty["type"] = firstText ? "text" : "color";
      editor.update((doc) => {
        const target = findNode(doc.root, master.id);
        if (!target) return;
        const list = [...(target.properties ?? [])];
        list.push(choice(nextType));
        target.properties = list;
      });
    }),
  );
  box.appendChild(add);
}

/** Controls for the property values of one copy. */
function renderCopyProperties(editor: Editor, container: HTMLElement, copy: DesignNode, master: DesignNode): void {
  const box = section(container, m.inspector_properties());
  const updateProps = (name: string, value: string | number | boolean | undefined, fallback: string | number | boolean | undefined): void => {
    editor.update((doc) => {
      const target = findNode(doc.root, copy.id);
      if (!target?.instance) return;
      const freshMaster = mastersOf(doc).get(target.instance);
      if (!freshMaster) return;
      const props = { ...(target.props ?? {}) };
      if (value === undefined || value === fallback) delete props[name];
      else props[name] = value;
      setInstanceProps(freshMaster, target, props);
    });
  };
  for (const property of master.properties ?? []) {
    const current = copy.props?.[property.name] ?? property.default;
    if (property.type === "boolean") {
      box.appendChild(checkboxField(property.name, Boolean(current), (value) => updateProps(property.name, value, property.default)));
    } else if (property.type === "color") {
      const row = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
      const label = el("div", "my-1.5 mx-0 text-muted text-sm leading-[1.45]");
      label.style.gridColumn = "1 / -1";
      label.style.margin = "0";
      label.textContent = property.name;
      row.appendChild(colorField(editor, typeof current === "string" ? current : "#000000", (value) => updateProps(property.name, value, property.default)));
      box.append(label, row);
    } else if (property.type === "size" && property.options && property.options.length > 0) {
      box.appendChild(
        labeledSelect(
          property.name,
          property.options.map((option) => [option, option] as [string, string]),
          String(current ?? property.options[0]),
          (value) => updateProps(property.name, value, property.default),
        ),
      );
    } else if (property.type === "size") {
      box.appendChild(
        numberField(property.name, typeof current === "number" ? current : Number(current ?? 16), (value) =>
          updateProps(property.name, value, property.default),
        ),
      );
    } else {
      const field = textField(
        property.name,
        current === undefined ? "" : String(current),
        (value) => updateProps(property.name, value, property.default),
        property.type === "image" ? m.inspector_image_name() : "",
      );
      box.appendChild(field);
    }
  }
}

/** Marks a frame inside a main version as a named slot. */
export function renderSlotInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  if (node.type !== "frame") return;
  let ancestor = findParent(editor.doc.root, node.id);
  let inMaster = false;
  while (ancestor) {
    if (ancestor.master) {
      inMaster = true;
      break;
    }
    ancestor = findParent(editor.doc.root, ancestor.id);
  }
  if (!inMaster && node.slot === undefined) return;
  const box = section(container, m.inspector_slot());
  if (inMaster) {
    box.appendChild(
      textField(
        m.inspector_slot_name(),
        node.slot ?? "",
        (value) =>
          updateSelected(editor, (target) => {
            const name = value.trim();
            if (name) target.slot = name;
            else delete target.slot;
          }),
        m.inspector_slot_example(),
      ),
    );
    const hint = el("p", "my-1.5 mx-0 text-muted text-sm leading-[1.45]");
    hint.textContent = m.inspector_slot_note();
    box.appendChild(hint);
  } else {
    const hint = el("p", "my-1.5 mx-0 text-muted text-sm leading-[1.45]");
    hint.textContent = m.inspector_slot_of({ name: node.slot! });
    box.appendChild(hint);
  }
}
