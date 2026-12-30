// Finds the programs Slate works with, and installs the ones that are missing.
// What is run or downloaded is fixed here; nothing of it comes from a request.

import { chmod, mkdir, mkdtemp, readdir, rename, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, delimiter, join } from "node:path";
import type { ToolId } from "../src/shared/tools.ts";

type Env = Record<string, string | undefined>;

export interface Machine {
  platform: string;
  arch: string;
  env: Env;
}

const thisMachine = (): Machine => ({ platform: process.platform, arch: process.arch, env: process.env });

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

const which = (name: string, env: Env): string | null => Bun.which(name, { PATH: env.PATH ?? "" });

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

// ------------------------------------------------------------------ installing

export interface Download {
  url: string;
  sha256: string;
}

export type Recipe = { kind: "command"; command: string[]; offer: string } | { kind: "download"; download: Download; offer: string };

const TECTONIC = "0.17.0";
/** Checksums of the release; a new version needs new ones. */
const TECTONIC_FILES: Record<string, [file: string, sha256: string]> = {
  "win32-x64": ["x86_64-pc-windows-msvc.zip", "f61ce51f0b0ade1015b7de7ef368541c5424e9756ecbd0d7af97d6d48030845f"],
  "darwin-arm64": ["aarch64-apple-darwin.tar.gz", "a3f1cac7c5678f01661a92212f58480ae3b0634115d880dbc59e2953ded45667"],
  "darwin-x64": ["x86_64-apple-darwin.tar.gz", "7c90ef5b6ddb1eb1937e4337add5237b79338e4b9676459fa91187d24d6cdf80"],
  "linux-x64": ["x86_64-unknown-linux-musl.tar.gz", "8533d07f9ccbd7a65824b9e0459041bca34af1eb33daba48f59215593753a3b7"],
  "linux-arm64": ["aarch64-unknown-linux-musl.tar.gz", "b10954a95404f3ab2328d2fa59a5ebab8e657f893fab096f98be8db7c0c979b8"],
};

function latexRecipe({ platform, arch }: Machine): Recipe | null {
  // Windows on ARM runs programs for x64.
  const found = TECTONIC_FILES[platform === "win32" ? "win32-x64" : `${platform}-${arch}`];
  if (!found) return null;
  const [file, sha256] = found;
  const url = `https://github.com/tectonic-typesetting/tectonic/releases/download/tectonic%40${TECTONIC}/tectonic-${TECTONIC}-${file}`;
  return {
    kind: "download",
    download: { url, sha256 },
    offer: `Downloads Tectonic ${TECTONIC}, a small LaTeX, from its GitHub releases into Slate's own folder. The first PDF then loads the packages it needs.`,
  };
}

const LINUX_PACKAGES: Array<[manager: string, args: string[]]> = [
  ["apt-get", ["install", "-y", "git"]],
  ["dnf", ["install", "-y", "git"]],
  ["pacman", ["-S", "--noconfirm", "git"]],
  ["zypper", ["--non-interactive", "install", "git"]],
];

function gitRecipe({ platform, env }: Machine): Recipe | null {
  if (platform === "win32") {
    const winget = which("winget", env);
    const args = [
      "install",
      "--id",
      "Git.Git",
      "--exact",
      "--source",
      "winget",
      "--silent",
      "--accept-package-agreements",
      "--accept-source-agreements",
      "--disable-interactivity",
    ];
    return winget === null
      ? null
      : { kind: "command", command: [winget, ...args], offer: "Installs Git for Windows with winget. Windows may ask you to allow it." };
  }
  if (platform === "darwin") {
    const brew = which("brew", env);
    return brew === null ? null : { kind: "command", command: [brew, "install", "git"], offer: "Installs Git with Homebrew." };
  }
  // Without a desktop nobody could type the password pkexec asks for.
  const pkexec = env.DISPLAY || env.WAYLAND_DISPLAY ? which("pkexec", env) : null;
  if (!pkexec) return null;
  for (const [manager, args] of LINUX_PACKAGES) {
    const path = which(manager, env);
    if (path) return { kind: "command", command: [pkexec, path, ...args], offer: `Installs Git with ${manager}. Your system asks for your password.` };
  }
  return null;
}

export const recipeFor = (id: ToolId, machine: Machine = thisMachine()): Recipe | null => (id === "git" ? gitRecipe(machine) : latexRecipe(machine));

export function byHand(id: ToolId, { platform }: Machine = thisMachine()): string {
  if (id === "latex") return "Install Tectonic (tectonic-typesetting.github.io), MiKTeX or TeX Live.";
  if (platform === "win32") return "Install Git from git-scm.com.";
  if (platform === "darwin") return "Run xcode-select --install in a terminal.";
  return "Install the package git with the package manager of your system, for example: sudo apt install git";
}

const INSTALL_TIMEOUT = 15 * 60_000;

async function run(command: string[], cwd?: string): Promise<void> {
  const work = Bun.spawn(command, { cwd, env: process.env, stdin: "ignore", stdout: "pipe", stderr: "pipe", windowsHide: true, timeout: INSTALL_TIMEOUT });
  const [out, err, code] = await Promise.all([new Response(work.stdout).text(), new Response(work.stderr).text(), work.exited]);
  if (work.signalCode) throw new Error(`${basename(command[0])} took too long`);
  if (code === 0) return;
  const lines = `${out}\n${err}`
    .split(/[\r\n]+/)
    .map((line) => line.trim())
    .filter((line) => /\p{L}{3}/u.test(line));
  throw new Error(lines.at(-1) ?? `${basename(command[0])} stopped with code ${code}`);
}

/** Downloads an archive with one program in it, and only keeps it when its checksum is the expected one. */
export async function installDownload({ url, sha256 }: Download, folder: string, request: typeof fetch = fetch): Promise<void> {
  const response = await request(url, { signal: AbortSignal.timeout(INSTALL_TIMEOUT) });
  if (!response.ok) throw new Error(`the download failed with ${response.status}`);
  const data = new Uint8Array(await response.arrayBuffer());
  if (new Bun.CryptoHasher("sha256").update(data).digest("hex") !== sha256) throw new Error("the download is not the expected file");
  const work = await mkdtemp(join(tmpdir(), "slate-tool-"));
  try {
    const archive = url.endsWith(".zip") ? "tool.zip" : "tool.tar.gz";
    await Bun.write(join(work, archive), data);
    const content = join(work, "content");
    await mkdir(content);
    // The tar of Windows reads zip files; one from Git, which may come first on the path, does not.
    const tar = process.platform === "win32" ? join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe") : "tar";
    await run([tar, "-xf", join("..", archive)], content);
    await mkdir(folder, { recursive: true });
    for (const name of await readdir(content)) {
      const target = join(folder, name);
      // Copied next to its place first, so that nobody starts half a program.
      const fresh = `${target}.new`;
      await Bun.write(fresh, Bun.file(join(content, name)));
      await chmod(fresh, 0o755);
      await rename(fresh, target);
    }
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => {});
  }
}

export async function installTool(id: ToolId, machine: Machine = thisMachine()): Promise<void> {
  const recipe = recipeFor(id, machine);
  if (!recipe) throw new Error(byHand(id, machine));
  if (recipe.kind === "download") await installDownload(recipe.download, toolsFolder(machine.env));
  else await run(recipe.command);
  extendSearchPath(machine);
  if (!findTool(id, machine)) throw new Error("it was installed, but Slate cannot find it. Start the editor again.");
}
