// styles.css only lists the stylesheets of the editor's areas. Browsers get
// them joined, as one request instead of dozens.

import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const IMPORT = /^@import "(\.\/[^"]+)";$/gm;

export async function readStylesheet(path: string): Promise<string> {
  const list = await readFile(path, "utf8");
  const parts = await Promise.all([...list.matchAll(IMPORT)].map(([, file]) => readFile(join(dirname(path), file), "utf8")));
  return list.replace(IMPORT, () => parts.shift()!);
}
