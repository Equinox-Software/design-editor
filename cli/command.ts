// What a command of the command line gets, and the files it reads and writes.

import { readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import type { DesignDoc } from "../src/core/design/model.ts";
import { parseWithLibraries } from "../src/core/format/library.ts";
import { errorMessage } from "../src/shared/text.ts";
import { expandHome } from "../workspace/paths.ts";

export interface Shell {
  cwd: string;
  print(data: string | Uint8Array): void | Promise<void>;
  warn(text: string): void | Promise<void>;
}

export interface Command {
  /** Its lines of the help. */
  usage: string;
  /** Resolves to the exit code. */
  run(args: string[], shell: Shell): Promise<number>;
}

export const pathIn = (shell: Shell, path: string): string => resolve(shell.cwd, expandHome(path));

export async function readText(shell: Shell, path: string): Promise<string> {
  try {
    return await readFile(pathIn(shell, path), "utf8");
  } catch {
    throw new Error(`could not read "${path}"`);
  }
}

export function parseJson(path: string, text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`"${path}" is not valid JSON: ${errorMessage(error)}`, { cause: error });
  }
}

/** Reads a design together with the libraries beside it. */
export async function loadDesign(shell: Shell, path: string): Promise<DesignDoc> {
  const file = pathIn(shell, path);
  return parseWithLibraries(await readText(shell, path), basename(file), (library) => readFile(join(dirname(file), library), "utf8").catch(() => null));
}

/** Writes to the file named with `--out`, else to the terminal. */
export async function writeOutput(shell: Shell, out: string | undefined, text: string): Promise<void> {
  if (!out || out === "-") await shell.print(text);
  else await writeFile(pathIn(shell, out), text, "utf8");
}
