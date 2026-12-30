import { describe, expect, test } from "bun:test";
import { isFontData, readFontFiles } from "../../src/core/design/fonts.ts";

const TRUETYPE = [0, 1, 0, 0];
const OPENTYPE = [..."OTTO"].map((letter) => letter.charCodeAt(0));

const fontFile = (name: string, size = 16, tag = TRUETYPE): File => {
  const bytes = new Uint8Array(size);
  bytes.set(tag);
  return new File([bytes], name);
};
const roles = async (...names: string[]): Promise<Record<string, string>> =>
  Object.fromEntries((await readFontFiles(names.map((name) => fontFile(name)))).map(({ role, name }) => [role, name]));

describe("font files", () => {
  test("are known by their first bytes, not by their name", () => {
    expect(isFontData(new Uint8Array(TRUETYPE))).toBe(true);
    expect(isFontData(new Uint8Array(OPENTYPE).buffer)).toBe(true);
    expect(isFontData(new TextEncoder().encode("wOF2"))).toBe(false);
    expect(isFontData(new Uint8Array())).toBe(false);
  });

  test("find their role by name", async () => {
    expect(await roles("Font-Regular.ttf", "Font-Bold.ttf", "Font-Italic.ttf", "Font-BoldItalic.ttf")).toEqual({
      regular: "Font-Regular.ttf",
      bold: "Font-Bold.ttf",
      italic: "Font-Italic.ttf",
      boldItalic: "Font-BoldItalic.ttf",
    });
  });

  test("of several weights the plainest wins, in any order", async () => {
    const expected = { regular: "Font.ttf", bold: "Font-Bold.ttf" };
    expect(await roles("Font.ttf", "Font-ExtraBold.ttf", "Font-Bold.ttf")).toEqual(expected);
    expect(await roles("Font-Bold.ttf", "Font-ExtraBold.ttf", "Font.ttf")).toEqual(expected);
  });

  test("a lone bold file is used for all text", async () => {
    expect(await roles("Font-Bold.ttf")).toEqual({ regular: "Font-Bold.ttf" });
  });

  test("are refused by name when they are something else or too large", async () => {
    await expect(readFontFiles([fontFile("Font.woff2", 16, [0x77, 0x4f, 0x46, 0x32])])).rejects.toThrow("Font.woff2 is no TrueType or OpenType font");
    await expect(readFontFiles([fontFile("Huge.ttf", 12_000_001)])).rejects.toThrow("Huge.ttf is larger than 12 MB");
  });

  test("none give none", async () => {
    expect(await readFontFiles([])).toEqual([]);
  });
});
