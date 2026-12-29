// Packages Slate as a self-contained desktop launcher:
//   windows-x64  -> single .exe (assets embedded)
//   linux-x64    -> .AppImage (assets embedded)
//   darwin-arm64 / darwin-x64 -> .dmg containing Slate.app
// Run: bun run package --target linux-x64 (or via the release workflow).

import { chmod, cp, mkdir, readdir, rename, rm, symlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { readStylesheet } from "../server/stylesheet.ts";

const ROOT = resolve(import.meta.dir, "..");
const DIST = join(ROOT, "dist", "package");
const PKG = JSON.parse(await Bun.file(join(ROOT, "package.json")).text()) as { version: string };
const VERSION = PKG.version;
const ICON_PNG = join(ROOT, "packaging", "app-icon.png");
const ICON_ICO = join(ROOT, "packaging", "app-icon.ico");

export type TargetId = "windows-x64" | "linux-x64" | "darwin-arm64" | "darwin-x64";

export interface Target {
  id: TargetId;
  bun: string;
  binary: string;
  artifact: string;
}

export const TARGETS: Record<TargetId, Target> = {
  "windows-x64": { id: "windows-x64", bun: "bun-windows-x64", binary: "Slate.exe", artifact: "Slate-windows-x64.exe" },
  "linux-x64": { id: "linux-x64", bun: "bun-linux-x64", binary: "slate", artifact: "Slate-linux-x64.AppImage" },
  "darwin-arm64": { id: "darwin-arm64", bun: "bun-darwin-arm64", binary: "Slate", artifact: "Slate-macos-arm64.dmg" },
  "darwin-x64": { id: "darwin-x64", bun: "bun-darwin-x64", binary: "Slate", artifact: "Slate-macos-x64.dmg" },
};

function argValue(name: string): string | null {
  const args = process.argv.slice(2);
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === name) return args[index + 1] ?? null;
    if (args[index].startsWith(`${name}=`)) return args[index].slice(name.length + 1);
  }
  return null;
}

async function run(command: string[], options: { cwd?: string; env?: Record<string, string | undefined> } = {}): Promise<string> {
  const proc = Bun.spawn(command, { cwd: options.cwd ?? ROOT, env: { ...process.env, ...options.env }, stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
  if (code !== 0) throw new Error(`${command[0]} exited with ${code}\n${stderr.trim() || stdout.trim()}`);
  return stdout;
}

function version4(): string {
  const clean = VERSION.replace(/^v/, "").split("-")[0];
  const parts = clean.split(".").map((part) => Number.parseInt(part, 10) || 0);
  while (parts.length < 4) parts.push(0);
  return parts.slice(0, 4).join(".");
}

async function esc(value: string): Promise<string> {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Builds and collects the files embedded into every desktop executable. */
export async function prepareAssets(options: { root?: string; out?: string } = {}): Promise<string> {
  const root = resolve(options.root ?? ROOT);
  const assets = join(resolve(options.out ?? DIST), "assets");
  await rm(assets, { recursive: true, force: true });
  await mkdir(assets, { recursive: true });

  const client = await Bun.build({ entrypoints: [join(root, "src", "main.ts")], target: "browser", minify: true });
  if (!client.success) throw new Error(`client build failed\n${client.logs.map(String).join("\n")}`);
  await Bun.write(join(assets, "app.js"), client.outputs[0]);

  const bridge = await Bun.build({ entrypoints: [join(root, "src/features/live/live-bridge-entry.ts")], target: "browser", format: "iife", minify: true });
  if (!bridge.success) throw new Error(`bridge build failed\n${bridge.logs.map(String).join("\n")}`);
  await Bun.write(join(assets, "bridge.js"), bridge.outputs[0]);

  await Bun.write(join(assets, "styles.css"), await readStylesheet(join(root, "styles.css")));
  for (const file of ["index.html", "favicon.svg", "sw.js", "manifest.webmanifest", "company-theme.example.json"]) {
    await cp(join(root, file), join(assets, file));
  }
  if (await Bun.file(join(root, "company-theme.json")).exists()) {
    await cp(join(root, "company-theme.json"), join(assets, "company-theme.json"));
  }
  await cp(join(root, "icons"), join(assets, "icons"), { recursive: true });
  await cp(join(root, "fonts"), join(assets, "fonts"), { recursive: true });
  await cp(join(root, "data"), join(assets, "data"), { recursive: true });
  await cp(join(root, "samples"), join(assets, "samples"), { recursive: true });

  await mkdir(join(assets, "docs"), { recursive: true });
  for (const file of await readdir(join(root, "docs"))) {
    if (file.endsWith(".md")) await cp(join(root, "docs", file), join(assets, "docs", file));
  }
  return assets;
}

async function compile(target: Target, assets: string, outfile: string): Promise<void> {
  const args = [
    "build",
    join(ROOT, "serve.ts"),
    "--compile",
    `--target=${target.bun}`,
    `--asset=${assets}`,
    "--no-compile-autoload-dotenv",
    "--outfile",
    outfile,
  ];
  if (target.id === "windows-x64" && process.platform === "win32") {
    args.push(
      `--windows-icon=${ICON_ICO}`,
      "--windows-title=Slate",
      "--windows-publisher=Equinox Software",
      "--windows-description=Slate visual design editor",
      `--windows-version=${version4()}`,
      "--windows-copyright=Equinox Software",
    );
  }
  await run([process.execPath, ...args]);
  if (target.id !== "windows-x64") await chmod(outfile, 0o755);
}

async function packageLinux(target: Target, binary: string): Promise<string> {
  const appDir = join(DIST, `${target.id}.AppDir`);
  const binDir = join(appDir, "usr", "bin");
  await mkdir(binDir, { recursive: true });
  await cp(binary, join(binDir, "slate"));
  await chmod(join(binDir, "slate"), 0o755);

  const appRun = join(appDir, "AppRun");
  await Bun.write(
    appRun,
    [
      "#!/bin/sh",
      'HERE="$(dirname "$(readlink -f "$0")")"',
      'exec "$HERE/usr/bin/slate" "$@"',
      "",
    ].join("\n"),
  );
  await chmod(appRun, 0o755);

  await Bun.write(
    join(appDir, "slate.desktop"),
    [
      "[Desktop Entry]",
      "Type=Application",
      "Name=Slate",
      "Comment=Visual design editor with readable text designs",
      "Exec=slate %U",
      "Icon=slate",
      "Terminal=false",
      "Categories=Graphics;Development;",
      "StartupWMClass=slate",
      "",
    ].join("\n"),
  );
  await cp(ICON_PNG, join(appDir, "slate.png"));
  await cp(ICON_PNG, join(appDir, ".DirIcon"));

  const tool = process.env.APPIMAGETOOL || Bun.which("appimagetool");
  if (!tool) throw new Error("appimagetool is required to build the AppImage (set APPIMAGETOOL or install appimagetool on PATH)");
  await chmod(tool, 0o755).catch(() => {});
  const output = join(DIST, target.artifact);
  await rm(output, { force: true });
  await run([tool, appDir, output], { env: { ARCH: "x86_64", APPIMAGE_EXTRACT_AND_RUN: "1" } });
  await chmod(output, 0o755);
  await rm(appDir, { recursive: true, force: true });
  return output;
}

async function makeIcns(work: string): Promise<string> {
  const iconset = join(work, "AppIcon.iconset");
  await mkdir(iconset, { recursive: true });
  for (const size of [16, 32, 128, 256, 512]) {
    await run(["sips", "-z", String(size), String(size), ICON_PNG, "--out", join(iconset, `icon_${size}x${size}.png`)]);
    await run(["sips", "-z", String(size * 2), String(size * 2), ICON_PNG, "--out", join(iconset, `icon_${size}x${size}@2x.png`)]);
  }
  const icns = join(work, "AppIcon.icns");
  await run(["iconutil", "-c", "icns", iconset, "-o", icns]);
  return icns;
}

async function packageMac(target: Target, binary: string): Promise<string> {
  if (process.platform !== "darwin") throw new Error("macOS DMG builds need macOS (iconutil, codesign and hdiutil)");
  const work = join(DIST, target.id);
  const app = join(work, "Slate.app");
  const contents = join(app, "Contents");
  const macos = join(contents, "MacOS");
  const resources = join(contents, "Resources");
  await mkdir(macos, { recursive: true });
  await mkdir(resources, { recursive: true });
  await cp(binary, join(macos, "Slate"));
  await chmod(join(macos, "Slate"), 0o755);
  await cp(await makeIcns(work), join(resources, "AppIcon.icns"));
  await Bun.write(join(contents, "PkgInfo"), "APPL????");

  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key><string>en</string>
  <key>CFBundleDisplayName</key><string>Slate</string>
  <key>CFBundleExecutable</key><string>Slate</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundleIdentifier</key><string>com.equinox.slate</string>
  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
  <key>CFBundleName</key><string>Slate</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>${await esc(VERSION)}</string>
  <key>CFBundleVersion</key><string>${await esc(VERSION)}</string>
  <key>LSApplicationCategoryType</key><string>public.app-category.graphics-design</string>
  <key>LSMinimumSystemVersion</key><string>11.0</string>
  <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>
`;
  await Bun.write(join(contents, "Info.plist"), plist);

  await run(["codesign", "--force", "--deep", "--sign", "-", app]).catch((error) => {
    console.warn(`warning: ad-hoc codesign failed: ${error instanceof Error ? error.message : String(error)}`);
  });

  const stage = join(work, "dmg");
  await mkdir(stage, { recursive: true });
  await cp(app, join(stage, "Slate.app"), { recursive: true });
  await symlink("/Applications", join(stage, "Applications"));
  const output = join(DIST, target.artifact);
  await rm(output, { force: true });
  await run(["hdiutil", "create", "-volname", "Slate", "-srcfolder", stage, "-ov", "-format", "UDZO", output]);
  await rm(work, { recursive: true, force: true });
  return output;
}

async function main(): Promise<void> {
  const rawTarget = argValue("--target") ?? process.argv.slice(2).find((arg) => !arg.startsWith("-"));
  const target = rawTarget ? TARGETS[rawTarget as TargetId] : undefined;
  if (!target) {
    throw new Error(`usage: bun run package --target <${Object.keys(TARGETS).join("|")}>`);
  }
  await mkdir(DIST, { recursive: true });
  const work = join(DIST, target.id);
  await rm(work, { recursive: true, force: true });
  await mkdir(work, { recursive: true });
  console.log(`Packaging Slate ${VERSION} for ${target.id}...`);
  const assets = await prepareAssets();
  const binary = join(work, target.binary);
  await compile(target, assets, binary);

  let artifact: string;
  if (target.id === "windows-x64") {
    const output = join(DIST, target.artifact);
    await rm(output, { force: true });
    await rename(binary, output);
    await rm(work, { recursive: true, force: true });
    artifact = output;
  } else if (target.id === "linux-x64") {
    artifact = await packageLinux(target, binary);
    await rm(work, { recursive: true, force: true });
  } else {
    artifact = await packageMac(target, binary);
  }
  await rm(assets, { recursive: true, force: true });
  console.log(`Built ${artifact}`);
}

if (import.meta.main) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
