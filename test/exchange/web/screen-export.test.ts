import { describe, expect, test } from "bun:test";
import { createComponentLayer } from "../../../src/core/components/component-layers.ts";
import type { ComponentId } from "../../../src/core/components/components.ts";
import { createDoc, createNode, type DesignDoc, type DesignNode, textOfNode } from "../../../src/core/design/model.ts";
import { walkNodes } from "../../../src/core/design/tree.ts";
import { serializeDesign } from "../../../src/core/format/serialize.ts";
import { parseDesign } from "../../../src/core/format/parse.ts";
import { exportCode } from "../../../src/exchange/web/export-code.ts";
import { allComponents, readSample, readSamples } from "./designs.ts";

type Screens = "react" | "daisyui";

function screenOf(children: DesignNode[], more: Partial<DesignNode> = {}): DesignDoc {
  const doc = createDoc("Test");
  doc.root.push(createNode("frame", { name: "Home", w: 400, h: 600, children, ...more }));
  return doc;
}
const codeOf = (doc: DesignDoc, format: Screens): string => exportCode(doc, format).text;
/** Without line breaks, so that a test does not depend on the length of lines. */
const flat = (doc: DesignDoc, format: Screens): string => codeOf(doc, format).replace(/\s+/g, " ");
const parse = (tsx: string): string => new Bun.Transpiler({ loader: "tsx" }).transformSync(tsx);
const box = (more: Partial<DesignNode>): DesignNode => createNode("frame", { name: "Box", w: 100, h: 40, fill: "#EEEEEE", ...more });

describe("the code of screens", () => {
  test("parses for all samples and components", async () => {
    const docs = [...(await readSamples()), ["components", allComponents()] as const];
    for (const [name, doc] of docs) {
      expect(() => parse(codeOf(doc, "react")), name).not.toThrow();
      const open: string[] = [];
      for (const [, isEnd, tag] of codeOf(doc, "daisyui")
        .replaceAll(/<!--[\s\S]*?-->/g, "")
        .matchAll(/<(\/?)([a-z][\w-]*)(?:"[^"]*"|[^>"])*>/g)) {
        if (["br", "img", "input", "hr"].includes(tag)) continue;
        if (isEnd) expect([name, open.pop()]).toEqual([name, tag]);
        else open.push(tag);
      }
      expect([name, open]).toEqual([name, []]);
    }
  });

  test("imports what it uses from MUI, and nothing else", async () => {
    for (const [, doc] of await readSamples()) {
      const code = codeOf(doc, "react");
      const imported = code
        .match(/import \{([^}]*)\} from "@mui\/material"/)![1]
        .split(",")
        .map((name) => name.trim());
      const used = new Set([...code.matchAll(/<([A-Z]\w*)/g)].map(([, name]) => name));
      for (const name of imported.filter(Boolean)) expect(used).toContain(name);
      const all = [...code.matchAll(/import (?:\{([^}]*)\}|(\w+)) from/g)].flatMap(([, many, one]) =>
        one ? [one] : many.split(",").map((name) => name.trim()),
      );
      for (const name of used) expect(all).toContain(name);
    }
  });

  test("keeps every text of the samples", async () => {
    for (const name of ["shop-flow", "dashboard", "settings-page"]) {
      const doc = await readSample(name);
      const [react, daisy] = [flat(doc, "react"), flat(doc, "daisyui").replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&amp;", "&")];
      walkNodes(doc.root, (node) => {
        if (node.type !== "text" || !node.visible) return;
        const text = textOfNode(node).replace(/\s+/g, " ").trim();
        expect(react.replaceAll('\\"', '"')).toContain(text);
        expect(daisy).toContain(text);
      });
    }
  });

  test("is the same for the same design", async () => {
    const doc = await readSample("dashboard");
    const again = parseDesign(serializeDesign(doc));
    for (const format of ["react", "daisyui"] as const) expect(codeOf(again, format)).toBe(codeOf(doc, format));
  });
});

describe("stacks", () => {
  const stack = { dir: "row" as const, gap: 8, pad: 16 };

  test("become flex boxes with gap and padding", () => {
    const doc = screenOf([box({ name: "One" }), box({ name: "Two" })], { stack });
    expect(flat(doc, "react")).toMatch(/direction="row" sx=\{\{[^}]*gap: 1, p: 2/);
    expect(flat(doc, "daisyui")).toMatch(/class="[^"]*flex [^"]*gap-2 p-4/);
  });

  test("tell fill, fixed and hug apart", () => {
    const children = [
      box({ name: "Fixed", w: 120 }),
      box({ name: "Fill", sizing: { x: "fill" } }),
      box({ name: "Hug", sizing: { x: "hug" }, stack, children: [createNode("text", { text: "Inside" })] }),
    ];
    const [fixed, fill, hug] = flat(screenOf(children, { stack }), "react")
      .split(/<(?:Box|Stack)/)
      .slice(2);
    expect(fixed).toContain("width: 120, flexShrink: 0");
    expect(fill).toContain("flex: 1, minWidth: 0");
    expect(hug.split(">")[0]).not.toMatch(/ width:|flex: 1/);
    const daisy = flat(screenOf(children, { stack }), "daisyui");
    expect(daisy).toContain("w-30 shrink-0");
    expect(daisy).toContain("min-w-0 flex-1");
  });

  test("that wrap equal boxes become a grid", () => {
    const cards = Array.from({ length: 4 }, (_, at) => box({ name: `Card ${at}` }));
    const doc = screenOf(cards, { stack: { ...stack, wrap: true } });
    expect(flat(doc, "react")).toContain("repeat(auto-fill, 100px)");
    expect(flat(doc, "daisyui")).toContain("grid-cols-[repeat(auto-fill,100px)]");
  });
});

describe("free layouts", () => {
  test("become rows and columns", () => {
    const row = [createNode("text", { text: "Left", x: 24, y: 80, w: 60, h: 20 }), createNode("text", { text: "Right", x: 200, y: 80, w: 60, h: 20 })];
    const doc = screenOf([createNode("text", { text: "Title", x: 24, y: 24, w: 200, h: 24 }), ...row]);
    const react = flat(doc, "react");
    expect(react).toMatch(/>Title<.*<Stack direction="row".*>Left<.*>Right</);
    expect(react).not.toContain("absolute");
  });

  test("keep what lies on top of each other in its order", () => {
    const children = [
      box({ name: "Back", x: 20, y: 20, w: 200, h: 100, fill: "#111111" }),
      box({ name: "Front", x: 10, y: 60, w: 100, h: 100, fill: "#EEEEEE" }),
    ];
    for (const format of ["react", "daisyui"] as const) {
      const code = flat(screenOf(children), format);
      expect(code).toContain("absolute");
      expect(code.search(/#111111/i)).toBeLessThan(code.search(/#eeeeee/i));
    }
  });
});

describe("components", () => {
  const EXPECTED: Array<[ComponentId, string, string]> = [
    ["button", "<Button", 'class="btn'],
    ["input", "<TextField", 'class="input'],
    ["checkbox", "<Checkbox", 'class="checkbox'],
    ["switch", "<Switch", 'class="toggle'],
    ["card", "<Card", 'class="card'],
    ["tabs", "<Tabs", 'class="tabs'],
    ["table", "<Table", 'class="table'],
    ["alert", "<Alert", 'class="alert'],
    ["dialog", "<Dialog", 'class="modal'],
  ];

  test("become those of the library", () => {
    for (const [id, react, daisy] of EXPECTED) {
      const layer = createComponentLayer(id);
      Object.assign(layer, { x: 20, y: 20 });
      expect(flat(screenOf([layer]), "react")).toContain(react);
      expect(flat(screenOf([layer]), "daisyui")).toContain(daisy);
    }
  });

  test("take the text above a field as its label", async () => {
    const react = flat(await readSample("shop-flow"), "react");
    expect(react).toContain('label="Email"');
    expect(react).not.toContain(">Email<");
  });

  test("use the names of tokens", async () => {
    const doc = await readSample("dashboard");
    expect(flat(doc, "react")).toContain('"text.secondary"');
    expect(flat(doc, "daisyui")).toContain("text-muted");
  });
});

describe("links and actions", () => {
  test("lead to the address of the screen and its state", async () => {
    const doc = await readSample("shop-flow");
    for (const format of ["react", "daisyui"] as const) {
      expect(flat(doc, format)).toContain('href="#home"');
      expect(flat(doc, format)).toContain('href="#login/error"');
    }
  });

  test("of buttons without a link are props of the component", async () => {
    const react = flat(await readSample("settings-page"), "react");
    expect(react).toContain("onSaveChanges?: () => void;");
    expect(react).toContain("onClick={onSaveChanges}");
  });

  test("cannot run code", () => {
    const link = (target: string): DesignNode => createNode("text", { text: "x", y: 20, runs: [{ text: "Go", link: target }] });
    const button = createComponentLayer("button");
    const card = box({ name: "Card", y: 100, w: 300, h: 100, children: [button], link: { screen: "');\u4E00//" } });
    const code = flat(screenOf([link("javascript:alert(1)"), card]), "daisyui");
    expect(code).not.toContain("javascript:");
    expect(code).toContain("location.assign('#%27)%3B%E4%B8%80%2F%2F')");
  });

  test("names and texts stay texts", () => {
    const evil = '</p>{alert(1)}<script>"\\';
    const doc = screenOf([createNode("text", { text: evil, w: 300, h: 20 })], { name: "*/ --> {evil}" });
    doc.name = "--> <script>";
    const react = codeOf(doc, "react");
    expect(() => parse(react)).not.toThrow();
    expect(react).toContain(`{${JSON.stringify(evil)}}`);
    expect(codeOf(doc, "daisyui").replace(/^<!--.*?-->/, "")).not.toMatch(/<script>|-->/);
  });
});

describe("the selection", () => {
  test("is a screen, a state or a layer", async () => {
    const doc = await readSample("shop-flow");
    const components = (selection: object): string[] =>
      [...exportCode(doc, "react", selection).text.matchAll(/export function (\w+)/g)].map(([, name]) => name);
    expect(components({})).toHaveLength(doc.root.length);
    expect(components({ screen: "Login" })).toEqual(["Login", "LoginError"]);
    expect(components({ screen: "Login", state: "error" })).toEqual(["LoginError"]);
    const button = doc.root[0].children.at(-1)!;
    const { fileName, text } = exportCode(doc, "react", { layer: button.id });
    expect(components({ layer: button.id })).toHaveLength(1);
    expect(fileName).toEndWith(".tsx");
    expect(text).not.toContain('component="main"');
  });

  test("has to exist", async () => {
    const doc = await readSample("shop-flow");
    expect(() => exportCode(doc, "react", { screen: "Nowhere" })).toThrow(/no screen "Nowhere"; there are Login/);
    expect(() => exportCode(doc, "react", { layer: "nowhere" })).toThrow("no layer with id nowhere");
    expect(() => exportCode(createDoc("Empty"), "daisyui")).toThrow("the design has no screens");
  });
});
