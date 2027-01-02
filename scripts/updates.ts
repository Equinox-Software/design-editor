// Gets new versions for the page built in this clone, without anybody asking.
// Run: bun run setup         builds the page and looks for a new version every day
//      bun run update:fetch  gets the newest version now
//      bun run update:remove takes everything off this computer that the setup added

import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { readHelperLink } from "../src/core/product/update-helper.ts";
import { buildStatic } from "./build-static.ts";
import { fetchUpdate } from "./updates/fetch.ts";
import { createHelper, problemOf } from "./updates/helper.ts";

const root = join(import.meta.dir, "..");
const helper = createHelper(root);

const TASKS: Record<string, () => Promise<unknown>> = {
  async setup() {
    // The branch with the builds tells which key signs them, and the page is built with it.
    await fetchUpdate(root).catch(() => undefined);
    await buildStatic({ downloads: join(homedir(), "Downloads") });
    const { problem, hasLink } = await helper.setUp();
    console.log(`\nOpen and bookmark ${pathToFileURL(join(root, "dist", "index.html")).href}`);
    console.log("This computer looks for a new version every day. Settings > Updates in Slate turns it off.");
    if (!hasLink) console.log("Slate cannot do that here by itself: use `bun run updates on` and `bun run updates off`.");
    if (problem) throw new Error(`The newest version could not be fetched:\n${problem}`);
  },
  async fetch() {
    const { commit, date } = await fetchUpdate(root);
    console.log(`the version ${commit.slice(0, 8)} of ${date} is beside dist/index.html`);
  },
  daily: () => helper.daily(),
  on: () => runTask("on"),
  off: () => runTask("off"),
  remove: () => helper.remove(),
};

async function runTask(task: "fetch" | "on" | "off"): Promise<void> {
  const { problem } = await helper.run(task);
  if (problem) throw new Error(problem);
}

const [name = ""] = process.argv.slice(2);
const asked = readHelperLink(name);
const task = asked ? () => runTask(asked) : Object.hasOwn(TASKS, name) ? TASKS[name] : null;
try {
  if (!task) throw new Error(`Say what to do: ${Object.keys(TASKS).join(", ")}`);
  await task();
} catch (error) {
  console.error(problemOf(error));
  process.exit(1);
}
