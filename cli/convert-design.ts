// Turns a design into a form or into the texts of an app.

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { DesignDoc } from "../src/core/design/model.ts";
import { exportI18n } from "../src/core/editing/edit.ts";
import { exportJsonForms, exportJsonFormsBundle } from "../src/core/jsonforms/bundle.ts";
import { messageFiles } from "../src/core/texts/translations.ts";
import { loadDesign, pathIn, type Shell, writeOutput } from "./command.ts";
import type { Options } from "./options.ts";

function formJson(form: object | null): string {
  if (!form) throw new Error("no layer in the design is bound to JSONForms");
  return `${JSON.stringify(form, null, 2)}\n`;
}

/** Formats that are one text, with every name they go by. */
const TEXTS: Array<{ names: string[]; write: (doc: DesignDoc, language: string | undefined) => string }> = [
  { names: ["jsonforms", "bundle", "json"], write: (doc) => formJson(exportJsonFormsBundle(doc)) },
  { names: ["ui", "ui-schema", "uischema"], write: (doc) => formJson(exportJsonForms(doc)) },
  { names: ["messages-json", "messages.json", "i18n-json", "intl"], write: (doc, language) => exportI18n(doc, "json", language) },
  {
    names: ["messages-properties", "messages.properties", "i18n-properties", "properties"],
    write: (doc, language) => exportI18n(doc, "properties", language),
  },
];

async function writeMessageFiles(shell: Shell, doc: DesignDoc, target: "react" | "tabris", { values }: Options): Promise<void> {
  const out = values.get("out");
  if (!out || out === "-") throw new Error(`--to ${target} writes several files, so it needs --out FOLDER`);
  const folder = pathIn(shell, out);
  const files = messageFiles(doc, target, { javaPackage: values.get("package") });
  await mkdir(folder, { recursive: true });
  for (const file of files) await writeFile(join(folder, file.name), file.text, "utf8");
  await shell.print(`Wrote ${files.map((file) => file.name).join(", ")}\n`);
}

export async function convertDesign(shell: Shell, input: string, options: Options): Promise<void> {
  const { values } = options;
  const doc = await loadDesign(shell, input);
  const target = values.get("to")?.trim().toLowerCase() ?? "jsonforms";
  if (target === "react" || target === "tabris") return writeMessageFiles(shell, doc, target, options);
  const format = TEXTS.find(({ names }) => names.includes(target));
  if (!format)
    throw new Error(`cannot convert a .slate design to "${values.get("to")}" - use jsonforms, ui, messages-json, messages-properties, react or tabris`);
  return writeOutput(shell, values.get("out"), format.write(doc, values.get("language")));
}
