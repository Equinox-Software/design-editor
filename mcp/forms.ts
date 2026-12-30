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
      "Turn a JSONForms ui schema (plus an optional data schema) into a .slate design: layouts become stack frames, controls become MUI-flavoured previews. Returns the design source and any issues. Use it to start a JSONForms design or to convert an existing ui schema - especially for MUI search forms. A server-driven module (a Categorization with the option variant navigation) becomes one linked screen per page.",
    inputSchema: {
      type: "object",
      properties: {
        uiSchema: {
          type: "object",
          description: "The JSONForms ui schema (one element or an array), or a whole { formatVersion, schema, uischema } module, as JSON or a JSON string.",
        },
        dataSchema: { type: "object", description: "Optional JSON schema of the form data - drives control inference and scope checks." },
        name: { type: "string", description: "Design name (default JSONForms)." },
      },
      required: ["uiSchema"],
    },
    run: async (args) => importForm(args.uiSchema, args.dataSchema, optionalText(args.name)),
  },
  {
    name: "form_export",
    description:
      "Export the JSONForms ui schema from a .slate design and check it against the design's data schema. Bound layers become elements in tree order; unbound decoration is skipped. A server-driven module comes back whole, as { formatVersion, schema, uischema }. Use it to hand a design back to a React JSONForms app.",
    inputSchema: { type: "object", properties: { ...DESIGN_INPUT } },
    run: async (args) => exportForm(await loadDesign(args)),
  },
  {
    name: "form_check",
    description:
      "Check a JSONForms ui schema against an optional data schema: unknown scopes, controls without a scope, duplicate bindings, required properties without a control, empty layouts, bad Categorization children and rule conditions that do not resolve. For server-driven modules also routes without a page, columns and placeholders without a field, and resources without a link.",
    inputSchema: {
      type: "object",
      properties: {
        uiSchema: { type: "object", description: "The ui schema, as JSON or a JSON string." },
        dataSchema: { type: "object", description: "Optional data schema for scope checks." },
      },
      required: ["uiSchema"],
    },
    run: async (args) => checkForm(args.uiSchema, args.dataSchema),
  },
];
