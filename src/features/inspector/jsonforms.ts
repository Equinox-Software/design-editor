// The JSONForms element the selected layer stands for.

import { controlInfo, formContext, isLayoutElement } from "../../core/jsonforms/controls.ts";
import { createElementNode, refreshControlNode, refreshLabelNode, resizeAncestors } from "../../core/jsonforms/nodes.ts";
import { propertyScopes } from "../../core/jsonforms/schema.ts";
import { type DesignNode, findNode, type JsonFormsElement } from "../../core/model.ts";
import type { Editor } from "../../core/state.ts";
import { el } from "../../ui/dom.ts";
import { section, selectField, textField } from "../../ui/fields.ts";
import { showGlyph } from "../../ui/glyphs.ts";

const JF_TYPES = ["Control", "VerticalLayout", "HorizontalLayout", "Group", "Categorization", "Category", "Label"];

/** An input that edits a JSON value; parse/validation errors show inline. */
function jsonField(label: string, value: string, onCommit: (value: unknown) => void, placeholder = ""): HTMLElement {
  const wrap = el("label", "field");
  const span = el("span");
  span.textContent = label;
  const input = document.createElement("input");
  input.value = value;
  input.placeholder = placeholder;
  input.spellcheck = false;
  const error = el("span", "field-error");
  input.addEventListener("change", () => {
    error.textContent = "";
    try {
      const parsed = input.value.trim() === "" ? undefined : (JSON.parse(input.value) as unknown);
      onCommit(parsed);
    } catch (cause) {
      error.textContent = cause instanceof Error ? cause.message : "invalid JSON";
    }
  });
  wrap.append(span, input, error);
  return wrap;
}

/** Binding editor for the selected layer: type, scope, label, options, rule. */
export function renderJsonFormsInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const box = section(container, "JSONForms", { open: node.jsonforms !== undefined, hint: node.jsonforms?.type });
  const { dataSchema, messages } = formContext(editor.doc, node.id);
  const meta = node.jsonforms;

  const apply = (mutate: (target: JsonFormsElement) => void): void => {
    editor.update((doc) => {
      const target = findNode(doc.root, node.id);
      if (!target?.jsonforms) return;
      const wasControl = target.jsonforms.type === "Control";
      mutate(target.jsonforms);
      if (target.jsonforms.type !== "Control" && wasControl) target.children = [];
      refreshLabelNode(target, messages);
      if (target.jsonforms.type === "Control") refreshControlNode(target, dataSchema, messages);
    });
  };

  const allowed = node.type === "text" ? ["Label"] : JF_TYPES.filter((type) => type !== "Label");
  if (meta && !allowed.includes(meta.type)) allowed.push(meta.type);

  if (!meta) {
    const row = el("div", "insp-row");
    row.appendChild(
      selectField(
        "Element type",
        allowed.map((type) => [type, type] as [string, string]),
        allowed[0],
        (value) => {
          editor.update((doc) => {
            const target = findNode(doc.root, node.id);
            if (!target) return;
            target.jsonforms = value === "Control" ? { type: "Control", scope: "" } : { type: value };
            if (value === "Control") refreshControlNode(target, dataSchema, messages);
            else refreshLabelNode(target);
          });
        },
      ),
    );
    box.appendChild(row);
    const note = el("div", "jf-insp-note");
    note.textContent = "Pick an element type to bind this layer.";
    box.appendChild(note);
    return;
  }

  const typeRow = el("div", "insp-row");
  typeRow.appendChild(
    selectField(
      "Element type",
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
      "Scope",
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
    const note = el("div", "jf-insp-note");
    note.textContent = `${info.mui}${info.required ? " · required" : ""}${info.choices.length > 0 ? ` · ${info.choices.length} choices` : ""}`;
    box.appendChild(note);
  }

  if (meta.type === "Control" || meta.type === "Group" || meta.type === "Category" || meta.type === "Label") {
    const value = meta.type === "Label" ? String(meta.text ?? "") : typeof meta.label === "string" ? meta.label : "";
    box.appendChild(
      textField(meta.type === "Label" ? "Text" : "Label", value, (next) =>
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
      "Options",
      meta.options ? JSON.stringify(meta.options) : "",
      (value) =>
        apply((target) => {
          if (value === undefined) delete target.options;
          else if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error("options must be a JSON object");
          else target.options = value as Record<string, unknown>;
        }),
      '{"placeholder":"Search"}',
    ),
  );

  box.appendChild(
    jsonField(
      "Rule",
      meta.rule ? JSON.stringify(meta.rule) : "",
      (value) =>
        apply((target) => {
          if (value === undefined) {
            delete target.rule;
            return;
          }
          const rule = value as { effect?: unknown; condition?: { scope?: unknown; schema?: unknown } };
          if (!rule || typeof rule !== "object" || typeof rule.effect !== "string" || !["SHOW", "HIDE", "ENABLE", "DISABLE"].includes(rule.effect)) {
            throw new Error("rule needs an effect: SHOW, HIDE, ENABLE or DISABLE");
          }
          if (!rule.condition || typeof rule.condition.scope !== "string") throw new Error("rule needs condition.scope");
          target.rule = {
            effect: rule.effect as "SHOW" | "HIDE" | "ENABLE" | "DISABLE",
            condition: { scope: rule.condition.scope, schema: rule.condition.schema ?? {} },
          };
        }),
      '{"effect":"SHOW","condition":{"scope":"#/properties/x","schema":{}}}',
    ),
  );

  if (isLayoutElement(meta)) {
    const palette = el("div", "insp-row three");
    const entries: Array<[string, string]> = [
      ["Control", "+ Field"],
      ["HorizontalLayout", "+ Row"],
      ["VerticalLayout", "+ Column"],
      ["Group", "+ Group"],
      ["Label", "+ Label"],
    ];
    for (const [type, label] of entries) {
      const button = el("button", "btn btn-outline btn-sm");
      button.type = "button";
      button.textContent = label;
      button.addEventListener("click", () => {
        editor.update((doc) => {
          const parent = findNode(doc.root, node.id);
          if (!parent) return;
          const child = createElementNode(type === "Control" ? { type: "Control", scope: "" } : { type }, dataSchema);
          child.x = parent.stack?.pad ?? 0;
          child.y = parent.stack?.pad ?? 0;
          parent.children.push(child);
          resizeAncestors(doc, parent.id);
        });
      });
      palette.appendChild(button);
    }
    box.appendChild(palette);
  }

  const remove = el("button", "btn btn-outline btn-sm");
  remove.type = "button";
  showGlyph(remove, "unlink", "Remove binding");
  remove.addEventListener("click", () => {
    editor.update((doc) => {
      const target = findNode(doc.root, node.id);
      if (target) delete target.jsonforms;
    });
  });
  box.appendChild(remove);
}
