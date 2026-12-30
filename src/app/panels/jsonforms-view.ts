// JSONForms: the schemas and messages of the form on the canvas, and importing them.
import { messagesToJson, messagesToProperties, parseMessagesJson } from "../../core/format/i18n.ts";
import type { JsonFormsElement } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { DATA_SCHEMA_VALUES, uiSchemaValues } from "../../core/jsonforms/controls.ts";
import {
  exportJsonForms,
  exportJsonFormsBundle,
  type JsonFormsBundle,
  parseDataSchema,
  parseUiSchema,
  readJsonFormsBundle,
} from "../../core/jsonforms/bundle.ts";
import { importJsonForms } from "../../core/jsonforms/nodes.ts";
import { createCodeField } from "../../features/code/code-field.ts";
import { alertBox, levelIcon, say } from "../../ui/alert.ts";
import { errorMessage } from "../../shared/text.ts";
import { downloadText } from "../files/downloads.ts";
import { $ } from "../base/page.ts";
import { toast } from "../base/toast.ts";
import type { View } from "../shell/views.ts";
import { m } from "../base/i18n.ts";
import { checkJson, formatJson } from "../../exchange/code/json-text.ts";
import { suggestJson } from "../../exchange/code/suggestions.ts";
import { jsonformsIssues } from "../../core/jsonforms/form-checks.ts";

const pretty = (value: unknown): string => JSON.stringify(value, null, 2);
const fileSlug = (name: string | undefined): string => (name || "form").replace(/[^\w.-]+/g, "-");

/** Says where JSON is broken; the browser's own message only counts characters. */
function requireJson(text: string): void {
  const problem = text.trim() && checkJson(text).find(({ severity }) => severity === "error");
  if (problem) throw new SyntaxError(m.app_form_line({ line: problem.line, message: problem.message }));
}

export function createJsonFormsView(editor: Editor, showCanvas: () => void): View {
  const jfDataInput = createCodeField($<HTMLTextAreaElement>("#jf-data-input"), {
    language: "json",
    check: checkJson,
    format: formatJson,
    suggest: (text, caret) => suggestJson(text, caret, DATA_SCHEMA_VALUES),
  });
  const jfUiInput = createCodeField($<HTMLTextAreaElement>("#jf-ui-input"), {
    language: "json",
    check: checkJson,
    format: formatJson,
    suggest: (text, caret) => suggestJson(text, caret, uiSchemaValues(jfDataInput.value)),
  });
  const jfMessagesInput = createCodeField($<HTMLTextAreaElement>("#jf-messages-input"), { language: "json", check: checkJson, format: formatJson });
  const jfIssues = $("#jf-issues");
  const jfStatus = $("#jf-status");
  const jfError = $("#jf-error");

  function showIssues(issues: ReturnType<typeof jsonformsIssues>): void {
    jfIssues.replaceChildren();
    if (issues.length === 0) {
      jfIssues.appendChild(alertBox("success", m.app_form_no_issues()));
      return;
    }
    for (const issue of issues) {
      const row = document.createElement("div");
      row.className = `jf-issue flex items-start gap-1.75 text-sm leading-[1.4] ${issue.severity}`;
      const message = document.createElement("span");
      message.textContent = issue.message;
      row.append(levelIcon(issue.severity), message);
      if (issue.path) {
        const path = document.createElement("span");
        path.className = "text-muted font-mono text-xs";
        path.textContent = issue.path;
        row.appendChild(path);
      }
      jfIssues.appendChild(row);
    }
  }

  /** A whole module or bundle pasted as the UI schema brings its data schema along. */
  function readUiSchema(): JsonFormsBundle {
    const value = JSON.parse(jfUiInput.value) as unknown;
    const isBundle = value !== null && typeof value === "object" && !("type" in value);
    return (isBundle && readJsonFormsBundle(value)) || { uiSchema: parseUiSchema(jfUiInput.value) };
  }

  function readSchemas(): { ui: JsonFormsElement | null; data: unknown; messages: Record<string, string>; formatVersion?: number } {
    let data: unknown;
    try {
      requireJson(jfDataInput.value);
      data = parseDataSchema(jfDataInput.value);
    } catch (error) {
      throw new Error(m.app_form_in_data({ error: errorMessage(error) }), { cause: error });
    }
    let ui: JsonFormsElement | null = null;
    let formatVersion = editor.doc.jsonforms?.module?.formatVersion;
    if (jfUiInput.value.trim()) {
      try {
        requireJson(jfUiInput.value);
        const bundle = readUiSchema();
        ui = bundle.uiSchema;
        data = bundle.dataSchema ?? data;
        formatVersion = bundle.formatVersion ?? formatVersion;
      } catch (error) {
        throw new Error(m.app_form_in_ui({ error: errorMessage(error) }), { cause: error });
      }
    }
    let messages: Record<string, string> = {};
    if (jfMessagesInput.value.trim()) {
      try {
        requireJson(jfMessagesInput.value);
        messages = parseMessagesJson(jfMessagesInput.value);
      } catch (error) {
        throw new Error(m.app_form_in_messages({ error: errorMessage(error) }), { cause: error });
      }
    }
    return { ui, data, messages, formatVersion };
  }

  function updateJsonFormsStatus(): void {
    say(jfError, "");
    try {
      const { ui, data } = readSchemas();
      const issues = jsonformsIssues(ui, data);
      showIssues(issues);
      jfStatus.textContent = "";
    } catch (error) {
      // The field itself shows where its JSON is broken.
      const isBroken = error instanceof Error && error.cause instanceof SyntaxError;
      say(jfError, isBroken ? "" : errorMessage(error), "error");
      jfIssues.replaceChildren();
      jfStatus.textContent = isBroken ? m.app_form_invalid_json() : "";
    }
  }

  /** Fills the fields from the canvas: its data schema, the exported UI schema and its messages. */
  const showJsonForms = (): void => {
    const { dataSchema, messages } = editor.doc.jsonforms ?? {};
    const ui = exportJsonForms(editor.doc);
    jfDataInput.value = dataSchema === undefined ? "" : pretty(dataSchema);
    jfUiInput.value = ui ? pretty(ui) : "";
    jfMessagesInput.value = messages && Object.keys(messages).length > 0 ? pretty(messages) : "";
    updateJsonFormsStatus();
  };

  for (const field of [jfDataInput, jfUiInput, jfMessagesInput]) field.element.addEventListener("input", updateJsonFormsStatus);

  $<HTMLButtonElement>("#jf-import").addEventListener("click", () => {
    try {
      const { ui, data, messages, formatVersion } = readSchemas();
      if (!ui) throw new Error(m.app_form_paste_first());
      editor.replaceDoc(importJsonForms(ui, data, editor.doc.name || "JSONForms", messages, formatVersion), { label: m.app_form_step() });
      showCanvas();
      toast(m.app_form_imported(), "success");
    } catch (error) {
      say(jfError, errorMessage(error), "error");
    }
  });

  $<HTMLButtonElement>("#jf-export").addEventListener("click", () => {
    if (!exportJsonForms(editor.doc)) {
      say(jfError, m.app_form_nothing_bound(), "info");
      return;
    }
    showJsonForms();
    toast(m.app_form_exported(), "success");
  });

  const download = (button: string, ending: string, content: () => unknown): void => {
    $<HTMLButtonElement>(button).addEventListener("click", () => {
      const value = content();
      if (value) downloadText(`${fileSlug(editor.doc.name)}.${ending}`, `${pretty(value)}\n`);
      else say(jfError, m.app_form_nothing_bound(), "info");
    });
  };
  download("#jf-download", "ui.json", () => exportJsonForms(editor.doc));
  download("#jf-download-bundle", "jsonforms.json", () => exportJsonFormsBundle(editor.doc));

  const downloadMessages = (button: string, ending: string, write: typeof messagesToJson, type: string): void => {
    $<HTMLButtonElement>(button).addEventListener("click", () => {
      const messages = editor.doc.jsonforms?.messages ?? {};
      const isEmpty = Object.keys(messages).length === 0;
      say(jfError, isEmpty ? m.app_form_no_messages() : "", "info");
      if (!isEmpty) downloadText(`${fileSlug(editor.doc.name)}.messages.${ending}`, write(messages), type);
    });
  };
  downloadMessages("#jf-download-messages-json", "json", messagesToJson, "application/json");
  downloadMessages("#jf-download-messages-properties", "properties", messagesToProperties, "text/plain");

  return { id: "jsonforms", panel: $("#jsonforms-panel"), show: showJsonForms };
}
