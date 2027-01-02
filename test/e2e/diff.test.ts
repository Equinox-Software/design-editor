import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { runCli } from "../../cli/cli.ts";

const examples = join(import.meta.dir, "diff");
const stored = join(examples, "expected");
const [OLD, NEW] = [join(examples, "old.slate"), join(examples, "new.slate")];

let folder = "";
beforeAll(async () => void (folder = await mkdtemp(join(tmpdir(), "slate-diff-"))));
afterAll(() => rm(folder, { recursive: true, force: true }));

async function diff(...args: string[]): Promise<{ code: number; out: string; err: string }> {
  const printed = { out: "", err: "" };
  const code = await runCli(["diff", ...args], {
    cwd: folder,
    out: (data) => void (printed.out += String(data)),
    err: (text) => void (printed.err += text),
  });
  return { code, ...printed };
}

const filesIn = async (dir: string): Promise<string[]> => (await readdir(dir)).sort();
const bytesOf = async (dir: string, file: string): Promise<Buffer> => Buffer.from(await Bun.file(join(dir, file)).arrayBuffer());

/** Size and pixels of a picture, which are the same however well it was compressed. */
function pixelsOf(png: Buffer): string {
  const start = png.indexOf("IDAT");
  const rows = inflateSync(png.subarray(start + 4, start + 4 + png.readUInt32BE(start - 4)));
  return `${png.readUInt32BE(16)} × ${png.readUInt32BE(20)}: ${Bun.hash(rows)}`;
}

describe("slate diff", () => {
  test("shows added, moved, renamed and removed layers as in the stored example", async () => {
    const { code, out } = await diff(OLD, NEW, "--out", "changes");
    expect([code, out]).toEqual([0, `4 screens changed · 1 new problem → ${join("changes", "summary.md")}\n`]);
    const made = join(folder, "changes");
    if (process.env.UPDATE_PICTURES) for (const file of await filesIn(made)) await Bun.write(join(stored, file), await bytesOf(made, file));
    expect(await filesIn(made)).toEqual(await filesIn(stored));
    const hint = "Look at them after UPDATE_PICTURES=1 bun test test/e2e/diff.test.ts";
    for (const file of await filesIn(stored)) {
      const [now, before] = [await bytesOf(made, file), await bytesOf(stored, file)];
      const read = (bytes: Buffer): string => (file.endsWith(".png") ? pixelsOf(bytes) : bytes.toString("utf8"));
      expect([file, read(now)], hint).toEqual([file, read(before)]);
    }
  });

  test("gives the same bytes for the same files", async () => {
    await diff(OLD, NEW, "--out", "first");
    await diff(OLD, NEW, "--out", "second");
    const files = await filesIn(join(folder, "first"));
    expect(files).toEqual(await filesIn(join(folder, "second")));
    for (const file of files)
      expect([file, (await bytesOf(join(folder, "first"), file)).equals(await bytesOf(join(folder, "second"), file))]).toEqual([file, true]);
  });

  test("compares a new design with an empty file, and prints without a folder", async () => {
    await Bun.write(join(folder, "empty.slate"), "");
    const { code, out } = await diff("empty.slate", NEW);
    expect(code).toBe(0);
    expect(out).toContain("5 screens added · 2 new problems\n");
    expect(out).toContain("## Cart (added)");
    expect(out).not.toContain("![");
    expect((await diff(NEW, "empty.slate")).out).toStartWith("# Changes of Small shop\n\n5 screens removed · no new problems");
    expect((await diff(NEW, NEW)).out).toBe("# Changes of Small shop\n\nNo screen changed · no new problems\n");
  });

  test("shows a screen whose color changed elsewhere", async () => {
    await Bun.write(join(folder, "recolored.slate"), (await Bun.file(OLD).text()).replace("#4661E0", "#1F3BBF"));
    const { out } = await diff(OLD, "recolored.slate");
    expect(out).toContain("3 screens changed");
    expect(out).toContain("| `accent` | `#4661E0` | `#1F3BBF` |");
  });

  test("takes text of a design as text, and notifies nobody", async () => {
    await Bun.write(join(folder, "text.slate"), 'name "A <b> & @team #1 *x*"\nframe "Home" 0 0 320 480 {\n}\n');
    expect((await diff(OLD, "text.slate")).out).toStartWith("# Changes of A &#60;b> &#38; &#64;team \\#1 \\*x\\*\n");
  });

  test("needs two files", async () => {
    const { code, err } = await diff(OLD);
    expect(code).not.toBe(0);
    expect(err).toContain("diff needs the old and the new .slate file");
  });
});
