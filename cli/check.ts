// `slate check`: the design checks, for CI.

import { designChecks } from "../src/core/checks/checks.ts";
import { type Command, loadDesign } from "./command.ts";
import { parseOptions } from "./options.ts";
import { countText, findingLines, summarizeChecks } from "../src/core/checks/findings.ts";

export const check: Command = {
  usage: "  slate check <file.slate>... [--strict] [--json]",
  async run(args, shell) {
    const { files, flags } = parseOptions(args);
    if (files.length === 0) throw new Error("check needs at least one .slate file");
    const isJson = flags.has("json");
    const results: Array<{ file: string; findings: ReturnType<typeof designChecks> }> = [];
    for (const file of files) {
      const findings = designChecks(await loadDesign(shell, file));
      results.push({ file, findings });
      if (isJson) continue;
      if (files.length > 1) await shell.print(`${file}\n`);
      const lines = findings.flatMap((finding) => findingLines(finding, true));
      await shell.print(`${lines.length > 0 ? lines.join("\n") : "No problems found."}\n`);
    }
    const all = results.flatMap(({ findings }) => findings);
    const where = files.length > 1 ? ` in ${files.length} files` : "";
    await shell.print(isJson ? `${JSON.stringify(files.length === 1 ? all : results, null, 2)}\n` : `\n${countText(all)}${where}\n`);
    const { errors, warnings } = summarizeChecks(all);
    return errors > 0 || (flags.has("strict") && warnings > 0) ? 1 : 0;
  },
};
