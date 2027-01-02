// `slate export`: the theme of a design, or its screens, as code for the web.

import { CODE_FORMATS, exportCode, isCodeFormat } from "../src/exchange/web/export-code.ts";
import { type Command, loadDesign, writeOutput } from "./command.ts";
import { parseOptions } from "./options.ts";

export const exportCommand: Command = {
  usage: `  slate export <file.slate> --as ${CODE_FORMATS.join("|")}
               [--screen NAME] [--state NAME] [--out FILE]`,
  async run(args, shell) {
    const { files, values } = parseOptions(args);
    if (files.length === 0) throw new Error("export needs a .slate file");
    const format = values.get("as");
    if (!isCodeFormat(format)) throw new Error(`--as must be one of ${CODE_FORMATS.join(", ")}`);
    const { text } = exportCode(await loadDesign(shell, files[0]), format, { screen: values.get("screen"), state: values.get("state") });
    await writeOutput(shell, values.get("out"), text);
    return 0;
  },
};
