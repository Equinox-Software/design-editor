// `slate diff`: pictures and a summary of what changed in a design, for pull requests.

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { findingChanges } from "../src/core/checks/compare-findings.ts";
import { compareDesigns } from "../src/core/editing/compare.ts";
import { diffHeadline, diffSummary, type PicturedScreen } from "../src/exchange/diff/diff-summary.ts";
import { drawTouched, touchedScreens } from "../src/exchange/diff/touched-screens.ts";
import { loadIcons } from "../workspace/icons.ts";
import { type Command, loadDesign, pathIn } from "./command.ts";
import { parseOptions } from "./options.ts";

const SUMMARY = "summary.md";

const slug = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);

export const diff: Command = {
  usage: "  slate diff <old.slate> <new.slate> [--out FOLDER]",
  async run(args, shell) {
    const { files, values } = parseOptions(args);
    if (files.length !== 2) throw new Error("diff needs the old and the new .slate file");
    const [before, after] = [await loadDesign(shell, files[0]), await loadDesign(shell, files[1])];
    const comparison = compareDesigns(before, after);
    const touched = touchedScreens(comparison);
    const findings = findingChanges(before, after, comparison);
    const { name } = after.root.length > 0 ? after : before;
    const out = values.get("out");
    if (out === undefined) {
      const bare = touched.map((screen): PicturedScreen => ({ screen, before: null, after: null }));
      await shell.print(diffSummary(name, bare, comparison, findings));
      return 0;
    }

    const folder = pathIn(shell, out);
    await mkdir(folder, { recursive: true });
    await loadIcons(before);
    await loadIcons(after);
    const pictured: PicturedScreen[] = [];
    for (const [index, screen] of touched.entries()) {
      const draw = async (side: "before" | "after"): Promise<string | null> => {
        const picture = drawTouched(side === "before" ? before : after, [screen], side);
        if (!picture) return null;
        const file = [String(index + 1).padStart(2, "0"), slug(screen.name), side].filter(Boolean).join("-");
        await writeFile(join(folder, `${file}.png`), picture.png);
        return `${file}.png`;
      };
      pictured.push({ screen, before: await draw("before"), after: await draw("after") });
    }
    await writeFile(join(folder, SUMMARY), diffSummary(name, pictured, comparison, findings), "utf8");
    await shell.print(`${diffHeadline(touched, findings)} → ${join(out, SUMMARY)}\n`);
    return 0;
  },
};
