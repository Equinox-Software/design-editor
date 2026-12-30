// `slate fmt`: writes designs the way Slate does.

import { writeFile } from "node:fs/promises";
import { unknownLineTexts } from "../src/core/checks/unknown-line-checks.ts";
import { serializeDesign } from "../src/core/format/serialize.ts";
import { type Command, loadDesign, pathIn, readText } from "./command.ts";
import { parseOptions } from "./options.ts";

export const fmt: Command = {
  usage: "  slate fmt <file.slate> [--write] [--check]",
  async run(args, shell) {
    const { files, flags } = parseOptions(args);
    if (files.length === 0) throw new Error("fmt needs at least one .slate file");
    const isCheck = flags.has("check");
    const isWrite = flags.has("write");
    if (!isCheck && !isWrite && files.length > 1) throw new Error("pass --write to format several files, or name one file");
    let exitCode = 0;
    for (const path of files) {
      const text = await readText(shell, path);
      const doc = await loadDesign(shell, path);
      const formatted = serializeDesign(doc);
      for (const line of unknownLineTexts(doc)) await shell.warn(`${path}: ${line}\n`);
      if (isCheck) {
        if (formatted === text) continue;
        exitCode = 1;
        await shell.warn(`${path} is not formatted\n`);
      } else if (!isWrite) await shell.print(formatted);
      else if (formatted !== text) await writeFile(pathIn(shell, path), formatted, "utf8");
    }
    return exitCode;
  },
};
