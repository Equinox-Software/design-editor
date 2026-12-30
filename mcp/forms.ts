// Tools for JSONForms.

import { serializeDesign } from "../src/core/format/serialize.ts";
import type { DesignDoc, JsonFormsElement } from "../src/core/design/model.ts";
import { exportJsonForms, exportJsonFormsBundle, jsonformsIssues } from "../src/core/jsonforms/bundle.ts";
import { importJsonForms } from "../src/core/jsonforms/nodes.ts";
import { formArgs } from "./args.ts";

function countElements(element: JsonFormsElement): { elements: number; controls: number } {
  const children = Array.isArray(element.elements) ? (element.elements as JsonFormsElement[]) : [];
  let elements = 1;
  let controls = element.type === "Control" ? 1 : 0;
  for (const child of children) {
    const count = countElements(child);
    elements += count.elements;
    controls += count.controls;
  }
  return { elements, controls };
}

function issueLines(ui: JsonFormsElement, data: unknown): string[] {
  const issues = jsonformsIssues(ui, data);
  if (issues.length === 0) return ["no issues"];
  return issues.map((issue) => `${issue.severity.toUpperCase()} ${issue.message}${issue.path ? ` (${issue.path})` : ""}`);
}

export function importForm(uiSchema: unknown, dataSchema?: unknown, name?: string): string {
  const { uiSchema: ui, dataSchema: data, messages, formatVersion } = formArgs(uiSchema, dataSchema);
  const doc = importJsonForms(ui, data, name || "JSONForms", messages, formatVersion);
  const count = countElements(ui);
  return [`imported ${count.elements} element(s), ${count.controls} control(s)`, ...issueLines(ui, data), "", serializeDesign(doc)].join("\n");
}

export function exportForm(doc: DesignDoc): string {
  const ui = exportJsonForms(doc);
  if (!ui) throw new Error("no layer in the design is bound to JSONForms - bind one in the editor or import a ui schema first");
  const count = countElements(ui);
  return [
    `exported ${count.elements} element(s), ${count.controls} control(s)`,
    ...issueLines(ui, doc.jsonforms?.dataSchema),
    "",
    JSON.stringify(doc.jsonforms?.module ? exportJsonFormsBundle(doc) : ui, null, 2),
  ].join("\n");
}

export function checkForm(uiSchema: unknown, dataSchema?: unknown): string {
  const { uiSchema: ui, dataSchema: data } = formArgs(uiSchema, dataSchema);
  return issueLines(ui, data).join("\n");
}
