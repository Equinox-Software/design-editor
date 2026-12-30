// The icons that come with Slate, for drawing designs outside of a page.

import { join } from "node:path";
import { icons } from "../src/core/icons/icons.ts";
import type { DesignDoc, IconRef } from "../src/core/design/model.ts";
import { MUI_SET } from "../src/core/icons/mui-icons.ts";
import { embeddedFile } from "./assets.ts";
import { walkNodes } from "../src/core/design/tree.ts";
import { iconKey } from "../src/core/icons/icon-ref.ts";
import { parseIconSet } from "../src/core/icons/icon-set.ts";

const FILE = "data/icons-ic.json.gz";

let bundled: Promise<void> | null = null;

async function readBundled(): Promise<void> {
  const file = embeddedFile(FILE) ?? Bun.file(join(import.meta.dir, "..", FILE));
  icons.useSet(parseIconSet(new TextDecoder().decode(Bun.gunzipSync(await file.arrayBuffer()))));
}

/** Loads what a design needs for its icons, and returns those only the internet has. */
export async function loadIcons(design: DesignDoc): Promise<string[]> {
  const used = new Map<string, IconRef>();
  walkNodes(design.root, ({ icon }) => {
    if (icon) used.set(iconKey(icon), icon);
  });
  if ([...used.values()].some(({ set }) => set === MUI_SET)) await (bundled ??= readBundled());
  return [...used].filter(([, icon]) => !icons.glyph(icon)).map(([key]) => key);
}
