import { describe, expect, test } from "bun:test";
import { createDoc, createNode, type DesignDoc } from "../../../src/core/design/model.ts";
import { exportCode } from "../../../src/exchange/web/export-code.ts";
import { readSamples } from "./designs.ts";

function designWith(tokens: Record<string, string>, name = "Brand"): DesignDoc {
  const doc = createDoc(name);
  doc.tokens = tokens;
  const title = createNode("text", { text: "Title", fontSize: 32, fontWeight: 700, lineHeight: 1.2 });
  const body = createNode("text", { text: "A longer text for the page", y: 60, fontSize: 16, fontWeight: 400 });
  doc.root.push(createNode("frame", { name: "Home", fill: tokens.bg ? "@bg" : "#FFFFFF", children: [title, body] }));
  return doc;
}
const BRAND = { bg: "#FAFAFA", surface: "#FFFFFF", ink: "#111111", primary: "#1F3BBF", "on-primary": "#FFFFFF", danger: "#B3261E", sunny: "#F2B84B" };
const themeOf = (doc: DesignDoc, format: "css" | "json" | "mui-theme" | "daisyui-theme"): string => exportCode(doc, format).text;

describe("the theme of a design", () => {
  test("has every token as a CSS custom property", () => {
    const css = themeOf(designWith(BRAND), "css");
    expect(css).toContain(":root {");
    for (const [token, value] of Object.entries(BRAND)) expect(css).toMatch(new RegExp(`--[\\w-]*${token}: ${value};`));
  });

  test("knows tokens that name others", () => {
    const doc = designWith({ blue: "#1F3BBF", primary: "@blue" });
    expect(themeOf(doc, "css")).toContain("--color-primary: var(--color-blue);");
    expect(themeOf(doc, "mui-theme")).toContain('main: "#1F3BBF"');
  });

  test("is valid JSON with colors and text styles", () => {
    const json = JSON.stringify(JSON.parse(themeOf(designWith(BRAND), "json")));
    expect(json).toContain("#1F3BBF");
    expect(json).toContain('"h1"');
  });

  test("fills the palette of MUI and keeps other colors under their names", () => {
    const theme = themeOf(designWith(BRAND), "mui-theme");
    expect(theme).toContain('primary: { main: "#1F3BBF", contrastText: "#FFFFFF" }');
    expect(theme).toContain('error: { main: "#B3261E"');
    expect(theme).toContain('sunny: "#F2B84B"');
    expect(theme).toContain('declare module "@mui/material/styles"');
  });

  test("gives daisyUI all of its colors", () => {
    const css = themeOf(designWith(BRAND), "daisyui-theme");
    const names = ["primary", "secondary", "accent", "neutral", "info", "success", "warning", "error"].flatMap((name) => [name, `${name}-content`]);
    for (const name of ["base-100", "base-200", "base-300", "base-content", ...names]) expect(css.match(new RegExp(`--color-${name}:`, "g"))).toHaveLength(1);
    expect(css).toContain("--color-primary: #1F3BBF;");
    expect(css).toContain("--color-sunny: #F2B84B;");
    expect(css).toContain("color-scheme: light;");
  });

  test("is dark when the design is", () => {
    const doc = designWith({ bg: "#0B1220", ink: "#F5F7FA" });
    expect(themeOf(doc, "mui-theme")).toContain('mode: "dark"');
    expect(themeOf(doc, "daisyui-theme")).toContain("color-scheme: dark;");
  });

  test("lets no name or value out of its place", () => {
    const doc = designWith({ primary: "red; } body { display: none", "a */ b": "#123456" }, 'Evil */ } "; alert(1) //\n');
    for (const format of ["css", "daisyui-theme"] as const) {
      const css = themeOf(doc, format);
      expect(css).not.toContain("display: none");
      expect(css.match(/\*\//g)?.length).toBe(css.match(/\/\*/g)?.length);
    }
    expect(() => JSON.parse(themeOf(doc, "json"))).not.toThrow();
    expect(() => new Bun.Transpiler({ loader: "ts" }).transformSync(themeOf(doc, "mui-theme"))).not.toThrow();
  });

  test("parses for every sample", async () => {
    const transpiler = new Bun.Transpiler({ loader: "ts" });
    for (const [, doc] of await readSamples()) {
      expect(() => transpiler.transformSync(themeOf(doc, "mui-theme"))).not.toThrow();
      expect(() => JSON.parse(themeOf(doc, "json"))).not.toThrow();
    }
  });
});
