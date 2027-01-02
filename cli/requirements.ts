// `slate requirements`: what of the requirements is designed, for CI.

import { coverageText, reportCoverage } from "../src/core/flow/coverage-report.ts";
import { assignPathIds } from "../mcp/design-source.ts";
import { trackedFor } from "../workspace/atlassian/tracked.ts";
import { type Command, loadDesign, pathIn } from "./command.ts";
import { parseOptions } from "./options.ts";

export const requirements: Command = {
  usage: "  slate requirements <file.slate> [--json] [--fail-open]",
  async run(args, shell) {
    const { files, flags } = parseOptions(args);
    if (files.length !== 1) throw new Error("requirements needs one .slate file");
    const doc = assignPathIds(await loadDesign(shell, files[0]));
    const report = reportCoverage(doc, await trackedFor(doc, pathIn(shell, files[0])));
    await shell.print(`${flags.has("json") ? JSON.stringify(report, null, 2) : coverageText(report)}\n`);
    return flags.has("fail-open") && report.designed < report.total ? 1 : 0;
  },
};
