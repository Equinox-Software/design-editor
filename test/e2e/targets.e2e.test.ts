import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { chmod, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildStatic } from "../../scripts/build-static.ts";
import { listDocs } from "../../server/docs-server.ts";
import { prepareAssets, TARGETS } from "../../scripts/package.ts";
import { smokeExecutable } from "../../scripts/smoke.ts";
import { REPO_ROOT } from "./e2e-utils.ts";

setDefaultTimeout(60_000);

const pngSize = (bytes: Uint8Array): { width: number; height: number } => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
};

const readPngSize = async (path: string): Promise<{ width: number; height: number }> => {
  const bytes = new Uint8Array(await readFile(path));
  expect([...bytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return pngSize(bytes);
};

function icoSizes(bytes: Uint8Array): number[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  expect(view.getUint16(0, true)).toBe(0);
  expect(view.getUint16(2, true)).toBe(1);
  const count = view.getUint16(4, true);
  const sizes: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const at = 6 + index * 16;
    const width = bytes[at] === 0 ? 256 : bytes[at];
    const height = bytes[at + 1] === 0 ? 256 : bytes[at + 1];
    expect(width).toBe(height);
    const length = view.getUint32(at + 8, true);
    const offset = view.getUint32(at + 12, true);
    expect(offset + length).toBeLessThanOrEqual(bytes.length);
    sizes.push(width);
  }
  return sizes.sort((a, b) => b - a);
}

let staticOut = "";
let assetsOut = "";

beforeAll(async () => {
  staticOut = await mkdtemp(join(tmpdir(), "slate-targets-static-"));
  assetsOut = await mkdtemp(join(tmpdir(), "slate-targets-assets-"));
  await buildStatic({ out: staticOut, quiet: true });
  const assets = await prepareAssets({ out: assetsOut });
  expect(assets).toBe(join(assetsOut, "assets"));
});

afterAll(async () => {
  await rm(staticOut, { recursive: true, force: true });
  await rm(assetsOut, { recursive: true, force: true });
});

describe("desktop packaging assets", () => {
  test("all four desktop targets are declared with their Bun target and artifact names", () => {
    expect(Object.keys(TARGETS).sort()).toEqual(["darwin-arm64", "darwin-x64", "linux-x64", "windows-x64"]);
    expect(TARGETS["linux-x64"]).toMatchObject({ bun: "bun-linux-x64", artifact: "Slate-linux-x64.AppImage" });
    expect(TARGETS["windows-x64"]).toMatchObject({ bun: "bun-windows-x64", artifact: "Slate-windows-x64.exe" });
    expect(TARGETS["darwin-arm64"]).toMatchObject({ bun: "bun-darwin-arm64", artifact: "Slate-macos-arm64.dmg", binary: "Slate" });
    expect(TARGETS["darwin-x64"]).toMatchObject({ bun: "bun-darwin-x64", artifact: "Slate-macos-x64.dmg" });
  });

  test("prepareAssets produces every file embedded in the executables", async () => {
    const assets = join(assetsOut, "assets");
    for (const file of ["app.js", "bridge.js", "index.html", "styles.css", "favicon.svg", "company-theme.example.json"]) {
      expect((await stat(join(assets, file))).size).toBeGreaterThan(0);
    }
    expect((await stat(join(assets, "app.js"))).size).toBeGreaterThan(20_000);
    const bridge = await readFile(join(assets, "bridge.js"), "utf8");
    expect(bridge.length).toBeGreaterThan(100);
    expect(bridge).toContain("slate-live");
    expect(bridge).not.toMatch(/^\s*import\s/m);
    expect((await stat(join(assets, "data", "icons-ic.json.gz"))).size).toBeGreaterThan(10_000);
    const samples = await readdir(join(assets, "samples"));
    expect(samples).toContain("moonbox.slate");
    expect(samples).toContain("shop-flow.slate");
    const docs = await readdir(join(assets, "docs"));
    expect(docs).toContain("index.json".replace("index.json", "README.md"));
    expect(docs).toContain("design-editor.md");
    expect(docs).toContain("changelog.md");
    expect(docs.every((file) => file.endsWith(".md"))).toBe(true);
  });

  test("the packaged desktop icon files are valid PNG, ICO and SVG", async () => {
    expect(await readPngSize(join(REPO_ROOT, "packaging", "app-icon.png"))).toEqual({ width: 1024, height: 1024 });
    const ico = new Uint8Array(await readFile(join(REPO_ROOT, "packaging", "app-icon.ico")));
    const sizes = icoSizes(ico);
    expect(sizes).toEqual([256, 128, 64, 48, 32, 16]);
    const svg = await readFile(join(REPO_ROOT, "packaging", "app-icon.svg"), "utf8");
    expect(svg).toContain("<svg");
    expect(svg).toContain('viewBox="0 0 1024 1024"');
    expect(svg).toContain("#f2b84b");
    expect(svg).toContain("#5a74ff");
  });

  test("the release workflow smoke-tests every desktop artifact with the shared script", async () => {
    const workflow = await readFile(join(REPO_ROOT, ".github", "workflows", "release.yml"), "utf8");
    expect(workflow).toContain("scripts/smoke.ts --exe dist/package/Slate-windows-x64.exe --host");
    expect(workflow).toContain("scripts/smoke.ts --exe dist/package/Slate-linux-x64.AppImage --host");
    expect(workflow).toContain('scripts/smoke.ts --exe "$mount/Slate.app/Contents/MacOS/Slate" --host');
    expect(workflow).toContain("bun run package --target=darwin-arm64");
    expect(workflow).toContain("bun run package --target=darwin-x64");
  });
});

describe("Android app and static asset contract", () => {
  test("manifest, resources and launcher icons match the app shell", async () => {
    const manifest = await readFile(join(REPO_ROOT, "android", "app", "src", "main", "AndroidManifest.xml"), "utf8");
    expect(manifest).toContain("android.permission.INTERNET");
    expect(manifest).toContain('android:name=".MainActivity"');
    expect(manifest).toContain('android:exported="true"');
    expect(manifest).toContain("android.intent.action.MAIN");
    expect(manifest).toContain("android.intent.category.LAUNCHER");
    expect(manifest).toContain("orientation|screenSize");
    expect(manifest).toContain("uiMode");
    expect(manifest).toContain('windowSoftInputMode="adjustResize"');
    expect(manifest).toContain("@mipmap/ic_launcher");
    expect(manifest).toContain("@style/Theme.Slate");

    const strings = await readFile(join(REPO_ROOT, "android", "app", "src", "main", "res", "values", "strings.xml"), "utf8");
    expect(strings).toContain('<string name="app_name">Slate</string>');
    const light = await readFile(join(REPO_ROOT, "android", "app", "src", "main", "res", "values", "themes.xml"), "utf8");
    const dark = await readFile(join(REPO_ROOT, "android", "app", "src", "main", "res", "values-night", "themes.xml"), "utf8");
    expect(light).toContain("Theme.Material.Light.NoActionBar");
    expect(dark).toContain("Theme.Material.NoActionBar");
    expect(light).not.toBe(dark);

    const expected: Record<string, number> = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
    for (const [density, size] of Object.entries(expected)) {
      for (const icon of ["ic_launcher.png", "ic_launcher_round.png"]) {
        const path = join(REPO_ROOT, "android", "app", "src", "main", "res", `mipmap-${density}`, icon);
        expect(await readPngSize(path)).toEqual({ width: size, height: size });
      }
    }
  });

  test("MainActivity serves a secure virtual origin and stays offline-capable", async () => {
    const java = await readFile(join(REPO_ROOT, "android", "app", "src", "main", "java", "pxnx", "slate", "MainActivity.java"), "utf8");
    expect(java).toContain('START_URL = "https://slate.local/"');
    expect(java).toContain('ASSET_HOST = "slate.local"');
    expect(java).toContain("shouldInterceptRequest");
    expect(java).toContain("setAllowFileAccess(false)");
    expect(java).toContain("setAllowContentAccess(false)");
    expect(java).toContain("MIXED_CONTENT_NEVER_ALLOW");
    expect(java).toContain("setJavaScriptEnabled(true)");
    expect(java).toContain("setDomStorageEnabled(true)");
    expect(java).toContain('"SlateAndroid"');
    expect(java).toContain("DOWNLOAD_HOOK");
    expect(java).toContain("a[download]");
    expect(java).toContain('"docs/index.json"');
    expect(java).toContain('"docs/" + slug + ".md"');
    expect(java).toContain('"data/icons-ic.json.gz"');
    expect(java).toContain('file.contains("..")');
    expect(java).toContain("not available in the Slate Android app");
    expect(java).toContain("GZIPOutputStream");
  });

  test("the static build contains every asset file MainActivity expects", async () => {
    const entries = await listDocs(join(REPO_ROOT, "docs"));
    for (const file of ["index.html", "styles.css", "app.js", "favicon.svg", "docs/index.json", "data/icons-ic.json.gz", "docs/assets/slate-lockup.svg"]) {
      expect((await stat(join(staticOut, file))).size).toBeGreaterThan(0);
    }
    for (const entry of entries) {
      const file = join(staticOut, "docs", `${entry.slug}.md`);
      expect((await stat(file)).size).toBeGreaterThan(20);
    }
    const index = await readFile(join(staticOut, "docs", "index.json"), "utf8");
    const parsed = JSON.parse(index) as Array<{ slug: string }>;
    expect(parsed.map((entry) => entry.slug)).toContain("design-editor");
    // Every docs API path the Android asset client maps is pre-rendered.
    for (const entry of parsed) {
      expect(entry.slug).toMatch(/^[a-z0-9_-]+$/i);
      expect(await Bun.file(join(staticOut, "docs", `${entry.slug}.md`)).exists()).toBe(true);
    }
  });

  test("the Android Gradle sync mirrors the static build and excludes packaging data", async () => {
    const gradle = await readFile(join(REPO_ROOT, "android", "app", "build.gradle.kts"), "utf8");
    expect(gradle).toContain("syncWebAssets");
    expect(gradle).toContain("dist/index.html is missing");
    expect(gradle).toContain('exclude("package/**", "vercel.json")');
    expect(gradle).toContain('applicationId = "pxnx.slate"');
    expect(gradle).toContain("minSdk = 24");
  });

  test("the Android payload checks app.js, docs, brand and icons in CI", async () => {
    const workflow = await readFile(join(REPO_ROOT, ".github", "workflows", "release.yml"), "utf8");
    for (const file of [
      "assets/index.html",
      "assets/styles.css",
      "assets/app.js",
      "assets/favicon.svg",
      "assets/docs/index.json",
      "assets/data/icons-ic.json",
    ]) {
      expect(workflow).toContain(file);
    }
    expect(workflow).toContain("assets/docs/index.json | grep -q");
  });
});

describe("smoke executable launcher", () => {
  test.skipIf(process.platform === "win32")("starts a target, reads its Local URL, runs checks and cleans up", async () => {
    const dir = await mkdtemp(join(tmpdir(), "slate-smoke-launcher-"));
    try {
      const launcher = join(dir, "launch-slate.sh");
      await writeFile(launcher, `#!/bin/sh\nexec "${process.execPath}" "${join(REPO_ROOT, "serve.ts")}" "$@"\n`);
      await chmod(launcher, 0o755);
      const result = await smokeExecutable(launcher, { args: ["--port", "0"], requireNetwork: false });
      expect(result.url).toMatch(/^http:\/\/localhost:\d+\/$/);
      expect(result.checks.length).toBeGreaterThanOrEqual(15);
      expect(result.log).toContain("Slate design editor");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test.skipIf(process.platform === "win32")("reports an executable that exits before it is ready", async () => {
    const dir = await mkdtemp(join(tmpdir(), "slate-smoke-fail-"));
    try {
      const launcher = join(dir, "fail.sh");
      await writeFile(launcher, "#!/bin/sh\necho 'cannot start' >&2\nexit 7\n");
      await chmod(launcher, 0o755);
      await expect(smokeExecutable(launcher, { timeoutMs: 5_000 })).rejects.toThrow(/exited with code 7|before it was ready/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
