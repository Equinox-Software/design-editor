import { describe, expect, test } from "bun:test";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import type { DesignNode } from "../../src/core/design/model.ts";
import { renderLayersImage, renderMockImage } from "../../src/exchange/image/export-image.ts";
import { estimateTextWidth, wrapText } from "../../src/core/design/text-metrics.ts";
import { icons } from "../../src/core/icons/icons.ts";

function frame(name: string, w: number, h: number, extra: Partial<DesignNode> = {}, children: DesignNode[] = []): DesignNode {
  return createNode("frame", { name, w, h, children, ...extra });
}

describe("text metrics", () => {
  test("estimated width grows with text and font size", () => {
    expect(estimateTextWidth("", 16)).toBe(0);
    expect(estimateTextWidth("hello", 16)).toBeGreaterThan(0);
    expect(estimateTextWidth("hello", 32)).toBeGreaterThan(estimateTextWidth("hello", 16));
    expect(estimateTextWidth("WWW", 16)).toBeGreaterThan(estimateTextWidth("iii", 16));
  });

  test("wrapping keeps explicit newlines", () => {
    expect(wrapText("one\ntwo", 400, 12)).toEqual(["one", "two"]);
  });

  test("every wrapped line fits the width", () => {
    const text = "the quick brown fox jumps over the lazy dog";
    const lines = wrapText(text, 60, 12);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(estimateTextWidth(line, 12)).toBeLessThanOrEqual(60);
    expect(lines.join(" ").replace(/\s+/g, " ")).toBe(text);
  });

  test("an over-long word is broken anywhere", () => {
    const lines = wrapText("supercalifragilistic", 20, 10);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(estimateTextWidth(line, 10)).toBeLessThanOrEqual(20);
  });
});

describe("renderMockImage", () => {
  test("a single frame is drawn at its own size plus padding, with no title", () => {
    const doc = createDoc("App");
    doc.tokens.accent = "#ff8800";
    const screen = frame("Home", 200, 100, {}, [createNode("rect", { name: "Badge", x: 10, y: 12, w: 30, h: 20, fill: "@accent" })]);
    doc.root.push(screen);

    const image = renderMockImage(doc, [{ frameId: screen.id }]);
    expect(image.frameCount).toBe(1);
    expect(image.width).toBe(248);
    expect(image.height).toBe(148);
    expect(image.svg).toStartWith("<svg ");
    expect(image.svg).toContain('width="248" height="148"');
    expect(image.svg).toContain('fill="#ff8800"');
    expect(image.svg).not.toContain("<text");
    expect(image.svg).toEndWith("</svg>");
  });

  test("states sit side by side under their titles", () => {
    const doc = createDoc("App");
    const first = frame("Login", 100, 80, { screen: { id: "Login", state: "default" } });
    const second = frame("Login error", 120, 60, { screen: { id: "Login", state: "error & <oops>" } });
    doc.root.push(first, second);

    const image = renderMockImage(doc, [
      { frameId: first.id, title: "default" },
      { frameId: second.id, title: "error & <oops>" },
    ]);
    // 24 padding + 100 + 32 gap + 120 + 24 padding
    expect(image.width).toBe(300);
    // title band 13 + 8, tallest column 101
    expect(image.height).toBe(48 + 101);
    expect(image.svg).toContain('transform="translate(24, 24)"');
    expect(image.svg).toContain('transform="translate(156, 24)"');
    expect(image.svg).toContain(">default</text>");
    expect(image.svg).toContain(">error &amp; &lt;oops&gt;</text>");
  });

  test("hidden layers and unknown frames are left out", () => {
    const doc = createDoc("App");
    const screen = frame("Home", 100, 100, {}, [
      createNode("rect", { name: "Gone", fill: "#123456", visible: false }),
      createNode("rect", { name: "Shown", fill: "#abcdef" }),
    ]);
    doc.root.push(screen);

    const image = renderMockImage(doc, [{ frameId: screen.id }, { frameId: "missing" }]);
    expect(image.frameCount).toBe(1);
    expect(image.svg).not.toContain("#123456");
    expect(image.svg).toContain("#abcdef");
  });

  test("frame children are clipped and text is wrapped", () => {
    const doc = createDoc("App");
    const screen = frame("Home", 60, 40, {}, [createNode("text", { name: "Copy", text: "hello wonderful world", w: 50, h: 20, fontSize: 16 })]);
    doc.root.push(screen);

    const image = renderMockImage(doc, [{ frameId: screen.id }]);
    expect(image.svg).toContain("<clipPath");
    expect(image.svg.match(/<tspan/g)?.length ?? 0).toBeGreaterThan(1);
  });

  test("icons with a cached glyph become nested SVG", () => {
    const ref = { set: "test", name: "export-icon" };
    icons.cacheGlyph(ref, { body: '<path d="M0 0h24v24H0z"/>', width: 24, height: 24 });
    const doc = createDoc("App");
    const screen = frame("Home", 40, 40, {}, [createNode("icon", { name: "Glyph", icon: ref, w: 24, h: 24, textColor: "#ff0000" })]);
    doc.root.push(screen);

    const image = renderMockImage(doc, [{ frameId: screen.id }]);
    expect(image.svg).toContain('viewBox="0 0 24 24"');
    expect(image.svg).toContain('color="#ff0000"');
    expect(image.svg).toContain('<path d="M0 0h24v24H0z"/>');
  });

  test("an empty selection still yields a valid tiny image", () => {
    const image = renderMockImage(createDoc("Empty"), []);
    expect(image.frameCount).toBe(0);
    expect(image.width).toBe(48);
    expect(image.height).toBe(48);
    expect(image.svg).toContain("<svg");
  });
});

test("layers are drawn as large as they are together, without their screen", () => {
  const near = createNode("rect", { name: "Near", x: 10, y: 20, w: 30, h: 40, fill: "#112233" });
  const far = createNode("rect", { name: "Far", x: 60, y: 70, w: 20, h: 10, fill: "#445566" });
  const doc = createDoc();
  doc.root.push(frame("Home", 300, 300, { x: 500, y: 500, fill: "#abcdef" }, [near, far]));
  const image = renderLayersImage(doc, [near.id, far.id]);
  expect([image.width, image.height]).toEqual([70, 60]);
  expect(image.svg).toContain("#112233");
  expect(image.svg).toContain("#445566");
  expect(image.svg).not.toContain("#abcdef");
});
