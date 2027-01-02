// Tools for JSONForms.

import { serializeDesign } from "../src/core/format/serialize.ts";
import type { DesignDoc, JsonFormsElement } from "../src/core/design/model.ts";
import { exportJsonForms, exportJsonFormsBundle } from "../src/core/jsonforms/bundle.ts";
import { importJsonForms } from "../src/core/jsonforms/nodes.ts";
import { formArgs, optionalText } from "./args.ts";
import { loadDesign } from "./design-source.ts";
import { DESIGN_INPUT, type Tool } from "./tool.ts";
import { jsonformsIssues } from "../src/core/jsonforms/form-checks.ts";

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
  const { uiSchema: ui, dataSchema: data, messages, formatVersion, envelope } = formArgs(uiSchema, dataSchema);
  const doc = importJsonForms(ui, data, name || "JSONForms", messages, formatVersion, envelope);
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

function checkForm(uiSchema: unknown, dataSchema?: unknown): string {
  const { uiSchema: ui, dataSchema: data } = formArgs(uiSchema, dataSchema);
  return issueLines(ui, data).join("\n");
}

export const formTools: Tool[] = [
  {
    name: "form_import",
    description:
      "Turn a JSONForms ui schema into a .slate design: layouts become stacks, controls become previews. A server-driven module (a Categorization with the option variant navigation) becomes one linked screen per page.",
    shorter: "Write it to a file with `slate convert <form.json> --out <file.slate>`.",
    isWhole: true,
    inputSchema: {
      type: "object",
      properties: {
        uiSchema: {
          type: "object",
          description: "One element, an array, or a whole { formatVersion, schema, uischema } module.",
        },
        dataSchema: { type: "object", description: "JSON schema of the form data." },
        name: { type: "string" },
      },
      required: ["uiSchema"],
    },
    run: async (args) => importForm(args.uiSchema, args.dataSchema, optionalText(args.name)),
  },
  {
    name: "form_export",
    description: "The JSONForms ui schema of a design, checked against its data schema. Unbound layers are left out. A server-driven module comes back whole.",
    shorter: "Write it to a file with `slate convert <file> --to jsonforms --out <file>`.",
    isWhole: true,
    inputSchema: { type: "object", properties: { ...DESIGN_INPUT } },
    run: async (args) => exportForm(await loadDesign(args)),
  },
  {
    name: "form_check",
    description:
      "Problems of a JSONForms ui schema: unknown or missing scopes, double bindings, required properties without a control, empty layouts, rules that do not resolve, routes without a page.",
    inputSchema: {
      type: "object",
      properties: {
        uiSchema: { type: "object" },
        dataSchema: { type: "object" },
      },
      required: ["uiSchema"],
    },
    run: async (args) => checkForm(args.uiSchema, args.dataSchema),
  },
];
