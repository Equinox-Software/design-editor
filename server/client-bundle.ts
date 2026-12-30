// Builds the TypeScript of the page into the one script the browser loads.

import { join } from "node:path";

interface ClientBundle {
  js: Uint8Array<ArrayBuffer>;
  /** The state of the sources it was built from. */
  stamp: string;
}

let cached: ClientBundle | null = null;

/** Changes whenever a source file is added, removed or saved. */
async function sourceStamp(root: string): Promise<string> {
  const stamps: string[] = [];
  for await (const file of new Bun.Glob("**/*.{ts,json}").scan({ cwd: join(root, "src") })) {
    stamps.push(`${file}:${Bun.file(join(root, "src", file)).lastModified}`);
  }
  return stamps.sort().join("|");
}

/** The client bundle, minified and gzipped, rebuilt only after a source changed. */
export async function clientBundle(root: string): Promise<ClientBundle> {
  const stamp = await sourceStamp(root);
  if (cached?.stamp === stamp) return cached;
  const build = await Bun.build({
    entrypoints: [join(root, "src/main.ts")],
    target: "browser",
    // Names stay readable for debugging in the browser.
    minify: { whitespace: true, syntax: true },
  });
  if (!build.success) {
    const details = build.logs.map((log) => String(log)).join("\n");
    throw new Error(details || "build failed");
  }
  cached = { js: Bun.gzipSync(await build.outputs[0].arrayBuffer()), stamp };
  return cached;
}
