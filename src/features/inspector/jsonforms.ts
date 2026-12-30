// The JSONForms element the selected layer stands for: type, scope, label, options and rule.

import type { DesignNode, JsonFormsElement } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { controlInfo, formContext, isLayoutElement } from "../../core/jsonforms/controls.ts";
import { type ChildType, childTypes, elementTypesFor, MODULE_TYPES } from "../../core/jsonforms/element-types.ts";
import { propertyScopes } from "../../core/jsonforms/schema.ts";
import { m } from "../../paraglide/messages.js";
import { FIELD } from "../../ui/classes.ts";
import { button, el } from "../../ui/dom.ts";
import { fieldPair, selectField, suggest, textField } from "../../ui/fields.ts";
import { showGlyph } from "../../ui/glyphs.ts";
import { section } from "../../ui/section.ts";
import { addChild, bindElement, changeElement, isModule, readOptions, readRule, unbindElement } from "./jsonforms-edits.ts";

const ADD_LABELS: Record<ChildType, () => string> = {
  Control: m.inspector_add_field,
  HorizontalLayout: m.inspector_add_row,
  VerticalLayout: m.inspector_add_column,
  Group: m.inspector_add_group,
  Label: m.inspector_add_label,
  Button: m.inspector_add_button,
  Modal: m.inspector_add_dialog,
};

const BUTTON = "btn btn-outline btn-sm";

type Change = (change: (element: JsonFormsElement) => void) => void;

const hasLabel = ({ type }: JsonFormsElement): boolean =>
  type === "Control" || type === "Group" || type === "Category" || type === "Label" || MODULE_TYPES.includes(type);

const note = (text: string): HTMLElement => el("div", "text-xs text-muted pt-0.5 pb-1 px-px", text);

/** Edits a JSON value, which is undefined when the field is empty. What is wrong with it shows below. */
function jsonField(label: string, value: unknown, commit: (value: unknown) => void, placeholder: string): HTMLElement {
  const field = el("label", FIELD);
  const input = el("input");
  Object.assign(input, { value: value ? JSON.stringify(value) : "", placeholder, spellcheck: false });
  const error = el("span", "basis-full text-xs text-error");
  input.addEventListener("change", () => {
    error.textContent = "";
    try {
      commit(input.value.trim() === "" ? undefined : JSON.parse(input.value));
    } catch (cause) {
      error.textContent = cause instanceof Error ? cause.message : m.inspector_invalid_json();
    }
  });
  field.append(el("span", "", label), input, error);
  return field;
}

/** The types a layer can stand for; an element keeps one that does not fit the layer. */
function typeField(node: DesignNode, inModule: boolean, onChange: (type: string) => void): HTMLElement {
  const types = elementTypesFor(node, inModule);
  const current = node.jsonforms?.type ?? types[0];
  if (!types.includes(current)) types.push(current);
  return fieldPair(
    selectField(
      m.inspector_element_type(),
      types.map((type) => [type, type]),
      current,
      onChange,
    ),
  );
}

function scopeField({ scope }: JsonFormsElement, dataSchema: unknown, change: Change): HTMLElement {
  const commit = (value: string): void =>
    change((target) => {
      if (value.trim()) target.scope = value.trim();
      else delete target.scope;
    });
  const field = textField(m.inspector_scope(), typeof scope === "string" ? scope : "", commit, "#/properties/query");
  const scopes = dataSchema === undefined ? [] : propertyScopes(dataSchema);
  return scopes.length > 0 ? suggest(field, "jf-scope-options", scopes) : field;
}

function controlNote(...args: Parameters<typeof controlInfo>): HTMLElement {
  const { mui, required, choices } = controlInfo(...args);
  const facts = [mui, required ? m.inspector_required() : "", choices.length > 0 ? m.inspector_choices({ count: choices.length }) : ""];
  return note(facts.filter(Boolean).join(" · "));
}

function labelField(element: JsonFormsElement, change: Change): HTMLElement {
  if (element.type === "Label") {
    return textField(m.inspector_text(), String(element.text ?? ""), (value) => change((target) => void (target.text = value)));
  }
  return textField(m.inspector_label(), typeof element.label === "string" ? element.label : "", (value) =>
    change((target) => {
      if (value.trim()) target.label = value;
      else delete target.label;
    }),
  );
}

const optionsField = ({ options }: JsonFormsElement, change: Change): HTMLElement =>
  jsonField(
    m.inspector_options(),
    options,
    (value) =>
      change((target) => {
        if (value === undefined) delete target.options;
        else target.options = readOptions(value);
      }),
    '{"placeholder":"Search"}',
  );

const ruleField = ({ rule }: JsonFormsElement, change: Change): HTMLElement =>
  jsonField(
    m.inspector_rule(),
    rule,
    (value) =>
      change((target) => {
        if (value === undefined) delete target.rule;
        else target.rule = readRule(value);
      }),
    '{"effect":"SHOW","condition":{"scope":"#/properties/x","schema":{}}}',
  );

function addButtons(inModule: boolean, add: (type: ChildType) => void): HTMLElement {
  const row = el("div", "grid gap-1.5 grid-cols-[1fr_1fr_1fr]");
  row.append(...childTypes(inModule).map((type) => button(BUTTON, ADD_LABELS[type](), () => add(type))));
  return row;
}

function removeButton(remove: () => void): HTMLElement {
  const node = button(BUTTON, "", remove);
  showGlyph(node, "unlink", m.inspector_remove_binding());
  return node;
}

function setType(element: JsonFormsElement, type: string): void {
  element.type = type;
  if (type === "Control" && typeof element.scope !== "string") element.scope = "";
}

export function renderJsonFormsInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const element = node.jsonforms;
  const box = section(container, "JSONForms", { open: element !== undefined, hint: element?.type });
  const context = formContext(editor.doc, node.id);
  const inModule = isModule(editor.doc);

  if (!element) {
    box.append(
      typeField(node, inModule, (type) => bindElement(editor, node.id, context, type)),
      note(m.inspector_element_note()),
    );
    return;
  }

  const change: Change = (apply) => changeElement(editor, node.id, context, apply);
  box.append(typeField(node, inModule, (type) => change((target) => setType(target, type))));
  if (element.type === "Control") {
    box.append(scopeField(element, context.dataSchema, change), controlNote(element, context.dataSchema, context.messages));
  }
  if (hasLabel(element)) box.append(labelField(element, change));
  box.append(optionsField(element, change), ruleField(element, change));
  if (isLayoutElement(element)) box.append(addButtons(inModule, (type) => addChild(editor, node.id, context, type)));
  box.append(removeButton(() => unbindElement(editor, node.id)));
}
