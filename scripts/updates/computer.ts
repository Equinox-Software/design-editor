// Tells the computer to run the daily job, and to let the page start it with a link.

import { mkdir, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { HELPER_LINK } from "../../src/core/product/update-helper.ts";
import { cronLine, desktopEntry, type Job, jobName, systemdService, systemdTimer, windowsLinkCommand, windowsTask } from "./job.ts";

export interface Machine {
  platform: NodeJS.Platform;
  home: string;
  env: Record<string, string | undefined>;
  /** Runs a program and returns what it prints; throws when it fails. */
  run(program: string, args: string[], input?: string): Promise<string>;
}

export const thisMachine: Machine = {
  platform: process.platform,
  home: homedir(),
  env: process.env,
  async run(program, args, input) {
    const path = Bun.which(program);
    if (!path) throw new Error(`${program} is not installed`);
    const running = Bun.spawn([path, ...args], {
      stdin: input === undefined ? "ignore" : new Blob([input]),
      stdout: "pipe",
      stderr: "pipe",
      windowsHide: true,
    });
    const [out, error, code] = await Promise.all([new Response(running.stdout).text(), new Response(running.stderr).text(), running.exited]);
    if (code !== 0) throw new Error(`${program}: ${error.trim() || out.trim() || `exit code ${code}`}`);
    return out;
  },
};

interface Schedule {
  turnOn(job: Job): Promise<void>;
  turnOff(job: Job): Promise<void>;
}

const quietly = (running: Promise<unknown>): Promise<unknown> => running.catch(() => undefined);

const taskScheduler = ({ run }: Machine): Schedule => ({
  async turnOn(job) {
    const file = join(tmpdir(), `${jobName(job)}.xml`);
    await writeFile(file, `\uFEFF${windowsTask(job)}`, "utf16le");
    try {
      await run("schtasks", ["/Create", "/F", "/TN", jobName(job), "/XML", file]);
    } finally {
      await rm(file, { force: true });
    }
  },
  turnOff: async (job) => void (await quietly(run("schtasks", ["/Delete", "/F", "/TN", jobName(job)]))),
});

const configFolder = ({ env, home }: Machine): string => env.XDG_CONFIG_HOME || join(home, ".config");
const dataFolder = ({ env, home }: Machine): string => env.XDG_DATA_HOME || join(home, ".local", "share");

const systemd = (machine: Machine): Schedule => {
  const folder = join(configFolder(machine), "systemd", "user");
  const unit = (job: Job, kind: string): string => join(folder, `${jobName(job)}.${kind}`);
  const systemctl = (...args: string[]): Promise<string> => machine.run("systemctl", ["--user", ...args]);
  return {
    async turnOn(job) {
      await mkdir(folder, { recursive: true });
      await writeFile(unit(job, "service"), systemdService(job));
      await writeFile(unit(job, "timer"), systemdTimer);
      await systemctl("daemon-reload");
      await systemctl("enable", "--now", `${jobName(job)}.timer`);
    },
    async turnOff(job) {
      await quietly(systemctl("disable", "--now", `${jobName(job)}.timer`));
      await Promise.all(["service", "timer"].map((kind) => rm(unit(job, kind), { force: true })));
      await quietly(systemctl("daemon-reload"));
    },
  };
};

const cron = ({ run }: Machine): Schedule => {
  const others = async (job: Job): Promise<string[]> => {
    const lines = ((await quietly(run("crontab", ["-l"]))) as string | undefined) ?? "";
    return lines.split("\n").filter((line) => line && !line.endsWith(`# ${jobName(job)}`));
  };
  const write = (lines: string[]): Promise<string> => run("crontab", ["-"], lines.map((line) => `${line}\n`).join(""));
  return {
    turnOn: async (job) => void (await write([...(await others(job)), cronLine(job)])),
    turnOff: async (job) => void (await quietly(others(job).then(write))),
  };
};

export async function scheduleOf(machine: Machine): Promise<Schedule> {
  if (machine.platform === "win32") return taskScheduler(machine);
  const hasSystemd = machine.platform === "linux" && (await quietly(machine.run("systemctl", ["--user", "show-environment"]))) !== undefined;
  return hasSystemd ? systemd(machine) : cron(machine);
}

const CLASSES = `HKCU\\Software\\Classes\\${HELPER_LINK}`;
const desktopFile = (machine: Machine): string => join(dataFolder(machine), "applications", `${HELPER_LINK}.desktop`);

/** Lets links of the form `slate-update:` start the script. Returns whether this system can do that. */
export async function addLink(job: Job, machine: Machine): Promise<boolean> {
  if (machine.platform === "win32") {
    const add = (key: string, ...value: string[]): Promise<string> => machine.run("reg", ["add", key, "/f", ...value]);
    await add(CLASSES, "/ve", "/d", "URL:Slate updates");
    await add(CLASSES, "/v", "URL Protocol", "/d", "");
    await add(`${CLASSES}\\shell\\open\\command`, "/ve", "/d", windowsLinkCommand(job));
    return true;
  }
  if (machine.platform !== "linux") return false;
  await mkdir(join(dataFolder(machine), "applications"), { recursive: true });
  await writeFile(desktopFile(machine), desktopEntry(job));
  const isKnown = await quietly(machine.run("xdg-mime", ["default", `${HELPER_LINK}.desktop`, `x-scheme-handler/${HELPER_LINK}`]));
  await quietly(machine.run("update-desktop-database", [join(dataFolder(machine), "applications")]));
  return isKnown !== undefined;
}

export async function removeLink(machine: Machine): Promise<void> {
  if (machine.platform === "win32") await quietly(machine.run("reg", ["delete", CLASSES, "/f"]));
  else await rm(desktopFile(machine), { force: true });
}
