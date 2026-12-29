import { describe, expect, test } from "bun:test";
import { dirname, join } from "node:path";

const root = join(import.meta.dir, "..");

/** What each folder may import from, besides itself. Features do not know each other; src/main.ts and src/app put them together. */
const BROWSER = ["shared", "core", "exchange", "api", "platform", "ui", "canvas", "features", "app"].map((layer) => `src/${layer}`);
const MODEL = ["src/shared", "src/core", "src/exchange"];
const ALLOWED: Record<string, string[]> = {
  ...Object.fromEntries(BROWSER.map((folder, index) => [folder, BROWSER.slice(0, index)])),
  codebase: MODEL,
  workspace: [...MODEL, "codebase"],
  mcp: [...MODEL, "codebase", "workspace"],
  server: [...MODEL, "codebase", "workspace", "mcp"],
  cli: [...MODEL, "codebase", "workspace", "mcp"],
};

async function readImports(): Promise<Map<string, string[]>> {
  const imports = new Map<string, string[]>();
  for await (const found of new Bun.Glob("{src,codebase,workspace,mcp,server,cli}/**/*.ts").scan({ cwd: root })) {
    const file = found.replaceAll("\\", "/");
    const text = await Bun.file(join(root, file)).text();
    const targets = [...text.matchAll(/(?:from|import)\s*\(?\s*"(\.{1,2}\/[^"]+\.ts)"/g)].map(([, path]) => join(dirname(file), path).replaceAll("\\", "/"));
    imports.set(file, targets);
  }
  return imports;
}

const folderOf = (file: string): string => {
  const [top, second] = file.split("/");
  return top === "src" ? `src/${second}` : top;
};
const featureOf = (file: string): string | undefined => /^src\/features\/([^/]+)\//.exec(file)?.[1];

function findCycle(imports: Map<string, string[]>): string[] | null {
  const done = new Set<string>();
  const path: string[] = [];
  const visit = (file: string): string[] | null => {
    if (path.includes(file)) return [...path.slice(path.indexOf(file)), file];
    if (done.has(file)) return null;
    path.push(file);
    for (const target of imports.get(file) ?? []) {
      const cycle = visit(target);
      if (cycle) return cycle;
    }
    path.pop();
    done.add(file);
    return null;
  };
  for (const file of imports.keys()) {
    const cycle = visit(file);
    if (cycle) return cycle;
  }
  return null;
}

describe("architecture", () => {
  test("folders only import from the layers below them", async () => {
    const wrong: string[] = [];
    for (const [file, targets] of await readImports()) {
      const folder = folderOf(file);
      const allowed = ALLOWED[folder];
      if (!allowed) continue;
      for (const target of targets) if (folderOf(target) !== folder && !allowed.includes(folderOf(target))) wrong.push(`${file} imports ${target}`);
    }
    expect(wrong).toEqual([]);
  });

  test("features do not import each other", async () => {
    const wrong: string[] = [];
    for (const [file, targets] of await readImports()) {
      const feature = featureOf(file);
      if (!feature) continue;
      for (const target of targets) if (featureOf(target) && featureOf(target) !== feature) wrong.push(`${file} imports ${target}`);
    }
    expect(wrong).toEqual([]);
  });

  test("no file imports itself in a circle", async () => {
    expect(findCycle(await readImports())).toBeNull();
  });
});

test("no style asks what is somewhere in the stage", async () => {
  // Every change of a layer would make the browser look through the whole stage again, in each frame of a drag.
  const wrong: string[] = [];
  for await (const file of new Bun.Glob("styles/*.css").scan({ cwd: root }))
    if ((await Bun.file(join(root, file)).text()).includes("#stage:has(")) wrong.push(file);
  expect(wrong).toEqual([]);
});
