// The `slate` command line interface for CI and shell-based agent loops.
// Pure modules in, files or stdout out - no browser, no server.

import { errorMessage } from "../src/shared/text.ts";
import { check } from "./check.ts";
import type { Command, Shell } from "./command.ts";
import { convert } from "./convert.ts";
import { diff } from "./diff.ts";
import { exportCommand } from "./export.ts";
import { flow } from "./flow.ts";
import { fmt } from "./fmt.ts";
import { render } from "./render.ts";
import { requirements } from "./requirements.ts";

const COMMANDS = new Map<string, Command>(Object.entries({ fmt, check, render, export: exportCommand, flow, requirements, diff, convert }));

const HELP = `slate - design editor command line

Usage:
${[...COMMANDS.values()].map(({ usage }) => usage).join("\n")}

All commands exit non-zero on failure; check exits 1 for findings as configured.
`;

export interface CliIo {
  out?: Shell["print"];
  err?: Shell["warn"];
  cwd?: string;
}

const toStdout: Shell["print"] = (data) => void process.stdout.write(data);
const toStderr: Shell["warn"] = (text) => void process.stderr.write(text);

export async function runCli(args: string[], { out = toStdout, err = toStderr, cwd = process.cwd() }: CliIo = {}): Promise<number> {
  const shell: Shell = { cwd, print: out, warn: err };
  const [name, ...rest] = args;
  try {
    if (name === undefined || ["help", "--help", "-h"].includes(name)) {
      await shell.print(HELP);
      return 0;
    }
    const command = COMMANDS.get(name);
    if (!command) throw new Error(`unknown command "${name}" - run with --help`);
    return await command.run(rest, shell);
  } catch (error) {
    await shell.warn(`Error: ${errorMessage(error)}\n`);
    return 1;
  }
}
