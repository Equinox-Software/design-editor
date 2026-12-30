// The JSONForms element the selected layer stands for.

import { contentOf, controlInfo, formContext, isLayoutElement } from "../../core/jsonforms/controls.ts";
import { type ChildType, childTypes, elementTypesFor, MODULE_TYPES, newModulePart } from "../../core/jsonforms/element-types.ts";
import { createElementNode, resizeAncestors } from "../../core/jsonforms/nodes.ts";
import { drawElement } from "../../core/jsonforms/form-layout.ts";
import { propertyScopes } from "../../core/jsonforms/schema.ts";
import { adoptCanvasEdits, bindPage, redrawModuleElement, refreshUiModule } from "../../core/jsonforms/ui-module.ts";
import type { DesignNode, JsonFormsElement } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { FIELD } from "../../ui/classes.ts";
import { el } from "../../ui/dom.ts";
import { section, selectField, textField } from "../../ui/fields.ts";
import { showGlyph } from "../../ui/glyphs.ts";
import { m } from "../../paraglide/messages.js";
import { findNode } from "../../core/design/tree.ts";
import { refreshControlNode, refreshLabelNode } from "../../core/jsonforms/control-preview.ts";

const ADD_LABELS: Record<ChildType, () => string> = {
  Control: m.inspector_add_field,
  HorizontalLayout: m.inspector_add_row,
  VerticalLayout: m.inspector_add_column,
  Group: m.inspector_add_group,
  Label: m.inspector_add_label,
  Button: m.inspector_add_button,
  Modal: m.inspector_add_dialog,
};

const EFFECTS = ["SHOW", "HIDE", "ENABLE", "DISABLE"];

/** An input that edits a JSON value; parse/validation errors show inline. */
function jsonField(label: string, value: string, onCommit: (value: unknown) => void, placeholder = ""): HTMLElement {
  const wrap = el("label", FIELD);
  const span = el("span");
  span.textContent = label;
  const input = document.createElement("input");
  input.value = value;
  input.placeholder = placeholder;
  input.spellcheck = false;
  const error = el("span", "basis-full text-xs text-error");
  input.addEventListener("change", () => {
    error.textContent = "";
    try {
      const parsed = input.value.trim() === "" ? undefined : (JSON.parse(input.value) as unknown);
      onCommit(parsed);
    } catch (cause) {
      error.textContent = cause instanceof Error ? cause.message : m.inspector_invalid_json();
    }
  });
  wrap.append(span, input, error);
  return wrap;
}

/** Binding editor for the selected layer: type, scope, label, options, rule. */
export function renderJsonFormsInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const box = section(container, "JSONForms", { open: node.jsonforms !== undefined, hint: node.jsonforms?.type });
  const context = formContext(editor.doc, node.id);
  const { dataSchema, messages } = context;
  const isModule = editor.doc.jsonforms?.module !== undefined;
  const meta = node.jsonforms;

  const apply = (mutate: (target: JsonFormsElement) => void): void => {
    editor.update((doc) => {
      const target = findNode(doc.root, node.id);
      if (!target?.jsonforms) return;
      const wasControl = target.jsonforms.type === "Control";
      adoptCanvasEdits(doc);
      mutate(target.jsonforms);
      if (target.jsonforms.type !== "Control" && wasControl) target.children = [];
      refreshLabelNode(target, messages);
      if (isModule) {
        redrawModuleElement(target, context);
        resizeAncestors(doc, target.id);
        refreshUiModule(doc);
      } else if (target.jsonforms.type === "Control") refreshControlNode(target, dataSchema, messages);
    });
  };

  const allowed = elementTypesFor(node, isModule);
  if (meta && !allowed.includes(meta.type)) allowed.push(meta.type);

  if (!meta) {
    const row = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
    row.appendChild(
      selectField(
        m.inspector_element_type(),
        allowed.map((type) => [type, type] as [string, string]),
        allowed[0],
        (value) => {
          editor.update((doc) => {
            const target = findNode(doc.root, node.id);
            if (!target) return;
            if (isModule) {
              adoptCanvasEdits(doc);
              if (value === "Category" && doc.root.includes(target)) bindPage(doc, target);
              else target.jsonforms = { type: value, label: target.name };
              refreshUiModule(doc);
              return;
            }
            target.jsonforms = value === "Control" ? { type: "Control", scope: "" } : { type: value };
            if (value === "Control") refreshControlNode(target, dataSchema, messages);
            else refreshLabelNode(target);
          });
        },
      ),
    );
    box.appendChild(row);
    const note = el("div", "text-xs text-muted pt-0.5 pb-1 px-px");
    note.textContent = m.inspector_element_note();
    box.appendChild(note);
    return;
  }

  const typeRow = el("div", "grid grid-cols-[1fr_1fr] gap-1.5");
  typeRow.appendChild(
    selectField(
      m.inspector_element_type(),
      allowed.map((type) => [type, type] as [string, string]),
      meta.type,
      (value) =>
        apply((target) => {
          target.type = value;
          if (value === "Control" && typeof target.scope !== "string") target.scope = "";
        }),
    ),
  );
  box.appendChild(typeRow);

  if (meta.type === "Control") {
    const scopeField = textField(
      m.inspector_scope(),
      typeof meta.scope === "string" ? meta.scope : "",
      (value) =>
        apply((target) => {
          if (value.trim()) target.scope = value.trim();
          else delete target.scope;
        }),
      "#/properties/query",
    );
    const scopes = dataSchema !== undefined ? propertyScopes(dataSchema) : [];
    if (scopes.length > 0) {
      const list = document.createElement("datalist");
      list.id = "jf-scope-options";
      for (const scope of scopes) {
        const option = document.createElement("option");
        option.value = scope;
        list.appendChild(option);
      }
      scopeField.querySelector("input")?.setAttribute("list", list.id);
      scopeField.appendChild(list);
    }
    box.appendChild(scopeField);

    const info = controlInfo(meta, dataSchema, messages);
    const note = el("div", "text-xs text-muted pt-0.5 pb-1 px-px");
    note.textContent = [
      info.mui,
      info.required ? m.inspector_required() : "",
      info.choices.length > 0 ? m.inspector_choices({ count: info.choices.length }) : "",
    ]
      .filter(Boolean)
      .join(" · ");
    box.appendChild(note);
  }

  if (meta.type === "Control" || meta.type === "Group" || meta.type === "Category" || meta.type === "Label" || MODULE_TYPES.includes(meta.type)) {
    const value = meta.type === "Label" ? String(meta.text ?? "") : typeof meta.label === "string" ? meta.label : "";
    box.appendChild(
      textField(meta.type === "Label" ? m.inspector_text() : m.inspector_label(), value, (next) =>
        apply((target) => {
          if (target.type === "Label") target.text = next;
          else if (next.trim()) target.label = next;
          else delete target.label;
        }),
      ),
    );
  }

  box.appendChild(
    jsonField(
      m.inspector_options(),
      meta.options ? JSON.stringify(meta.options) : "",
      (value) =>
        apply((target) => {
          if (value === undefined) delete target.options;
          else if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error(m.inspector_options_invalid());
          else target.options = value as Record<string, unknown>;
        }),
      '{"placeholder":"Search"}',
    ),
  );

  box.appendChild(
    jsonField(
      m.inspector_rule(),
      meta.rule ? JSON.stringify(meta.rule) : "",
      (value) =>
        apply((target) => {
          if (value === undefined) {
            delete target.rule;
            return;
          }
          const rule = value as { effect?: unknown; condition?: { scope?: unknown; schema?: unknown } };
          if (!rule || typeof rule !== "object" || typeof rule.effect !== "string" || !EFFECTS.includes(rule.effect)) {
            throw new Error(m.inspector_rule_no_effect());
          }
          if (!rule.condition || typeof rule.condition.scope !== "string") throw new Error(m.inspector_rule_no_scope({ key: "condition.scope" }));
          target.rule = {
            effect: rule.effect as "SHOW" | "HIDE" | "ENABLE" | "DISABLE",
            condition: { scope: rule.condition.scope, schema: rule.condition.schema ?? {} },
          };
        }),
      '{"effect":"SHOW","condition":{"scope":"#/properties/x","schema":{}}}',
    ),
  );

  if (isLayoutElement(meta)) {
    const palette = el("div", "three grid gap-1.5 grid-cols-[1fr_1fr_1fr]");
    for (const type of childTypes(isModule)) {
      const button = el("button", "btn btn-outline btn-sm");
      button.type = "button";
      button.textContent = ADD_LABELS[type]();
      button.addEventListener("click", () => {
        editor.update((doc) => {
          const layout = findNode(doc.root, node.id);
          if (!layout) return;
          const parent = contentOf(layout);
          const element: JsonFormsElement = type === "Control" ? { type: "Control", scope: "" } : { type };
          const child = isModule
            ? drawElement({ ...element, ...newModulePart(type) }, parent.w - (parent.stack?.pad ?? 0) * 2, context)
            : createElementNode(element, dataSchema);
          child.x = parent.stack?.pad ?? 0;
          child.y = parent.stack?.pad ?? 0;
          parent.children.push(child);
          resizeAncestors(doc, parent.id);
          refreshUiModule(doc);
        });
      });
      palette.appendChild(button);
    }
    box.appendChild(palette);
  }

  const remove = el("button", "btn btn-outline btn-sm");
  remove.type = "button";
  showGlyph(remove, "unlink", m.inspector_remove_binding());
  remove.addEventListener("click", () => {
    editor.update((doc) => {
      const target = findNode(doc.root, node.id);
      if (target) delete target.jsonforms;
    });
  });
  box.appendChild(remove);
}
