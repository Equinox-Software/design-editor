// styles.css is what Tailwind makes of src/styles.css and the classes in index.html and src/.
// It is made when it is asked for and older than one of them.

import { rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";

const CLASSES = new Bun.Glob("src/{app,canvas,features,ui}/**/*.ts");

const changedAt = async (path: string): Promise<number> => (await stat(path).catch(() => null))?.mtimeMs ?? 0;

async function build(root: string, out: string): Promise<void> {
  const draft = `${out}.${process.pid}`;
  try {
    const run = Bun.spawn([process.execPath, "run", "tailwindcss", "-i", "src/styles.css", "-o", draft], {
      windowsHide: true,
      cwd: root,
      env: process.env,
      stdout: "ignore",
      stderr: "pipe",
    });
    const [code, errors] = await Promise.all([run.exited, new Response(run.stderr).text()]);
    if (code !== 0) throw new Error(`The styles could not be made. Run \`bun install\` first.\n${errors}`);
    // Another process may have made the same file at the same time and still read it.
    await rename(draft, out).catch(async (error) => {
      if (!(await Bun.file(out).exists())) throw error;
    });
  } finally {
    await rm(draft, { force: true });
  }
}

const running = new Map<string, Promise<void>>();

/** The stylesheet of the editor whose sources are in `root`. */
export async function readStylesheet(root: string): Promise<string> {
  const out = join(root, "styles.css");
  const sources = ["index.html", "src/styles.css", "package.json", ...CLASSES.scanSync({ cwd: root })];
  const newest = Math.max(...(await Promise.all(sources.map((path) => changedAt(join(root, path))))));
  if ((await changedAt(out)) <= newest) {
    if (!running.has(root))
      running.set(
        root,
        build(root, out).finally(() => running.delete(root)),
      );
    await running.get(root);
  }
  return Bun.file(out).text();
}
