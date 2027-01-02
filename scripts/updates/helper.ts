// The helper of a clone: gets the newest version for the built page, once a day
// by itself or when the page asks for it, and tells the page how it went.

import { mkdir, readFile, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { handOver } from "../../src/core/product/hand-over.ts";
import { HELPER_FILE, type HelperTask, readHelper, type UpdateHelper } from "../../src/core/product/update-helper.ts";
import { addLink, type Machine, removeLink, scheduleOf, thisMachine } from "./computer.ts";
import { fetchUpdate, replaceFile } from "./fetch.ts";
import type { Job } from "./job.ts";

/** A little less than a day, so that the time of day does not wander. */
const FRESH = 20 * 60 * 60 * 1000;

export const problemOf = (error: unknown): string =>
  (error instanceof Bun.$.ShellError ? error.stderr.toString() : error instanceof Error ? error.message : String(error))
    .split("\n")
    .filter((line) => line && !line.startsWith("**"))
    .join("\n")
    .trim();

export interface Helper {
  setUp(): Promise<UpdateHelper>;
  remove(): Promise<void>;
  /** What the computer starts by itself: does nothing when the newest version came not long ago. */
  daily(): Promise<void>;
  run(task: HelperTask): Promise<UpdateHelper>;
  /** Writes what is known beside the page again, after a build emptied its folder. */
  show(): Promise<void>;
}

export interface HelperOptions {
  machine?: Machine;
  fetch?(root: string): Promise<unknown>;
  /** The folder for what the helper remembers; the git folder unless told otherwise. */
  memory?: string;
}

export function createHelper(root: string, { machine = thisMachine, fetch = fetchUpdate, memory }: HelperOptions = {}): Helper {
  const job: Job = { bun: process.execPath, script: join(root, "scripts", "updates.ts"), root };
  const page = join(root, "dist", HELPER_FILE);
  const stateFile = async (): Promise<string> =>
    join(memory ?? resolve(root, (await Bun.$`git -C ${root} rev-parse --git-dir`.quiet()).text().trim()), "slate-helper.json");

  const read = async (): Promise<UpdateHelper | null> => {
    try {
      return readHelper(JSON.parse(await readFile(await stateFile(), "utf8")));
    } catch {
      return null;
    }
  };
  const write = async (state: UpdateHelper): Promise<UpdateHelper> => {
    await replaceFile(await stateFile(), `${JSON.stringify(state)}\n`);
    await mkdir(dirname(page), { recursive: true });
    await replaceFile(page, handOver(state));
    return state;
  };
  const fresh = (): string => new Date().toISOString();

  const attempt = async (state: UpdateHelper, work: () => Promise<Partial<UpdateHelper>>): Promise<UpdateHelper> => {
    try {
      const done = await work();
      return await write({ ...state, problem: null, ...done, at: fresh() });
    } catch (error) {
      return write({ ...state, problem: problemOf(error), at: fresh() });
    }
  };

  const run = async (task: HelperTask): Promise<UpdateHelper> => {
    const state = await read();
    if (!state) throw new Error("Run `bun run setup` first.");
    return attempt(state, async () => {
      if (task === "fetch") {
        await fetch(root);
        return { fetchedAt: fresh() };
      }
      const schedule = await scheduleOf(machine);
      await (task === "on" ? schedule.turnOn(job) : schedule.turnOff(job));
      return { isDaily: task === "on" };
    });
  };

  return {
    run,
    async setUp() {
      const before = await read();
      const hasLink = await addLink(job, machine).catch(() => false);
      await write({ isDaily: false, fetchedAt: null, problem: null, ...before, hasLink, at: fresh() });
      const scheduled = await run("on");
      return scheduled.problem ? scheduled : run("fetch");
    },
    async remove() {
      await (await scheduleOf(machine)).turnOff(job);
      await removeLink(machine);
      await Promise.all([rm(await stateFile(), { force: true }), rm(page, { force: true })]);
    },
    async daily() {
      const state = await read();
      if (!state?.isDaily || Date.now() - Date.parse(state.fetchedAt ?? "1970-01-01") < FRESH) return;
      await run("fetch");
    },
    async show() {
      const state = await read();
      if (state) await write(state);
    },
  };
}
