import { describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { computeLayout } from "../../src/core/geometry/layout.ts";
import { createDoc, createNode, textOfNode } from "../../src/core/design/model.ts";
import { designChecks } from "../../src/core/checks/checks.ts";
import { renderMockImage } from "../../src/exchange/image/export-image.ts";
import { hugHeight, hugWidth } from "../../src/core/geometry/sizing.ts";

function setupDom(): Document {
  const window = new Window();
  (globalThis as unknown as { document: Document }).document = window.document;
  (globalThis as unknown as { window: unknown }).window = window;
  return window.document;
}
const doc = setupDom();
const { renderCanvas } = await import("../../src/canvas/canvas.ts");

describe("typography and rich text", () => {
  test("round trips font family, line height, letter spacing and runs", () => {
    const design = createDoc("rich");
    const label = createNode("text", {
      name: "Label",
      text: "Hello world",
      fontFamily: "Inter, sans-serif",
      lineHeight: 1.6,
      letterSpacing: 0.5,
      runs: [
        { text: "Hello ", bold: true, color: "#FF0000" },
        { text: "world", link: "https://example.com", fontFamily: "Georgia" },
      ],
    });
    design.root.push(label);
    const text = serializeDesign(design);
    expect(text).toContain('font-family "Inter, sans-serif"');
    expect(text).toContain("line-height 1.6");
    expect(text).toContain("letter-spacing 0.5");
    expect(text).toContain("runs ");
    expect(text).toContain('"bold":true');
    expect(text).toContain('"link":"https://example.com"');

    const again = parseDesign(text);
    expect(serializeDesign(again)).toBe(text);
    const parsed = again.root[0];
    expect(parsed).toMatchObject({ fontFamily: "Inter, sans-serif", lineHeight: 1.6, letterSpacing: 0.5 });
    expect(parsed.runs).toEqual(label.runs);
    expect(textOfNode(parsed)).toBe("Hello world");
    expect(parsed.text).toBe("Hello world"); // flattened fast path stays in sync
  });

  test("default typography is not serialized", () => {
    const design = createDoc("plain");
    design.root.push(createNode("text", { name: "Plain", text: "Plain" }));
    const text = serializeDesign(design);
    expect(text).not.toContain("font-family");
    expect(text).not.toContain("line-height");
    expect(text).not.toContain("letter-spacing");
    expect(text).not.toContain("runs");
  });

  test("layout measures runs and custom line height", () => {
    const label = createNode("text", {
      name: "Label",
      text: "",
      fontSize: 16,
      lineHeight: 2,
      sizing: { x: "hug", y: "hug" },
      runs: [{ text: "Hi " }, { text: "there", bold: true }],
    });
    const design = createDoc("measure");
    design.root.push(label);
    const width = hugWidth(label);
    expect(width).toBeGreaterThan(20);
    expect(width).toBeLessThan(100);
    expect(hugHeight(label, width)).toBeCloseTo(16 * 2, 5);
    const layout = computeLayout(design);
    expect(layout.get(label.id)?.w).toBeCloseTo(width, 5);
    expect(layout.get(label.id)?.h).toBeCloseTo(32, 5);
  });

  test("canvas renders runs with styles and falls back to plain text when cleared", () => {
    const design = createDoc("canvas-runs");
    const label = createNode("text", {
      name: "Label",
      text: "Bold red link",
      fontFamily: "Georgia",
      lineHeight: 1.5,
      letterSpacing: 1,
      runs: [
        { text: "Bold", bold: true },
        { text: " red", color: "#FF0000" },
        { text: " link", link: "Home" },
      ],
    });
    design.root.push(label);
    const refs = () => ({ viewport: doc.createElement("div"), world: doc.createElement("div"), overlay: doc.createElement("div") });
    const options = { selection: [], hoverId: null, marquee: null, editingId: null, comments: [], showComments: false };
    const r = refs();
    renderCanvas(r, design, computeLayout(design), { zoom: 1, panX: 0, panY: 0 }, options);
    const spans = [...r.world.querySelectorAll<HTMLElement>(".text-run")];
    expect(spans).toHaveLength(3);
    expect(spans[0].textContent).toBe("Bold");
    expect(spans[0].style.fontWeight).toBe("600");
    expect(spans[1].style.color).toBe("#FF0000");
    expect(spans[2].style.textDecoration).toBe("underline");
    const wrapper = r.world.querySelector<HTMLElement>(`[data-id="${label.id}"]`)!;
    expect(wrapper.style.fontFamily).toBe("Georgia");
    expect(wrapper.style.lineHeight).toBe("1.5");
    expect(wrapper.style.letterSpacing).toBe("1px");

    delete label.runs;
    label.text = "Plain now";
    const r2 = refs();
    renderCanvas(r2, design, computeLayout(design), { zoom: 1, panX: 0, panY: 0 }, options);
    expect(r2.world.querySelectorAll(".text-run")).toHaveLength(0);
    expect(r2.world.querySelector(`[data-id="${label.id}"]`)?.textContent).toBe("Plain now");
  });

  test("image export renders rich runs, links and typography", () => {
    const design = createDoc("export-runs");
    const label = createNode("text", {
      name: "Label",
      text: "Bold red link",
      x: 0,
      y: 0,
      w: 300,
      h: 80,
      fontFamily: "Georgia",
      lineHeight: 2,
      letterSpacing: 1,
      runs: [
        { text: "Bold", bold: true, color: "#FF0000" },
        { text: " link", link: "https://example.com" },
      ],
    });
    const screen = createNode("frame", { name: "Home", w: 320, h: 200, children: [label] });
    design.root.push(screen);
    const image = renderMockImage(design, [{ frameId: screen.id }]);
    expect(image.svg).toContain('font-family="Georgia"');
    expect(image.svg).toContain('letter-spacing="1"');
    expect(image.svg).toContain('font-weight="600"');
    expect(image.svg).toContain('fill="#FF0000"');
    expect(image.svg).toContain('<a href="https://example.com">');
    expect(image.svg).toContain('text-decoration="underline"');
  });

  test("checks measure runs and custom line height", () => {
    const design = createDoc("checks");
    const frame = createNode("frame", { name: "Home", w: 300, h: 300 });
    const runsNode = createNode("text", {
      name: "RunText",
      text: "",
      runs: [{ text: "A very long line of words that wraps many times in a small box" }],
      x: 10,
      y: 10,
      w: 40,
      h: 20,
      fontSize: 16,
    });
    const tall = createNode("text", { name: "Tall", text: "One line", x: 10, y: 100, w: 200, h: 12, fontSize: 16, lineHeight: 2 });
    frame.children.push(runsNode, tall);
    design.root.push(frame);
    const findings = designChecks(design);
    expect(findings.some((finding) => finding.nodeId === runsNode.id && finding.message.includes("does not fit"))).toBe(true);
    expect(findings.some((finding) => finding.nodeId === tall.id && finding.message.includes("does not fit"))).toBe(true);
  });
});
