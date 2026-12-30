// Turns a JSONForms form into a design.

import { basename } from "node:path";
import { serializeDesign } from "../src/core/format/serialize.ts";
import { parseDataSchema, readJsonFormsBundle } from "../src/core/jsonforms/bundle.ts";
import { importJsonForms } from "../src/core/jsonforms/nodes.ts";
import { parseJson, readText, type Shell, writeOutput } from "./command.ts";
import { parseMessages } from "./convert-messages.ts";
import type { Options } from "./options.ts";

async function readDataSchema(shell: Shell, path: string): Promise<unknown> {
  const schema = parseJson(path, await readText(shell, path));
  return typeof schema === "string" ? parseDataSchema(schema) : schema;
}

export async function convertForm(shell: Shell, input: string, json: unknown, { values }: Options): Promise<void> {
  const to = values.get("to");
  if (to?.trim() && !["slate", "design"].includes(to.trim().toLowerCase()))
    throw new Error(`a JSONForms input converts to .slate (use --to slate); got "${to}"`);
  const bundle = readJsonFormsBundle(json);
  if (!bundle) throw new Error(`"${input}" is not a JSONForms ui schema or bundle`);
  const dataPath = values.get("data");
  const messagesPath = values.get("messages");
  const dataSchema = dataPath === undefined ? bundle.dataSchema : await readDataSchema(shell, dataPath);
  const messages = messagesPath === undefined ? bundle.messages : parseMessages(messagesPath, await readText(shell, messagesPath));
  const name = values.get("name") ?? (basename(input).replace(/(?:\.ui)?\.json$/i, "") || "JSONForms");
  const doc = importJsonForms(bundle.uiSchema, dataSchema, name, messages, bundle.formatVersion, bundle.envelope);
  await writeOutput(shell, values.get("out"), serializeDesign(doc));
}
