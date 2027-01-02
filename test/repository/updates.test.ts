import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Machine } from "../../scripts/updates/computer.ts";
import { createHelper } from "../../scripts/updates/helper.ts";
import { cronLine, desktopEntry, type Job, jobName, systemdService, windowsLinkCommand, windowsTask } from "../../scripts/updates/job.ts";
import { handedOver } from "../../src/core/product/hand-over.ts";
import { HELPER_FILE, helperLink, readHelper, readHelperLink } from "../../src/core/product/update-helper.ts";

const job: Job = { bun: "/opt/my bun/bun", script: "/home/me/50% & more/scripts/updates.ts", root: "/home/me/50% & more" };

test("every system gets the command in its own words", () => {
  const windows = windowsTask({ bun: "C:\\bun.exe", script: "C:\\a & b\\updates.ts", root: "C:\\a & b" });
  expect(windows).toContain("<Arguments>--headless &#34;C:\\bun.exe&#34; &#34;C:\\a &#38; b\\updates.ts&#34; &#34;daily&#34;</Arguments>");
  expect(windows).toContain("<StartWhenAvailable>true</StartWhenAvailable>");
  expect(windowsLinkCommand({ ...job, bun: "C:\\bun.exe", script: "C:\\updates.ts" })).toBe('conhost.exe --headless "C:\\bun.exe" "C:\\updates.ts" "%1"');
  expect(systemdService(job)).toContain('ExecStart="/opt/my bun/bun" "/home/me/50%% & more/scripts/updates.ts" daily');
  expect(cronLine(job)).toStartWith('10 */2 * * * "/opt/my bun/bun" "/home/me/50\\% & more/scripts/updates.ts" daily ');
  expect(desktopEntry(job)).toContain('Exec="/opt/my bun/bun" "/home/me/50%% & more/scripts/updates.ts" %u');
});

test("a link only asks for what the helper can do", () => {
  for (const task of ["fetch", "on", "off"] as const) for (const link of [helperLink(task), `slate-update://${task}/`]) expect(readHelperLink(link)).toBe(task);
  for (const link of ["slate-update:setup", "slate-update:fetch --help", "fetch", "x slate-update:on", ""]) expect(readHelperLink(link)).toBeNull();
});

let folder = "";
let calls: string[] = [];
let crontab = "";
let isBroken = false;
let fetched = 0;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "slate-helper-"));
  [calls, crontab, isBroken, fetched] = [[], "0 1 * * * backup\n", false, 0];
});
afterEach(() => rm(folder, { recursive: true, force: true }));

const machine = (platform: NodeJS.Platform, missing: string[] = []): Machine => ({
  platform,
  home: join(folder, "home"),
  env: {},
  async run(program, args, input) {
    if (missing.includes(program)) throw new Error(`${program} is not installed`);
    calls.push(`${program} ${args.join(" ")}`);
    if (program !== "crontab") return "";
    if (args[0] === "-l") return crontab;
    crontab = input!;
    return "";
  },
});
const helperOn = (computer: Machine): ReturnType<typeof createHelper> =>
  createHelper(folder, {
    machine: computer,
    memory: folder,
    async fetch() {
      if (isBroken) throw new Error("no connection");
      fetched += 1;
    },
  });
const shown = async () => readHelper(handedOver(await readFile(join(folder, "dist", HELPER_FILE), "utf8")))!;
const name = (): string => jobName({ ...job, root: folder });

test("Windows gets a task and a link, which the page can turn off and on", async () => {
  const helper = helperOn(machine("win32"));
  await helper.setUp();
  expect(await shown()).toMatchObject({ isDaily: true, hasLink: true, problem: null });
  expect(calls.some((call) => call.startsWith(`schtasks /Create /F /TN ${name()} /XML `))).toBe(true);
  expect(calls.filter((call) => call.startsWith("reg add HKCU\\Software\\Classes\\slate-update"))).toHaveLength(3);
  await helper.run("off");
  expect((await shown()).isDaily).toBe(false);
  expect(calls.at(-1)).toBe(`schtasks /Delete /F /TN ${name()}`);
  await helper.run("on");
  expect((await shown()).isDaily).toBe(true);
  await helper.remove();
  expect(existsSync(join(folder, "dist", HELPER_FILE))).toBe(false);
  expect(calls.at(-1)).toBe("reg delete HKCU\\Software\\Classes\\slate-update /f");
});

test("Linux gets a timer and a link, and nothing stays when it is removed", async () => {
  const helper = helperOn(machine("linux"));
  const files = [`.config/systemd/user/${name()}.timer`, `.config/systemd/user/${name()}.service`, ".local/share/applications/slate-update.desktop"].map(
    (file) => join(folder, "home", file),
  );
  await helper.setUp();
  expect(files.map((file) => existsSync(file))).toEqual([true, true, true]);
  expect(calls).toContain(`systemctl --user enable --now ${name()}.timer`);
  expect(calls).toContain("xdg-mime default slate-update.desktop x-scheme-handler/slate-update");
  await helper.remove();
  expect(files.map((file) => existsSync(file))).toEqual([false, false, false]);
});

test("without systemd cron does it, and other lines stay", async () => {
  const helper = helperOn(machine("linux", ["systemctl", "xdg-mime"]));
  await helper.setUp();
  await helper.run("on");
  expect(crontab.trim().split("\n")).toEqual(["0 1 * * * backup", expect.stringContaining(`# ${name()}`)]);
  expect((await shown()).hasLink).toBe(false);
  await helper.run("off");
  expect(crontab).toBe("0 1 * * * backup\n");
});

test("one version a day is enough, and a failed try is told and repeated", async () => {
  const helper = helperOn(machine("win32"));
  isBroken = true;
  await helper.setUp();
  expect(await shown()).toMatchObject({ isDaily: true, problem: "no connection", fetchedAt: null });
  isBroken = false;
  await helper.daily();
  await helper.daily();
  expect([fetched, (await shown()).problem]).toEqual([1, null]);
  await rm(join(folder, "dist"), { recursive: true });
  await helper.show();
  expect((await shown()).isDaily).toBe(true);
  await helper.run("off");
  await helper.daily();
  expect(fetched).toBe(1);
});
