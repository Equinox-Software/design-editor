// `slate convert`: between designs, JSONForms and message files.

import { looksLikeUiSchema, readJsonFormsBundle } from "../src/core/jsonforms/bundle.ts";
import { type Command, parseJson, readText } from "./command.ts";
import { convertDesign } from "./convert-design.ts";
import { convertForm } from "./convert-form.ts";
import { convertMessages, isPropertiesFile } from "./convert-messages.ts";
import { parseOptions } from "./options.ts";

export const convert: Command = {
  usage: `  slate convert <form.ui.json> [--data schema.json] [--messages messages.json]
               [--name NAME] [--to slate] [--out FILE]
  slate convert <design.slate> [--to jsonforms|ui|messages-json|messages-properties] [--language de] [--out FILE]
  slate convert <design.slate> --to react|tabris --out FOLDER [--package app.language]
  slate convert [messages] <messages.json|messages.properties> [--to json|properties] [--out FILE]`,
  async run(args, shell) {
    const kind = args[0] === "form" || args[0] === "messages" ? args[0] : null;
    const options = parseOptions(kind ? args.slice(1) : args);
    if (options.files.length === 0) throw new Error("convert needs an input file");
    const input = options.files[0];
    if (/\.slate$/i.test(input)) await convertDesign(shell, input, options);
    else {
      const text = await readText(shell, input);
      if (isPropertiesFile(input) || kind === "messages") await convertMessages(shell, input, text, options);
      else {
        const json = parseJson(input, text);
        if (kind === "form" || readJsonFormsBundle(json) !== null || looksLikeUiSchema(json)) await convertForm(shell, input, json, options);
        else await convertMessages(shell, input, text, options, true);
      }
    }
    return 0;
  },
};
