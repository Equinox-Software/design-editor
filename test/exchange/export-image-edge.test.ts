import { describe, expect, test } from "bun:test";
import { renderMockImage } from "../../src/exchange/image/export-image.ts";
import { estimateTextWidth, wrapText } from "../../src/core/design/text-metrics.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { escapeXml } from "../../src/exchange/image/xml.ts";

describe("text wrapping edge cases", () => {
  test("keeps empty lines and splits on explicit newlines", () => {
    expect(wrapText("", 100, 12)).toEqual([""]);
    expect(wrapText("a\n\nb\n", 100, 12)).toEqual(["a", "", "b", ""]);
    expect(wrapText("one two", 0, 12)).toEqual(["one two"]);
    expect(wrapText("one two", -10, 12)).toEqual(["one two"]);
  });

  test("uses the provided measure and does not lose words", () => {
    const measure = (text: string, size: number, weight: number): number => text.length * size + (weight >= 600 ? 1 : 0);
    const lines = wrapText("alpha beta gamma delta", 60, 10, 400, measure);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(" ")).toBe("alpha beta gamma delta");
    for (const line of lines) expect(measure(line, 10, 400)).toBeLessThanOrEqual(60);
  });

  test("letter spacing adds to the estimated width per character", () => {
    const base = estimateTextWidth("ABCD", 16, 400, 0);
    const spaced = estimateTextWidth("ABCD", 16, 400, 2);
    expect(spaced - base).toBe(6);
    expect(estimateTextWidth("ABCD", 16, 400)).toBe(base);
    expect(estimateTextWidth("A", 16, 400, 2)).toBe(base / 4);
  });
});

describe("SVG mock export edge cases", () => {
  test("escapes XML attributes and text", () => {
    expect(escapeXml(`<a href="x" & 'y'>`)).toBe("&lt;a href=&quot;x&quot; &amp; &apos;y&apos;&gt;");
  });

  test("clips a frame unless clip is off", () => {
    const make = (clip?: boolean) => {
      const doc = createDoc("Clip");
      const screen = createNode("frame", {
        name: "Home",
        w: 100,
        h: 100,
        ...(clip === undefined ? {} : { clip }),
        children: [createNode("rect", { name: "Spill", x: 80, y: 0, w: 80, h: 40, fill: "#ff0000" })],
      });
      doc.root.push(screen);
      return { doc, screen };
    };
    const clipped = make();
    const open = make(false);
    expect(renderMockImage(clipped.doc, [{ frameId: clipped.screen.id }]).svg).toContain('clip-path="url(#clip-');
    const openSvg = renderMockImage(open.doc, [{ frameId: open.screen.id }]).svg;
    expect(openSvg).not.toContain('clip-path="url(#clip-0)"');
    expect(openSvg).toContain("translate(0, 0)");
    expect(openSvg).toContain('fill="#ff0000"');
  });

  test("only wraps safe links in <a> and keeps text from runs", () => {
    const doc = createDoc("Links");
    const screen = createNode("frame", { name: "Home", w: 300, h: 120 });
    screen.children.push(
      createNode("text", {
        name: "Rich",
        text: "",
        x: 0,
        y: 0,
        w: 260,
        h: 40,
        runs: [
          { text: "safe", link: "https://example.com/a?b=1&c=2", bold: true, color: "#ff0000" },
          { text: " unsafe", link: "javascript:alert(1)" },
        ],
      }),
    );
    doc.root.push(screen);
    const svg = renderMockImage(doc, [{ frameId: screen.id }]).svg;
    expect(svg).toContain('<a href="https://example.com/a?b=1&amp;c=2">');
    expect(svg).toContain("> unsafe</tspan>");
    expect(svg).not.toContain("javascript:alert");
    expect(svg).not.toContain('<a href="javascript');
    expect(svg).toContain('font-weight="600"');
    expect(svg).toContain('fill="#ff0000"');
  });

  test("renders borders, shadows, ellipses, icons, placeholders and rich text together", () => {
    const doc = createDoc("Kitchen sink");
    const screen = createNode("frame", {
      name: "Home",
      w: 320,
      h: 240,
      fill: "#ffffff",
      border: { color: "#000000", width: 1 },
      shadow: { x: 2, y: 4, blur: 8, spread: 0, color: "#00000055" },
    });
    screen.children.push(
      createNode("ellipse", { name: "Dot", x: 10, y: 10, w: 20, h: 20, fill: "#3366ff", opacity: 0.5 }),
      createNode("image", { name: "Empty image", x: 40, y: 40, w: 80, h: 60 }),
      createNode("image", { name: "Cover", x: 140, y: 40, w: 80, h: 60, image: "missing.png" }),
      createNode("text", {
        name: "Long",
        text: "A really long line that should wrap over several lines",
        x: 10,
        y: 120,
        w: 120,
        h: 80,
        fontFamily: "Georgia",
        lineHeight: 1.5,
        letterSpacing: 1,
      }),
    );
    doc.root.push(screen);
    const image = renderMockImage(doc, [{ frameId: screen.id }]);
    expect(image.svg).toContain("<ellipse");
    expect(image.svg).toContain("feDropShadow");
    expect(image.svg.match(/>Image<\/text>/g) ?? []).toHaveLength(2);
    expect(image.svg).toContain('font-family="Georgia"');
    expect(image.svg).toContain('letter-spacing="1"');
    expect((image.svg.match(/<tspan/g) ?? []).length).toBeGreaterThan(2);
    expect(image.svg.endsWith("</svg>")).toBe(true);
  });
});
