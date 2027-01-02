import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LONGEST_ANSWER } from "../../mcp/answer-size.ts";
import type { ToolOutput } from "../../mcp/tool.ts";
import { runTool, toolNamed } from "../../mcp/tools.ts";
import { designChecks } from "../../src/core/checks/checks.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import { commitVersion } from "../../workspace/versions/git.ts";

const WITH_MISTAKES = join(import.meta.dir, "../../samples/checks.slate");
const MOST_PICTURE_BYTES = 200_000;

const card = (name: string, y: number, color: string, more = ""): string => `  text "${name}" 16 ${y} 200 20 {
    size 14
    color ${color}
${more}    text "${name}"
  }
`;
const shop = (home: string, cart = card("Total", 16, "#111111")): string => `name "Shop"

requirement "R-1" title "See the offers"
requirement "R-2" title "Search the offers"
requirement "R-3" title "Pay by card"

frame "Home" 0 0 320 480 {
  start
  link "Cart"
${home}}
frame "Cart" 400 0 320 480 {
${cart}}
`;

let folder = "";
beforeAll(async () => void (folder = await mkdtemp(join(tmpdir(), "slate-review-"))));
afterAll(() => rm(folder, { recursive: true, force: true }));

const review = (path: string, since?: string): Promise<ToolOutput> => runTool(toolNamed("design_review")!, { path, ...(since ? { since } : {}) });
/** The messages listed as new problems. */
const newProblems = (text: string): string[] =>
  (text.split(/^New problems.*$/m)[1]?.split("\n\n")[0] ?? "")
    .split("\n")
    .filter((line) => /^(ERROR|WARNING) /.test(line))
    .map((line) => line.replace(/^\w+ \[\w+\] /, "").replace(/ \([\d.]+\)$/, ""));

describe("design_review", () => {
  test("names exactly the mistakes a change brought, one of each kind", async () => {
    const path = join(folder, "checks.slate");
    await Bun.write(path, 'name "Checks to try out"\n\nlanguage en\n');
    await commitVersion(folder, "Begin");
    const text = await Bun.file(WITH_MISTAKES).text();
    await Bun.write(path, text);
    const answer = await review(path);
    const planted = designChecks(parseDesign(text)).map(({ message }) => message);
    expect(planted).toHaveLength(12);
    expect(newProblems(answer.text).sort()).toEqual(planted.sort());
    expect(answer.text).toMatch(/^Compared with [0-9a-f]{7} "Begin" of \d{4}-\d\d-\d\d\.$/m);
    expect(answer.text).not.toContain("that were there before");
    expect(answer.image?.mimeType).toBe("image/png");
    expect(answer.image!.data.length).toBeLessThan(MOST_PICTURE_BYTES);
  }, 120_000);

  const withOffers = (color: string, tracks = '    tracks "R-1"\n'): string => card("Offers", 16, color, tracks);
  const PALE_CART = card("Total", 16, "#EEEEEE");

  test("tells old problems from new ones, and what is still to design", async () => {
    const path = join(folder, "offers.slate");
    await Bun.write(path, shop(withOffers("#111111"), PALE_CART));
    await commitVersion(folder, "Draw the shop");
    await Bun.write(path, shop(withOffers("#111111") + card("Hint", 60, "#DDDDDD"), PALE_CART));
    const { text } = await review(path);
    expect(text).toContain('- Home #0: "Hint" added\n');
    expect(newProblems(text)).toHaveLength(1);
    expect(text).toContain("Problems that were there before: 1,");
    expect(text).toContain("Open requirements that belong to these screens:\n- R-2: Search the offers\n- R-3: Pay by card\n");
  }, 120_000);

  test("names solved problems and lost requirements, since the last version or an older one", async () => {
    const path = join(folder, "solved.slate");
    await Bun.write(path, shop(withOffers("#111111")));
    const first = await commitVersion(folder, "Draw the shop");
    const withHint = shop(withOffers("#111111") + card("Hint", 60, "#DDDDDD"));
    await Bun.write(path, withHint);
    await commitVersion(folder, "Add a hint");
    await Bun.write(path, shop(withOffers("#111111", "")));
    const { text } = await review(path);
    expect(text).toContain("No new problems.");
    expect(text).toContain('Solved problems (1 error, 0 warnings):\n- [Contrast] Home: "Hint"');
    expect(text).toContain("Requirements that no layer covers any more:\n- R-1");

    await Bun.write(path, withHint);
    expect((await review(path)).text).toContain('"Draw the shop"');
    const since = (await review(path, first!.short)).text;
    expect(since).toContain(`Compared with ${first!.short}.`);
    expect(newProblems(since)).toHaveLength(1);
  }, 120_000);

  test("refuses a version that does not exist", async () => {
    const path = join(folder, "refused.slate");
    await Bun.write(path, shop(""));
    await expect(review(path, "nowhere")).rejects.toThrow('there is no version "nowhere"');
    await expect(review(path, "--output=x")).rejects.toThrow('there is no version "--output=x"');
  }, 120_000);

  test("counts everything as new without a version, and stays short for a large design", async () => {
    const path = join(folder, "large.slate");
    const pale = Array.from({ length: 20 }, (_, row) => card(`Text ${row}`, 16 + row * 22, "#EEEEEE")).join("");
    const screens = Array.from({ length: 60 }, (_, index) => `frame "Screen ${index}" ${index * 400} 0 320 480 {\n${pale}}\n`).join("");
    await Bun.write(path, `name "Large"\n\n${screens}`);
    const { text } = await review(path);
    expect(text).toStartWith("There is no other saved version, so everything counts as new.");
    expect(text).toContain("… 40 more");
    expect(text).toContain("The picture shows Screen 0, Screen 1, Screen 2.");
    expect(text.length).toBeLessThan(LONGEST_ANSWER);
  }, 120_000);
});
