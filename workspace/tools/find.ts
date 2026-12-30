// Finds the programs Slate works with.

import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import type { ToolId } from "../../src/shared/tools.ts";

type Env = Record<string, string | undefined>;

export interface Machine {
  platform: string;
  arch: string;
  env: Env;
}

export const thisMachine = (): Machine => ({ platform: process.platform, arch: process.arch, env: process.env });

/** Where Slate keeps programs it installed itself. */
export const toolsFolder = (env: Env = process.env): string => env.SLATE_TOOLS || join(homedir(), ".local", "share", "slate", "tools");

/** A program is only on the search path of processes started after its installation, so its usual places are searched too. */
function usualFolders({ platform, env }: Machine): string[] {
  if (platform === "win32")
    return [env.ProgramFiles, env.LOCALAPPDATA && join(env.LOCALAPPDATA, "Programs")].flatMap((base) => (base ? [join(base, "Git", "cmd")] : []));
  return platform === "darwin" ? ["/opt/homebrew/bin", "/usr/local/bin"] : [];
}

/** Lets this process and those it starts find what was installed. */
export function extendSearchPath(machine: Machine = thisMachine()): void {
  const { env } = machine;
  // Windows calls the variable "Path"; only the environment of the process itself ignores the case.
  const known = (env.PATH ?? "").split(delimiter);
  const added = [toolsFolder(env), ...usualFolders(machine)].filter((folder) => !known.includes(folder) && existsSync(folder));
  if (added.length > 0) env.PATH = [...known, ...added].join(delimiter);
}

export const which = (name: string, env: Env): string | null => Bun.which(name, { PATH: env.PATH ?? "" });

const LATEX_ENGINES = ["tectonic", "xelatex", "lualatex"];

/** The LaTeX to use; `SLATE_LATEX` may name another one. */
export function findLatex(env: Env = process.env): string | null {
  if (env.SLATE_LATEX) return which(env.SLATE_LATEX, env);
  return LATEX_ENGINES.map((name) => which(name, env)).find((path) => path !== null) ?? null;
}

/** On a Mac without the developer tools, `git` is a stand-in that only offers to install them. */
function findGit({ platform, env }: Machine): string | null {
  const path = which("git", env);
  const isStandIn =
    platform === "darwin" &&
    path === "/usr/bin/git" &&
    !existsSync("/Library/Developer/CommandLineTools/usr/bin/git") &&
    !existsSync("/Applications/Xcode.app");
  return isStandIn ? null : path;
}

export const findTool = (id: ToolId, machine: Machine = thisMachine()): string | null => (id === "git" ? findGit(machine) : findLatex(machine.env));
