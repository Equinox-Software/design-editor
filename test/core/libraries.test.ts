import { describe, expect, test } from "bun:test";
import { allTokens, createDoc, imageOf, resolveColor } from "../../src/core/model.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { mastersOf } from "../../src/core/instances.ts";
import { parseWithLibraries, resolveLibraryPath } from "../../src/core/library.ts";
import { designChecks } from "../../src/core/checks.ts";

const PICTURE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z0i8AAAAASUVORK5CYII=";

const LIBRARY = `name "Design system"

token accent #112233

image-data "logo.png" ${PICTURE}

frame "Button" 0 0 120 40 {
  master "Button"
  fill @accent
  text "Label" 8 10 100 20 {
    text "Button"
  }
  rect "Logo" 4 4 16 16 {
    image "logo.png"
  }
}
`;

const SYSTEM = `name "Nested"

token size #22

frame "Badge" 0 0 80 24 {
  master "Badge"
  fill @accent
  text "Label" 0 2 80 20 {
    text "Badge"
  }
}
`;

const HOME = `name "Home"

use "../design-system.slate"

token ink #010203

frame "Screen" 0 0 320 480 {
  frame "Save" 20 20 120 40 {
    instance "Button"
    set "" fill #445566
  }
}
`;

const readMap = (files: Record<string, string>) => async (path: string): Promise<string | null> => files[path] ?? null;

describe("shared libraries", () => {
  test("resolves relative library paths and rejects escapes", () => {
    expect(resolveLibraryPath("screens/home.slate", "../design-system.slate")).toBe("design-system.slate");
    expect(resolveLibraryPath("screens/home.slate", "./tokens.slate")).toBe("screens/tokens.slate");
    expect(resolveLibraryPath("home.slate", "design-system.slate")).toBe("design-system.slate");
    expect(resolveLibraryPath("screens/home.slate", "../../outside.slate")).toBeNull();
    expect(resolveLibraryPath("screens/home.slate", "/absolute.slate")).toBeNull();
    expect(resolveLibraryPath("screens/home.slate", "C:/evil.slate")).toBeNull();
  });

  test("tokens, masters and pictures come from the library", async () => {
    const doc = await parseWithLibraries(HOME, "screens/home.slate", readMap({ "design-system.slate": LIBRARY }));
    expect(doc.library?.errors).toEqual([]);
    expect(doc.library?.files).toEqual(["design-system.slate"]);
    expect(resolveColor(doc, "@accent")).toBe("#112233");
    expect(resolveColor(doc, "@ink")).toBe("#010203");
    expect(allTokens(doc)).toMatchObject({ accent: "#112233", ink: "#010203" });
    expect(mastersOf(doc).get("Button")).toBeDefined();

    const save = doc.root[0].children[0];
    expect(save.instance).toBe("Button");
    expect(save.fill).toBe("#445566");
    expect(save.children.some((child) => child.name === "Label" && child.text === "Button")).toBe(true);
    const logo = save.children.find((child) => child.name === "Logo")!;
    expect(imageOf(doc, logo)).toBe(PICTURE);

    // Local ids are filled in; serialization keeps the use directive and the copy.
    const saved = serializeDesign(doc);
    expect(saved).toContain('use "../design-system.slate"');
    expect(saved).toContain('instance "Button"');
    expect(saved).not.toContain("token accent");
    const again = await parseWithLibraries(saved, "screens/home.slate", readMap({ "design-system.slate": LIBRARY }));
    expect(again.root[0].children[0].children.length).toBe(save.children.length);
  });

  test("local tokens override library tokens and nested libraries merge", async () => {
    const system = `name "System"\nuse "../shared/base.slate"\nframe "Badge" 0 0 80 24 {\n  master "Badge"\n  fill @accent\n  text "Label" 0 2 80 20 {\n    text "Badge"\n  }\n}\n`;
    const base = LIBRARY;
    const home = `name "Home"\nuse "../shared/system.slate"\ntoken accent #aa0000\nframe "Screen" 0 0 320 480 {\n  frame "Badge copy" 0 0 80 24 {\n    instance "Badge"\n  }\n}\n`;
    const doc = await parseWithLibraries(home, "screens/home.slate", readMap({
      "shared/system.slate": system,
      "shared/base.slate": base,
    }));
    expect(doc.library?.errors).toEqual([]);
    expect(resolveColor(doc, "@accent")).toBe("#aa0000");
    expect(mastersOf(doc).get("Badge")).toBeDefined();
    expect(mastersOf(doc).get("Button")).toBeDefined();
    expect(doc.root[0].children[0].children.length).toBeGreaterThan(0);
  });

  test("missing, broken and recursive libraries become warnings", async () => {
    const doc = await parseWithLibraries(
      `name "Home"\nuse "missing.slate"\nframe "Screen" 0 0 100 100 {\n}\n`,
      "home.slate",
      readMap({}),
    );
    expect(doc.root).toHaveLength(1);
    expect(doc.library?.errors[0]).toContain("missing.slate");
    expect(designChecks(doc).some((finding) => finding.kind === "Libraries")).toBe(true);

    const broken = await parseWithLibraries(`name "Home"\nuse "bad.slate"\n`, "home.slate", readMap({ "bad.slate": "not a design" }));
    expect(broken.library?.errors[0]).toMatch(/not a valid design/);

    const cycle = await parseWithLibraries(
      `name "Home"\nuse "a.slate"\n`,
      "home.slate",
      readMap({ "a.slate": `name "A"\nuse "b.slate"\n`, "b.slate": `name "B"\nuse "a.slate"\n` }),
    );
    expect(cycle.library?.errors.some((error) => error.includes("recursively"))).toBe(true);
  });

  test("a use directive in a standalone file warns instead of failing", async () => {
    const doc = await parseWithLibraries(HOME, null, readMap({}));
    expect(doc.library?.errors[0]).toContain("needs an open project file");
    expect(parseDesign('name "X"\nuse "a.slate"\n').uses).toEqual(["a.slate"]);
  });

  test("use lines round-trip in order", () => {
    const source = `name "Home"\n\nuse "a.slate"\nuse "b.slate"\n\nframe "A" 0 0 10 10 {\n}\n`;
    const doc = parseDesign(source);
    expect(doc.uses).toEqual(["a.slate", "b.slate"]);
    expect(serializeDesign(doc)).toBe(source);
  });
});
