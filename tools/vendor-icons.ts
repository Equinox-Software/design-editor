// Builds data/icons-ic.json.gz, the bundled copy of Iconify's "ic" set, from
// the extracted @iconify-json/ic package.
//
// Usage:
//   curl -sL https://registry.npmjs.org/@iconify-json/ic/-/ic-<version>.tgz | tar xz -C /tmp
//   bun run tools/vendor-icons.ts /tmp/package

import { join } from "node:path";

const packageDir = process.argv[2];
if (!packageDir) {
  console.error("usage: bun run tools/vendor-icons.ts <extracted @iconify-json/ic>");
  process.exit(2);
}
const { version, license } = await Bun.file(join(packageDir, "package.json")).json();
const { prefix, width, height, icons, aliases } = await Bun.file(join(packageDir, "icons.json")).json();
const out = join(import.meta.dir, "..", "data", `icons-${prefix}.json.gz`);
const json = JSON.stringify({ prefix, version, license, width, height, icons, aliases });
await Bun.write(out, Bun.gzipSync(new TextEncoder().encode(json), { level: 9 }));
console.log(`wrote ${out}: ${Object.keys(icons).length} icons, version ${version}`);
