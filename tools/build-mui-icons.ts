// Builds design-editor/data/mui-icons.json.gz from an extracted
// @mui/icons-material package: the SVG children of every icon, per theme
// variant, keyed by the MUI export name.
//
// Usage:
//   curl -sL https://registry.npmjs.org/@mui/icons-material/-/icons-material-<version>.tgz | tar xz -C /tmp
//   bun run design-editor/tools/build-mui-icons.ts /tmp/package [out.json.gz]

import { readFileSync } from "node:fs";
import { join } from "node:path";

export const MUI_VARIANTS = ["filled", "outlined", "rounded", "sharp", "twoTone"] as const;
export type MuiVariant = (typeof MUI_VARIANTS)[number];

const VARIANT_SUFFIX: Record<Exclude<MuiVariant, "filled">, string> = {
  outlined: "Outlined",
  rounded: "Rounded",
  sharp: "Sharp",
  twoTone: "TwoTone",
};

export interface MuiIconData {
  version: string;
  source: string;
  icons: Record<string, Partial<Record<MuiVariant, string>>>;
}

function variantOf(name: string): { base: string; variant: MuiVariant } {
  for (const variant of MUI_VARIANTS) {
    if (variant === "filled") continue;
    const suffix = VARIANT_SUFFIX[variant];
    if (name.endsWith(suffix) && name.length > suffix.length) return { base: name.slice(0, -suffix.length), variant };
  }
  return { base: name, variant: "filled" };
}

/** The SVG children of one icon module, in source order. */
export function iconMarkup(source: string): string {
  const parts: string[] = [];
  for (const match of source.matchAll(/_jsx\("(\w+)",\s*\{([^}]*)\}/gs)) {
    const attrs: string[] = [];
    for (const attr of match[2].matchAll(/(\w+):\s*"([^"]*)"/g)) attrs.push(`${attr[1]}="${attr[2]}"`);
    parts.push(`<${match[1]}${attrs.length > 0 ? ` ${attrs.join(" ")}` : ""}/>`);
  }
  return parts.join("");
}

export function buildMuiData(packageDir: string, version: string): MuiIconData {
  const icons: MuiIconData["icons"] = {};
  const glob = new Bun.Glob("*.mjs");
  const names: string[] = [];
  for (const file of glob.scanSync({ cwd: packageDir, onlyFiles: true })) {
    const name = file.slice(0, -4);
    if (/^[A-Z][A-Za-z0-9]*$/.test(name)) names.push(name);
  }
  for (const name of names.sort()) {
    const markup = iconMarkup(readFileSync(join(packageDir, `${name}.mjs`), "utf8"));
    const { base, variant } = variantOf(name);
    if (markup === "") continue;
    (icons[base] ??= {})[variant] = markup;
  }
  const sorted: MuiIconData["icons"] = {};
  for (const name of Object.keys(icons).sort()) sorted[name] = icons[name];
  return { version, source: "@mui/icons-material", icons: sorted };
}

if (import.meta.main) {
  const packageDir = process.argv[2];
  if (!packageDir) {
    console.error("usage: bun run design-editor/tools/build-mui-icons.ts <extracted @mui/icons-material> [out.json.gz]");
    process.exit(2);
  }
  const manifest = (await Bun.file(join(packageDir, "package.json")).json()) as { version?: string };
  const data = buildMuiData(packageDir, manifest.version ?? "unknown");
  const out = process.argv[3] ?? join(import.meta.dir, "..", "data", "mui-icons.json.gz");
  await Bun.write(out, Bun.gzipSync(new TextEncoder().encode(JSON.stringify(data))));
  const count = Object.keys(data.icons).length;
  console.log(`wrote ${out}: ${count} icons from ${data.source} ${data.version}`);
}
