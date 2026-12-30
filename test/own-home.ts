// Gives the tests a home of their own, so that no suite changes the settings, sign-ins or projects of the person who runs it.
// Loaded before each suite by bunfig.toml.

import { afterAll, mock } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import * as os from "node:os";
import { join } from "node:path";
import { findBrowser } from "../scripts/browser.ts";

type Env = Record<string, string | undefined>;

/** The packages LaTeX has downloaded. They hold nothing personal, and fetching them again takes minutes. */
function latexPackages(): string {
  const { LOCALAPPDATA, TECTONIC_CACHE_DIR, XDG_CACHE_HOME } = process.env;
  if (TECTONIC_CACHE_DIR) return TECTONIC_CACHE_DIR;
  if (process.platform === "win32") return join(LOCALAPPDATA ?? join(os.homedir(), "AppData", "Local"), "TectonicProject", "Tectonic", "cache");
  if (process.platform === "darwin") return join(os.homedir(), "Library", "Caches", "Tectonic");
  return join(XDG_CACHE_HOME ?? join(os.homedir(), ".cache"), "Tectonic");
}

const browser = findBrowser();
const packages = latexPackages();
const home = mkdtempSync(join(realpathSync(os.tmpdir()), "slate-test-home-"));
// Chrome refuses to be driven on Windows when these are missing.
for (const folder of ["Local", "Roaming"]) mkdirSync(join(home, "AppData", folder), { recursive: true });
const gitSettings = join(home, ".gitconfig");
writeFileSync(gitSettings, "[user]\n\tname = Tester\n\temail = tester@example.com\n[init]\n\tdefaultBranch = main\n[maintenance]\n\tauto = false\n");

for (const name of ["CLAUDE_CONFIG_DIR", "SLATE_ATLASSIAN_FILE", "SLATE_TOOLS", "XDG_CONFIG_HOME", "XDG_DATA_HOME"]) delete process.env[name];
Object.assign(process.env, {
  HOME: home,
  USERPROFILE: home,
  GIT_CONFIG_GLOBAL: gitSettings,
  SLATE_PROJECTS: join(home, "projects"),
  TECTONIC_CACHE_DIR: packages,
  ...(browser ? { CHROME_PATH: browser } : {}),
});

// Except on Windows, Bun keeps answering with the home this process was started with.
const { homedir: startHome, ...restOfOs } = os;
const homedir = (): string => process.env[process.platform === "win32" ? "USERPROFILE" : "HOME"] || startHome();
void mock.module("node:os", () => ({ ...restOfOs, homedir, default: { ...restOfOs, homedir } }));

/** Without `env`, Bun starts programs with the environment this process was started with, and so with the real home. */
function refuseRealHome(options: { env?: Env } | undefined): void {
  const isOwn = [options?.env?.HOME, options?.env?.USERPROFILE].every((folder) => folder?.startsWith(home));
  if (!isOwn) throw new Error("A test may not start a program with the home of the person who runs it: pass on `env: process.env`");
}

for (const name of ["spawn", "spawnSync"] as const) {
  const start = Bun[name] as (...input: unknown[]) => unknown;
  const guarded = (...input: unknown[]): unknown => {
    refuseRealHome((Array.isArray(input[0]) ? input[1] : input[0]) as { env?: Env } | undefined);
    return start(...input);
  };
  Object.assign(Bun, { [name]: guarded });
}

afterAll(() => rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
