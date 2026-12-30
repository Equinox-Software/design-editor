// `slate check`: the design checks, for CI.

import { designChecks } from "../src/core/checks/checks.ts";
import { type Command, loadDesign } from "./command.ts";
import { parseOptions } from "./options.ts";
import { formatChecks, summarizeChecks } from "../src/core/checks/findings.ts";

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
      await shell.print(`${formatChecks(findings, { ids: true })}\n`);
    }
    if (isJson) await shell.print(`${JSON.stringify(files.length === 1 ? results[0].findings : results, null, 2)}\n`);
    const { errors, warnings } = summarizeChecks(results.flatMap(({ findings }) => findings));
    return errors > 0 || (flags.has("strict") && warnings > 0) ? 1 : 0;
  },
};
