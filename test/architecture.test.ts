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

/** What a person, an agent or a page starts. */
const ENTRIES = ["src/main.ts", "src/app/page-start.ts", "src/features/live/page/bridge-entry.ts", "serve.ts", "slate.ts", "mcp/slate-layout.ts"];

const files = new Map<string, string>();
for (const pattern of ["*.ts", "{src,codebase,workspace,mcp,server,cli,scripts,bench,tools,test}/**/*.ts"])
  for await (const found of new Bun.Glob(pattern).scan({ cwd: root })) files.set(found.replaceAll("\\", "/"), await Bun.file(join(root, found)).text());

const isProduct = (file: string): boolean => /^(src|codebase|workspace|mcp|server|cli)\//.test(file) && !file.startsWith("src/paraglide/");
const product = [...files.keys()].filter(isProduct).sort();

const importsOf = (file: string): string[] =>
  [...files.get(file)!.matchAll(/(?:from|import)\s*\(?\s*"(\.{1,2}\/[^"]+\.[jt]s)"/g)].map(([, path]) => join(dirname(file), path).replaceAll("\\", "/"));
const readImports = (): Map<string, string[]> => new Map(product.map((file) => [file, importsOf(file)]));

/** The code without its comments, where words of a rule may well appear. */
const codeOf = (file: string): string => files.get(file)!.replace(/\/\*[\s\S]*?\*\/|(?<!:)\/\/.*$/gm, "");
const filesWith = (pattern: RegExp, folders: string[]): string[] =>
  product.filter((file) => folders.some((folder) => file.startsWith(`${folder}/`)) && pattern.test(codeOf(file)));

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
  test("each folder has a place in the layers", () => {
    const unknown = product.filter((file) => file !== "src/main.ts" && !ALLOWED[folderOf(file)]);
    expect(unknown).toEqual([]);
  });

  test("folders only import from the layers below them", () => {
    const wrong: string[] = [];
    for (const [file, targets] of readImports()) {
      const folder = folderOf(file);
      const allowed = ALLOWED[folder];
      if (!allowed) continue;
      for (const target of targets)
        if (folderOf(target) !== folder && !allowed.includes(folderOf(target)) && folderOf(target) !== "src/paraglide") wrong.push(`${file} imports ${target}`);
    }
    expect(wrong).toEqual([]);
  });

  test("features do not import each other", () => {
    const wrong: string[] = [];
    for (const [file, targets] of readImports()) {
      const feature = featureOf(file);
      if (!feature) continue;
      for (const target of targets) if (featureOf(target) && featureOf(target) !== feature) wrong.push(`${file} imports ${target}`);
    }
    expect(wrong).toEqual([]);
  });

  test("what runs in a foreign page brings no parts of the editor along", () => {
    const isAllowed = (target: string): boolean => /^src\/(?:shared|core|features\/live\/page)\//.test(target);
    const wrong = [...readImports()].flatMap(([file, targets]) =>
      file.startsWith("src/features/live/page/") ? targets.filter((target) => !isAllowed(target)).map((target) => `${file} imports ${target}`) : [],
    );
    expect(wrong).toEqual([]);
  });

  test("topics of a folder do not need each other in a circle", () => {
    const topics = new Map<string, string[]>();
    for (const [file, targets] of readImports()) {
      const [, layer, topic] = /^(src\/(?:core|exchange|canvas|app)|workspace)\/(.+)\/[^/]+$/.exec(file) ?? [];
      if (!topic) continue;
      const others = targets
        .map((target) => dirname(target).replaceAll("\\", "/"))
        .filter((folder) => folder.startsWith(`${layer}/`) && folder !== `${layer}/${topic}`);
      topics.set(`${layer}/${topic}`, [...(topics.get(`${layer}/${topic}`) ?? []), ...others]);
    }
    expect(findCycle(topics)).toBeNull();
  });

  test("no file imports itself in a circle", () => {
    expect(findCycle(readImports())).toBeNull();
  });

  test("runs without packages of others", () => {
    const wrong: string[] = [];
    for (const file of product)
      for (const [, name] of codeOf(file).matchAll(/^(?:import |(?:import|export|\}) .*?from )"([^"]+)";$/gm))
        if (!/^(\.{1,2}\/|node:|bun(:|$))/.test(name)) wrong.push(`${file} imports ${name}`);
    expect(wrong).toEqual([]);
  });

  test("every file is reached from an entry point", () => {
    const reached = new Set<string>();
    const visit = (file: string): void => {
      if (reached.has(file) || !files.has(file)) return;
      reached.add(file);
      for (const target of importsOf(file)) visit(target);
    };
    for (const entry of ENTRIES) visit(entry);
    expect(product.filter((file) => !reached.has(file))).toEqual([]);
  });

  test("nothing is exported that only its own file uses", () => {
    const words = new Map([...files].map(([file, text]) => [file, new Set(text.match(/\w+/g))]));
    const wrong: string[] = [];
    for (const file of product)
      for (const [, name] of files.get(file)!.matchAll(/^export (?:async )?(?:const|let|function|class)\s+(\w+)/gm))
        if (![...words].some(([other, used]) => other !== file && used.has(name))) wrong.push(`${file}: ${name}`);
    expect(wrong).toEqual([]);
  });

  test("every folder of tests belongs to one of the test scripts", async () => {
    const { scripts } = (await Bun.file(join(root, "package.json")).json()) as { scripts: Record<string, string> };
    const named = ["test:unit", "test:server", "test:e2e"].flatMap((script) => scripts[script].split(" ").slice(2)).sort();
    const present = new Set([...files.keys()].filter((file) => file.endsWith(".test.ts")).map((file) => file.split("/").slice(0, 2).join("/")));
    expect(named).toEqual([...present].sort());
  });
});

/** Each list names the files that break the rule today. A file that no longer does has to leave the list. */
describe("borders", () => {
  test("models and formats know nothing about a page", () => {
    const found = filesWith(/\b(?:document|window|localStorage|sessionStorage|navigator|indexedDB)\.|\bHTML\w*Element\b/, [
      ...MODEL,
      "codebase",
      "workspace",
      "mcp",
      "cli",
    ]);
    expect(found).toEqual(["src/core/design/fonts.ts", "src/core/product/theme.ts"]);
  });

  test("code of the page does not need Bun or Node", () => {
    const found = filesWith(/from "(?:node:|bun)|\bBun\.|\bprocess\.(?:env|cwd|platform)/, ["src"]);
    expect(found).toEqual(["src/core/icons/icons.ts", "src/exchange/raster/png.ts"]);
  });

  test("the server is asked through src/api", () => {
    const found = filesWith(
      /(?<![\w.])fetch\(/,
      BROWSER.filter((folder) => folder !== "src/api"),
    );
    expect(found).toEqual([
      "src/app/base/share-link.ts",
      "src/app/greetings/whats-new.ts",
      "src/app/panels/theme-panel.ts",
      "src/core/design/fonts.ts",
      "src/core/icons/icons.ts",
      "src/features/agent/shared-context.ts",
      "src/features/docs/docs.ts",
      "src/features/document/document-view.ts",
      "src/features/live/live-proxy.ts",
    ]);
  });

  test("dialogs come from src/ui/dialog.ts, and the browser's own are not used", () => {
    expect(filesWith(/\.showModal\(/, ["src"])).toEqual(["src/ui/dialog.ts", "src/ui/palette.ts"]);
    expect(filesWith(/(?:(?<![\w.])|window\.)(?:alert|confirm)\(/, ["src"])).toEqual([]);
  });

  test("other programs are started in few places", () => {
    expect(filesWith(/\bBun\.(?:spawn|spawnSync|\$)|child_process/, ["src", "codebase", "workspace", "mcp", "server", "cli"])).toEqual([
      "codebase/listing.ts",
      "server/stylesheet.ts",
      "workspace/agents/claude.ts",
      "workspace/agents/t3.ts",
      "workspace/document/latex.ts",
      "workspace/projects/import.ts",
      "workspace/tools/install.ts",
      "workspace/versions/git.ts",
    ]);
  });

  test("what a design becomes does not depend on chance", () => {
    expect(filesWith(/\bMath\.random\(/, [...MODEL, "codebase", "mcp", "cli"])).toEqual([]);
  });
});

test("there is one stylesheet", async () => {
  const found = ["*.css", "{src,server,scripts}/**/*.css"].flatMap((places) => [...new Bun.Glob(places).scanSync({ cwd: root })]);
  // The page gets styles.css, which is made from the other one and not in the repository.
  expect(found.map((file) => file.replaceAll("\\", "/")).filter((file) => file !== "styles.css")).toEqual(["src/styles.css"]);
});
