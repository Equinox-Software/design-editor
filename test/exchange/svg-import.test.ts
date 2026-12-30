import { describe, expect, test } from "bun:test";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { importSvgIntoDoc, parseSvgLayers } from "../../src/exchange/image/svg-import.ts";
import { imageOf } from "../../src/core/design/image-embed.ts";
import { decodeSvgDataUrl, svgDataUrl } from "../../src/exchange/image/svg-data-url.ts";

const BASIC = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120" viewBox="0 0 200 120">
  <g id="Group" transform="translate(10, 5)">
    <rect id="Box" x="0" y="0" width="40" height="20" rx="4" fill="#FF0000" stroke="#000000" stroke-width="2" opacity="0.5" />
    <circle id="Dot" cx="80" cy="20" r="10" fill="blue" />
    <ellipse id="Oval" cx="120" cy="20" rx="10" ry="5" fill="rgb(0,128,0)" />
    <line id="Rule" x1="0" y1="50" x2="100" y2="50" stroke="#333333" stroke-width="2" />
    <polyline id="Line" points="10,60 20,70 30,60" fill="none" stroke="#111111" />
    <polygon id="Tri" points="40,60 60,60 50,80" fill="#ABCDEF" />
    <path id="Path" d="M 140 10 L 160 10 L 160 30 Z" fill="#123456" />
    <text id="Caption" x="20" y="100" font-size="14" font-weight="700" font-family="Georgia" fill="#222222">Hello</text>
  </g>
</svg>`;

describe("SVG import as layers", () => {
  test("converts basic primitives, paths, text and groups", () => {
    const parsed = parseSvgLayers(BASIC);
    expect(parsed.fallback).toBe(false);
    expect(parsed.width).toBe(200);
    expect(parsed.height).toBe(120);
    const frame = parsed.frame!;
    expect(frame).toMatchObject({ type: "frame", name: "SVG", x: 0, y: 0, w: 200, h: 120 });
    expect(frame.children).toHaveLength(1);
    const group = frame.children[0];
    expect(group.type).toBe("frame");
    expect(group.name).toBe("Group");
    expect([group.x, group.y, group.w, group.h]).toEqual([10, 5, 160, 107]);

    const byName = new Map(group.children.map((child) => [child.name, child]));
    expect(byName.get("Box")).toMatchObject({
      type: "rect",
      x: 0,
      y: 0,
      w: 40,
      h: 20,
      radius: 4,
      fill: "#FF0000",
      opacity: 0.5,
      border: { color: "#000000", width: 2 },
    });
    expect(byName.get("Dot")).toMatchObject({ type: "ellipse", x: 70, y: 10, w: 20, h: 20, fill: "#0000FF" });
    expect(byName.get("Oval")).toMatchObject({ type: "ellipse", x: 110, y: 15, w: 20, h: 10, fill: "rgb(0,128,0)" });
    expect(byName.get("Rule")).toMatchObject({ type: "rect", x: 0, y: 49, w: 100, h: 2, fill: "#333333", border: null });
    expect(byName.get("Line")).toMatchObject({ type: "rect", x: 10, y: 60, w: 20, h: 10, fill: "none", border: { color: "#111111", width: 1 } });
    expect(byName.get("Tri")).toMatchObject({ type: "rect", x: 40, y: 60, w: 20, h: 20, fill: "#ABCDEF" });
    expect(byName.get("Path")).toMatchObject({ type: "rect", x: 140, y: 10, w: 20, h: 20, fill: "#123456" });
    const caption = byName.get("Caption")!;
    expect(caption).toMatchObject({
      type: "text",
      text: "Hello",
      x: 20,
      y: 88.8,
      fontSize: 14,
      fontWeight: 700,
      textColor: "#222222",
      fontFamily: "Georgia",
      align: "left",
    });
    expect(caption.w).toBeGreaterThan(30);
    expect(caption.h).toBeCloseTo(18.2, 5);
  });

  test("importSvgIntoDoc adds a layer inside a parent frame", () => {
    const doc = createDoc("svg");
    const screen = createNode("frame", { name: "Home", w: 400, h: 400 });
    doc.root.push(screen);
    const result = importSvgIntoDoc(doc, BASIC, { name: "Icon", x: 20, y: 30, parentId: screen.id });
    expect(result.fallback).toBe(false);
    expect(result.ids).toHaveLength(1);
    expect(screen.children).toHaveLength(1);
    expect(screen.children[0]).toMatchObject({ type: "frame", name: "Icon", x: 20, y: 30 });
  });

  test("falls back to an embedded image for gradients, clip paths and filters", () => {
    const doc = createDoc("gradient");
    const source = `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60">
      <defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient></defs>
      <rect width="80" height="60" fill="url(#g)" />
    </svg>`;
    const parsed = parseSvgLayers(source);
    expect(parsed.fallback).toBe(true);
    expect(parsed.reason).toContain("gradients");
    const result = importSvgIntoDoc(doc, source, { name: "Banner", x: 5, y: 6 });
    expect(result.fallback).toBe(true);
    const node = doc.root[0];
    expect(node).toMatchObject({ type: "image", name: "Banner", x: 5, y: 6, w: 80, h: 60, imageFit: "contain" });
    const url = imageOf(doc, node);
    expect(url).toStartWith("data:image/svg+xml;base64,");
    expect(decodeSvgDataUrl(url!)).toContain("linearGradient");
    expect(node.image && doc.images?.[node.image]).toBe(url!);
  });

  test("falls back on rotated transforms and empty SVGs", () => {
    const rotated = parseSvgLayers(`<svg width="40" height="40"><rect width="10" height="10" transform="rotate(45)" /></svg>`);
    expect(rotated.fallback).toBe(true);
    expect(rotated.reason).toContain("rotated");
    const clip = parseSvgLayers(
      `<svg width="40" height="40"><defs><clipPath id="c"><rect width="20" height="20"/></clipPath></defs><rect width="20" height="20" clip-path="url(#c)" /></svg>`,
    );
    expect(clip.fallback).toBe(true);
    const empty = parseSvgLayers(`<svg width="40" height="40"></svg>`);
    expect(empty.fallback).toBe(true);
    const notSvg = parseSvgLayers(`<div>text</div>`);
    expect(notSvg.fallback).toBe(true);
  });

  test("SVG data URLs encode and decode unicode text", () => {
    const source = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><text x="0" y="10">Größe ✓</text></svg>`;
    const url = svgDataUrl(source);
    expect(url).toStartWith("data:image/svg+xml;base64,");
    expect(decodeSvgDataUrl(url)).toBe(source);
    expect(decodeSvgDataUrl("data:image/png;base64,AAAA")).toBeNull();
  });
});
