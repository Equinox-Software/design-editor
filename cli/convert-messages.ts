// Converts message files between JSON and Java properties.

import { type Messages, messagesToJson, messagesToProperties, parseMessagesJson, parseProperties } from "../src/core/format/i18n.ts";
import { type Shell, writeOutput } from "./command.ts";
import type { Options } from "./options.ts";

const JSON_NAMES = ["json", "messages-json", "messages.json"];
const PROPERTIES_NAMES = ["properties", "messages-properties", "messages.properties"];

export const isPropertiesFile = (path: string): boolean => /\.properties$/i.test(path);

export const parseMessages = (path: string, text: string): Messages => (isPropertiesFile(path) ? parseProperties(text) : parseMessagesJson(text));

/** With `isStrict`, a format that is neither of the two is an error instead of properties. */
export async function convertMessages(shell: Shell, input: string, text: string, { values }: Options, isStrict = false): Promise<void> {
  const messages = parseMessages(input, text);
  const target = values.get("to")?.trim().toLowerCase() ?? (isPropertiesFile(input) ? "json" : "properties");
  const isJson = JSON_NAMES.includes(target);
  if (isStrict && !isJson && !PROPERTIES_NAMES.includes(target)) throw new Error(`messages convert to json or properties; got "${values.get("to")}"`);
  await writeOutput(shell, values.get("out"), isJson ? messagesToJson(messages) : messagesToProperties(messages));
}
