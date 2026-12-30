import { describe, expect, test } from "bun:test";
import { parseSvgLayers } from "../../src/exchange/image/svg-import.ts";

describe("SVG import edge cases", () => {
  test("respects text-anchor, style attributes and transform chains", () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200" viewBox="0 0 200 100">
      <g transform="translate(10, 20) scale(2, 2)">
        <rect x="0" y="0" width="10" height="5" fill="#ff0000" style="fill: #00ff00; stroke: #000000; stroke-width: 1; opacity: 0.5" />
        <text x="20" y="10" text-anchor="middle" style="font-size: 10px; font-weight: 700; font-family: Georgia; fill: #123456">Mid</text>
        <text x="40" y="30" text-anchor="end" font-size="8" fill="#654321">End</text>
      </g>
    </svg>`;
    const parsed = parseSvgLayers(svg);
    expect(parsed.fallback).toBe(false);
    const group = parsed.frame!.children[0];
    expect(group.type).toBe("frame");
    expect([group.x, group.y]).toEqual([20, 40]);
    const rect = group.children.find((child) => child.type === "rect")!;
    // Group children are relative to the group's top-left (20, 40).
    expect(rect).toMatchObject({ x: 0, y: 0, w: 40, h: 20, fill: "#00ff00", opacity: 0.5, border: { color: "#000000", width: 4 } });
    const middle = group.children.find((child) => child.type === "text" && child.text === "Mid")!;
    expect(middle).toMatchObject({ align: "center", fontWeight: 700, fontFamily: "Georgia", textColor: "#123456" });
    expect(middle.fontSize).toBe(40);
    expect(middle.x).toBeGreaterThan(20);
    const end = group.children.find((child) => child.type === "text" && child.text === "End")!;
    expect(end.align).toBe("right");
    expect(end.fontSize).toBe(32);
  });

  test("viewBox scaling maps units onto the requested size", () => {
    const svg = `<svg viewBox="10 20 100 50" width="200" height="100"><rect x="10" y="20" width="50" height="25" fill="#123456"/></svg>`;
    const parsed = parseSvgLayers(svg, { width: 400, height: 200 });
    const rect = parsed.frame!.children[0];
    expect(parsed.width).toBe(400);
    expect(parsed.height).toBe(200);
    expect(rect).toMatchObject({ x: 0, y: 0, w: 200, h: 100 });
  });

  test("inherits styles through groups and honors fill and stroke opacity", () => {
    const svg = `<svg width="100" height="100">
      <g fill="#112233" stroke="#445566" stroke-width="3" opacity="0.5">
        <g fill-opacity="0.5"><rect width="20" height="20" /></g>
      </g>
    </svg>`;
    const parsed = parseSvgLayers(svg);
    const outer = parsed.frame!.children[0];
    const inner = outer.children[0];
    const rect = inner.children[0];
    expect(rect.fill).toBe("#11223380");
    expect(rect.opacity).toBe(0.5);
    expect(rect.border).toEqual({ color: "#445566", width: 3 });
  });

  test("handles path curves and arcs when estimating bounds", () => {
    const svg = `<svg width="200" height="200">
      <path id="Curve" d="M 10 10 C 20 30 40 50 60 20 Q 80 0 100 40 Z" fill="#ff0000" />
      <path id="Arc" d="M 20 120 A 30 20 0 0 1 80 120 L 80 150" fill="none" stroke="#000" />
    </svg>`;
    const parsed = parseSvgLayers(svg);
    expect(parsed.fallback).toBe(false);
    const [curve, arc] = parsed.frame!.children;
    expect(curve.name).toBe("Curve");
    expect(curve).toMatchObject({ x: 10, y: 0, w: 90, h: 50, fill: "#ff0000" });
    expect(arc.name).toBe("Arc");
    expect(arc.fill).toBe("none");
    expect(arc.border).toMatchObject({ color: "#000" });
  });

  test("entities, CDATA, comments and unknown wrapper elements are tolerated", () => {
    const svg = `<?xml version="1.0"?>
    <!-- exported by a tool -->
    <svg xmlns="http://www.w3.org/2000/svg" width="120" height="60">
      <defs><style>.a { fill: red; }</style></defs>
      <metadata>Some metadata</metadata>
      <switch>
        <rect id="Box &amp; Co" x="0" y="0" width="40" height="20" fill="#000" />
      </switch>
      <text x="4" y="40" font-size="12" fill="#000"><![CDATA[A & B]]></text>
    </svg>`;
    const parsed = parseSvgLayers(svg);
    expect(parsed.fallback).toBe(false);
    const names = parsed.frame!.children.map((child) => child.name);
    expect(names).toContain("Box & Co");
    const text = parsed.frame!.children.find((child) => child.type === "text")!;
    expect(text.text).toBe("A & B");
  });

  test("skips empty geometry but keeps the rest", () => {
    const svg = `<svg width="100" height="100">
      <rect width="0" height="10" fill="#f00" />
      <circle cx="10" cy="10" r="0" fill="#f00" />
      <ellipse cx="10" cy="10" rx="0" ry="5" fill="#f00" />
      <polyline points="10,10" stroke="#000" />
      <polygon points="0,0 10,0" fill="none" stroke="#000" />
      <rect x="5" y="5" width="10" height="10" fill="#0f0" />
    </svg>`;
    const parsed = parseSvgLayers(svg);
    expect(parsed.fallback).toBe(false);
    expect(parsed.frame!.children).toHaveLength(2); // polyline + polygon bounds have 2-4 points; rect kept
  });

  test("line with diagonal coordinates becomes a bordered rectangle", () => {
    const parsed = parseSvgLayers(`<svg width="100" height="100"><line x1="10" y1="20" x2="60" y2="80" stroke="#334455" stroke-width="2" /></svg>`);
    const line = parsed.frame!.children[0];
    expect(line).toMatchObject({ type: "rect", fill: "none", border: { color: "#334455", width: 2 }, x: 10, y: 20, w: 50, h: 60 });
  });

  test("unsupported features fall back with the SVG dimensions", () => {
    const cases = [
      `<svg width="80" height="40"><mask id="m"></mask><rect width="80" height="40" fill="#000" /></svg>`,
      `<svg width="80" height="40"><filter id="f"></filter><rect width="80" height="40" fill="#000" /></svg>`,
      `<svg width="80" height="40"><use href="#x" /></svg>`,
      `<svg width="80" height="40"><image href="x.png" width="10" height="10" /></svg>`,
      `<svg width="80" height="40"><rect width="10" height="10" fill="url(#grad)" /></svg>`,
    ];
    for (const source of cases) {
      const parsed = parseSvgLayers(source);
      expect(parsed.fallback).toBe(true);
      expect(parsed.width).toBe(80);
      expect(parsed.height).toBe(40);
      expect(parsed.frame).toBeNull();
    }
  });

  test("malformed markup and non-SVG documents fall back cleanly", () => {
    expect(parseSvgLayers("").fallback).toBe(true);
    expect(parseSvgLayers("<svg").fallback).toBe(true);
    expect(parseSvgLayers("<div><svg width='10' height='10'><rect width='5' height='5'/></svg></div>").fallback).toBe(true);
    expect(parseSvgLayers("<svg width='10' height='10'><g></svg>").fallback).toBe(true);
  });
});
