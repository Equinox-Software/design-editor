// What a main version, a copy or a slot offers.

import { countOverrides, detachCopy, dissolveComponent, resetCopy, selectedCopy } from "../../canvas/component-actions.ts";
import { mastersOf, partKeys, setInstanceProps } from "../../core/instances.ts";
import { type ComponentProperty, type DesignNode, findNode, findParent, walkNodes } from "../../core/model.ts";
import type { Editor } from "../../core/state.ts";
import { el } from "../../ui/dom.ts";
import { checkboxField, colorField, ghostButton, labeledSelect, numberField, section, textField } from "../../ui/fields.ts";
import { updateSelected } from "./selection.ts";
import { glyphButton, type Glyph } from "../../ui/glyphs.ts";

/** What a main version or a copy can do; offered for the parts of a copy too. */
export function renderComponentInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const copy = selectedCopy(editor);
  if (!node.master && !copy) return;
  const target = section(container, "Component");
  const note = el("p", "insp-note");
  const actions = el("div", "insp-buttons");
  const button = (icon: Glyph, label: string, run: () => void, isDisabled = false): void => {
    const element = glyphButton("btn btn-outline btn-sm", icon, label, label, run);
    element.disabled = isDisabled;
    actions.appendChild(element);
  };
  if (copy) {
    const master = mastersOf(editor.doc).get(copy.instance!);
    const count = countOverrides(editor, copy);
    note.textContent = `Copy of ${copy.instance}${count > 0 ? `, ${count} ${count === 1 ? "layer" : "layers"} set differently` : ""}. Texts, colors and links can differ; the rest follows the main version.`;
    button("target", "Go to main version", () => {
      if (master) window.dispatchEvent(new CustomEvent("editor:jump", { detail: { id: master.id } }));
    });
    button("restore", "Reset changes", () => resetCopy(editor, copy.id), count === 0 && copy.w === master?.w && copy.h === master?.h);
    button("unlink", "Detach copy", () => detachCopy(editor, copy.id));
    target.append(note, actions);
    if (master?.properties?.length) renderCopyProperties(editor, container, copy, master);
    return;
  }

  target.appendChild(
    textField("Name", node.master!, (value) => {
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
  note.textContent = "Every change here is made in all copies as well.";
  button("detach", "Dissolve component", () => dissolveComponent(editor, node.master!));
  target.append(note, actions);
  renderMasterProperties(editor, container, node);
}

/** Named properties of a main version, with defaults and variant options. */
function renderMasterProperties(editor: Editor, container: HTMLElement, master: DesignNode): void {
  const box = section(container, "Properties");
  const hint = el("p", "insp-note");
  hint.textContent = "Copies can set these values without losing the link to the main version.";
  box.appendChild(hint);
  const properties = master.properties ?? [];
  const keys = [...partKeys(master)].map(([key, part]) => [key, part] as const);
  const partOptions: Array<[string, string]> = [
    ["", "(main layer)"],
    ...keys.map(([key, part]) => [key, part.slot ? `${key} · slot ${part.slot}` : key] as [string, string]),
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
    const card = el("div", "prop-card");
    const nameInput = el("input", "input input-xs");
    nameInput.type = "text";
    nameInput.value = property.name;
    nameInput.title = "Property name";
    nameInput.setAttribute("aria-label", "Property name");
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
    typeSelect.title = "Property type";
    typeSelect.setAttribute("aria-label", "Property type");
    for (const type of ["text", "image", "color", "boolean", "size"] as const) {
      const option = document.createElement("option");
      option.value = type;
      option.textContent = type;
      if (type === property.type) option.selected = true;
      typeSelect.appendChild(option);
    }
    typeSelect.addEventListener("change", () =>
      update((list) => {
        list[index].type = typeSelect.value as ComponentProperty["type"];
      }),
    );
    const partSelect = el("select", "select select-xs");
    partSelect.title = "Layer the property sets";
    partSelect.setAttribute("aria-label", "Property part");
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
      option.textContent = `${property.part} (missing)`;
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
    fieldInput.placeholder = "field (auto)";
    fieldInput.value = property.field ?? "";
    fieldInput.title = "Field on that layer";
    fieldInput.setAttribute("aria-label", "Property field");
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
        checkboxField("Default", property.default === true, (value) =>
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
      defaultInput.placeholder = "default";
      defaultInput.value = property.default === undefined ? "" : String(property.default);
      defaultInput.title = "Default value";
      defaultInput.setAttribute("aria-label", "Property default");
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
    optionsInput.placeholder = "options: small, medium, large";
    optionsInput.value = (property.options ?? []).join(", ");
    optionsInput.title = "Variant options, separated by commas";
    optionsInput.setAttribute("aria-label", "Property options");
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
    valuesInput.placeholder = 'values: {"small":12}';
    valuesInput.value = property.values ? JSON.stringify(property.values) : "";
    valuesInput.title = "Map options to layer values as JSON";
    valuesInput.setAttribute("aria-label", "Property values");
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
      ghostButton("×", "Remove property", () =>
        update((list) => {
          list.splice(index, 1);
        }),
      ),
    );
    box.appendChild(card);
  });

  const add = el("div", "insp-actions");
  add.appendChild(
    ghostButton("Add property", "Expose a value copies can set", () => {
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
  const box = section(container, "Properties");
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
      const row = el("div", "insp-row");
      const label = el("div", "insp-note");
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
        property.type === "image" ? "image name" : "",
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
  const box = section(container, "Slot");
  if (inMaster) {
    box.appendChild(
      textField(
        "Slot name",
        node.slot ?? "",
        (value) =>
          updateSelected(editor, (target) => {
            const name = value.trim();
            if (name) target.slot = name;
            else delete target.slot;
          }),
        "content",
      ),
    );
    const hint = el("p", "insp-note");
    hint.textContent = "Slot frames can be swapped for other content in copies.";
    box.appendChild(hint);
  } else {
    const hint = el("p", "insp-note");
    hint.textContent = `Slot "${node.slot}" from the main version.`;
    box.appendChild(hint);
  }
}
