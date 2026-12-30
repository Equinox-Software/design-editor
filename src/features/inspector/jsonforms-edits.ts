// Changes to the JSONForms element a layer stands for. The drawing and the module of the design follow.

import type { DesignDoc, DesignNode, JsonFormsElement } from "../../core/design/model.ts";
import { findNode } from "../../core/design/tree.ts";
import type { Editor } from "../../core/editing/state.ts";
import { contentOf, type formContext } from "../../core/jsonforms/controls.ts";
import { type ChildType, newModulePart } from "../../core/jsonforms/element-types.ts";
import { drawElement } from "../../core/jsonforms/form-layout.ts";
import { createElementNode, resizeAncestors } from "../../core/jsonforms/nodes.ts";
import { refreshControlNode, refreshLabelNode } from "../../core/jsonforms/control-preview.ts";
import { adoptCanvasEdits, bindPage, redrawModuleElement, refreshUiModule } from "../../core/jsonforms/ui-module.ts";
import { m } from "../../paraglide/messages.js";

type FormContext = ReturnType<typeof formContext>;
export type Rule = NonNullable<JsonFormsElement["rule"]>;

const EFFECTS: readonly string[] = ["SHOW", "HIDE", "ENABLE", "DISABLE"] satisfies Rule["effect"][];

export const isModule = (doc: DesignDoc): boolean => doc.jsonforms?.module !== undefined;

const newElement = (type: string): JsonFormsElement => (type === "Control" ? { type, scope: "" } : { type });

/** The options somebody typed; fails with what is wrong with them. */
export function readOptions(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error(m.inspector_options_invalid());
  return value as Record<string, unknown>;
}

/** The rule somebody typed; fails with what is wrong with it. */
export function readRule(value: unknown): Rule {
  const rule = value as { effect?: unknown; condition?: { scope?: unknown; schema?: unknown } } | null;
  if (typeof rule?.effect !== "string" || !EFFECTS.includes(rule.effect)) throw new Error(m.inspector_rule_no_effect());
  if (typeof rule.condition?.scope !== "string") throw new Error(m.inspector_rule_no_scope({ key: "condition.scope" }));
  return { effect: rule.effect as Rule["effect"], condition: { scope: rule.condition.scope, schema: rule.condition.schema ?? {} } };
}

export function changeElement(editor: Editor, id: string, context: FormContext, change: (element: JsonFormsElement) => void): void {
  editor.update((doc) => {
    const target = findNode(doc.root, id);
    if (!target?.jsonforms) return;
    const wasControl = target.jsonforms.type === "Control";
    adoptCanvasEdits(doc);
    change(target.jsonforms);
    const isControl = target.jsonforms.type === "Control";
    if (wasControl && !isControl) target.children = [];
    refreshLabelNode(target, context.messages);
    if (isModule(doc)) {
      redrawModuleElement(target, context);
      resizeAncestors(doc, target.id);
      refreshUiModule(doc);
    } else if (isControl) refreshControlNode(target, context.dataSchema, context.messages);
  });
}

function bindInModule(doc: DesignDoc, target: DesignNode, type: string): void {
  adoptCanvasEdits(doc);
  if (type === "Category" && doc.root.includes(target)) bindPage(doc, target);
  else target.jsonforms = { type, label: target.name };
  refreshUiModule(doc);
}

/** Lets a layer stand for an element. */
export function bindElement(editor: Editor, id: string, { dataSchema, messages }: FormContext, type: string): void {
  editor.update((doc) => {
    const target = findNode(doc.root, id);
    if (!target) return;
    if (isModule(doc)) return bindInModule(doc, target, type);
    target.jsonforms = newElement(type);
    if (type === "Control") refreshControlNode(target, dataSchema, messages);
    else refreshLabelNode(target);
  });
}

export function unbindElement(editor: Editor, id: string): void {
  editor.update((doc) => {
    const target = findNode(doc.root, id);
    if (target) delete target.jsonforms;
  });
}

/** Adds an element to the layout that a layer stands for. */
export function addChild(editor: Editor, id: string, context: FormContext, type: ChildType): void {
  editor.update((doc) => {
    const layout = findNode(doc.root, id);
    if (!layout) return;
    const parent = contentOf(layout);
    const pad = parent.stack?.pad ?? 0;
    const child = isModule(doc)
      ? drawElement({ ...newElement(type), ...newModulePart(type) }, parent.w - pad * 2, context)
      : createElementNode(newElement(type), context.dataSchema);
    parent.children.push(Object.assign(child, { x: pad, y: pad }));
    resizeAncestors(doc, parent.id);
    refreshUiModule(doc);
  });
}
