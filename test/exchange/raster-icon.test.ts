import { describe, expect, test } from "bun:test";
import { inflateSync } from "node:zlib";
import { icons } from "../../src/core/icons/icons.ts";
import { createDoc, createNode, type DesignNode } from "../../src/core/design/model.ts";
import { parseTransform, transformPoint } from "../../src/exchange/raster/affine.ts";
import { fillCoverage } from "../../src/exchange/raster/fill-coverage.ts";
import { pathContours, type Contour } from "../../src/exchange/raster/path-contours.ts";
import { paintIcon } from "../../src/exchange/raster/raster-icon.ts";
import { renderScreenPng } from "../../src/exchange/raster/raster.ts";
import { strokeOutline } from "../../src/exchange/raster/stroke-outline.ts";

const contoursOf = (data: string): Contour[] => pathContours(data, 0.01)!;
const pointsOf = (data: string): Contour["points"] => contoursOf(data)[0].points;
const rounded = (values: Iterable<number>): number[] => [...values].map((value) => Math.round(value * 100) / 100 + 0);
const sum = (values: Iterable<number>): number => [...values].reduce((total, value) => total + value, 0);

describe("path data", () => {
  test("reads absolute and relative lines, with repeated and compact numbers", () => {
    const square = [
      [1, 1],
      [3, 1],
      [3, 3],
      [1, 3],
    ];
    for (const data of ["M1 1L3 1L3 3L1 3Z", "m1 1 2 0 0 2-2 0z", "M1,1H3V3H1Z", "M1 1h2v2h-2z", "M1 1 3 1 3 3 1 3z"])
      expect([data, contoursOf(data)]).toEqual([data, [{ points: square, closed: true }]] as never);
    expect(pointsOf("M.5.5l1e1-.5")).toEqual([
      [0.5, 0.5],
      [10.5, 0],
    ]);
  });

  test("goes on from the start of a closed part", () => {
    expect(contoursOf("M2 2h4v4zl1 1").map(({ points, closed }) => [points[0], points.at(-1), closed])).toEqual([
      [[2, 2], [6, 6], true],
      [[2, 2], [3, 3], false],
    ] as never);
    expect(contoursOf("M2 2h4zz")).toHaveLength(1);
  });

  test("mirrors the control point in S and T, but only after a curve of the same kind", () => {
    expect(contoursOf("M0 0C0 4 4 4 4 0S8-4 8 0")).toEqual(contoursOf("M0 0C0 4 4 4 4 0C4-4 8-4 8 0"));
    expect(contoursOf("M0 0Q2 4 4 0T8 0")).toEqual(contoursOf("M0 0Q2 4 4 0Q6-4 8 0"));
    expect(contoursOf("M0 0q2 4 4 0t4 0")).toEqual(contoursOf("M0 0Q2 4 4 0T8 0"));
    expect(contoursOf("M0 0L4 0S8 4 8 0")).toEqual(contoursOf("M0 0L4 0C4 0 8 4 8 0"));
  });

  test("keeps arcs on their circle and follows both flags", () => {
    const extremeOf = (data: string): number[] => {
      const points = pointsOf(data);
      for (const [x, y] of points.slice(1, -1)) expect(Math.min(Math.abs(Math.hypot(x - 5, y) - 5), Math.abs(Math.hypot(x, y - 5) - 5))).toBeCloseTo(0, 9);
      return rounded([Math.min(...points.map(([x]) => x)), Math.max(...points.map(([, y]) => y))]);
    };
    expect(extremeOf("M0 0A5 5 0 0 0 5 5")).toEqual([0, 5]);
    expect(extremeOf("M0 0a5 5 0 005 5")).toEqual([0, 5]);
    expect(extremeOf("M0 0a5 5 0 115 5")[1]).toBe(5);
    expect(extremeOf("M0 0a5 5 0 105 5")[1]).toBe(10);
    expect(pointsOf("M0 0A0 5 0 0 1 4 4")).toEqual([
      [0, 0],
      [4, 4],
    ]);
  });

  test("enlarges an arc that is too small to reach its end", () => {
    const heights = pointsOf("M0 0A1 1 0 0 1 10 0").map(([, y]) => y);
    expect(Math.min(...heights)).toBeCloseTo(-5, 1);
  });

  test("refuses what is not a path", () => {
    for (const data of ["L1 1", "M1", "M0 0X4", "M0 0A5 5 0 2 0 5 5", "M0 0LNaN 3", "M0 0L1 1 1"])
      expect([data, pathContours(data, 0.1)]).toEqual([data, null]);
    expect(pathContours("", 0.1)).toEqual([]);
  });
});

describe("filling", () => {
  const cover = (data: string, rule: "nonzero" | "evenodd", size = 4): number[] =>
    rounded(
      fillCoverage(
        contoursOf(data).map(({ points }) => points),
        rule,
        size,
        size,
      ),
    );
  const FULL = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
  const RING = [1, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 1, 1, 1];

  test("leaves a hole with evenodd, and with nonzero only when the inner part turns the other way", () => {
    expect(cover("M0 0h4v4h-4zM1 1h2v2h-2z", "evenodd")).toEqual(RING);
    expect(cover("M0 0h4v4h-4zM1 1h2v2h-2z", "nonzero")).toEqual(FULL);
    expect(cover("M0 0h4v4h-4zM1 1v2h2v-2z", "nonzero")).toEqual(RING);
  });

  test("covers pixels at the edge in part and closes open shapes", () => {
    expect(cover("M.5 0H2V1.5H.5", "nonzero", 2)).toEqual([0.5, 1, 0.25, 0.5]);
    expect(cover("M0 0H2V2", "nonzero", 2)).toEqual([0.5, 1, 0, 0.5]);
    expect(cover("M-9-9H9V9H-9z", "nonzero")).toEqual(FULL);
  });

  test("gives a circle its area", () => {
    const shapes = contoursOf("M18 10a8 8 0 1 1-16 0a8 8 0 1 1 16 0z").map(({ points }) => points);
    expect(Math.abs(sum(fillCoverage(shapes, "nonzero", 20, 20)) - Math.PI * 64)).toBeLessThan(0.5);
  });
});

describe("strokes", () => {
  const areaOf = (data: string, style: { cap?: string; join?: string; miterLimit?: number } = {}): number => {
    const outline = strokeOutline(contoursOf(data), { width: 2, cap: "butt", join: "miter", miterLimit: 4, ...style }, 0.01);
    return sum(fillCoverage(outline, "nonzero", 20, 20));
  };

  test("covers a line with its width and its caps", () => {
    const outline = strokeOutline(contoursOf("M1 2H3"), { width: 2, cap: "butt", join: "miter", miterLimit: 4 }, 0.01);
    expect(rounded(fillCoverage(outline, "nonzero", 4, 4))).toEqual([0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0]);
    expect(areaOf("M4 5H10")).toBeCloseTo(12, 5);
    expect(areaOf("M4 5H10", { cap: "square" })).toBeCloseTo(16, 5);
    expect(Math.abs(areaOf("M4 5H10", { cap: "round" }) - 12 - Math.PI)).toBeLessThan(0.05);
  });

  test("joins corners the way it is asked to, whichever way they turn", () => {
    for (const corner of ["M4 4H10V10", "M10 10V4H4"]) {
      expect(areaOf(corner)).toBeCloseTo(24, 5);
      expect(areaOf(corner, { miterLimit: 1 })).toBeCloseTo(23.5, 1);
      expect(areaOf(corner, { join: "bevel" })).toBeCloseTo(23.5, 1);
      expect(Math.abs(areaOf(corner, { join: "round" }) - 23 - Math.PI / 4)).toBeLessThan(0.05);
    }
  });

  test("goes around a closed shape and draws a dot for a part without length", () => {
    expect(areaOf("M4 4H10V10H4Z")).toBeCloseTo(48, 5);
    expect(areaOf("M5 5h0")).toBe(0);
    expect(areaOf("M5 5h0", { cap: "square" })).toBeCloseTo(4, 5);
    expect(Math.abs(areaOf("M5 5h0", { cap: "round" }) - Math.PI)).toBeLessThan(0.05);
  });
});

test("transforms apply from right to left, as in SVG", () => {
  const move = (transform: string): number[] => rounded(transformPoint(parseTransform(transform)!, [1, 2]));
  expect(move("translate(10 0) scale(2)")).toEqual([12, 4]);
  expect(move("rotate(90)")).toEqual([-2, 1]);
  expect(move("rotate(180,5-5)")).toEqual([9, -12]);
  expect(move("matrix(1 0 0 1 3 4) skewX(45)")).toEqual([6, 6]);
  expect(move("")).toEqual([1, 2]);
  for (const wrong of ["rotate(45deg)", "scale(a)", "turn(3)", "scale(2) x", "matrix(1 0)"]) expect([wrong, parseTransform(wrong)]).toEqual([wrong, null]);
});

describe("icons", () => {
  const BLUE = [0, 0, 255, 255] as [number, number, number, number];
  const paint = (body: string, size = 4, box = { x: 0, y: 0, w: 4, h: 4 }): number[] | null => {
    const picture = paintIcon({ body, width: size, height: size }, box, { width: 4, height: 4 }, BLUE);
    return picture && [...picture.pixels];
  };
  const pixel = (body: string, x: number, y: number): number[] => rounded(paint(body)!.slice((y * 4 + x) * 4, (y * 4 + x) * 4 + 4));

  test("takes the color of the layer, of the group and of the shape", () => {
    expect(pixel('<path d="M0 0h4v4H0z"/>', 1, 1)).toEqual([0, 0, 255, 1]);
    expect(pixel('<g fill="#f00"><rect width="4" height="4"/></g>', 1, 1)).toEqual([255, 0, 0, 1]);
    expect(pixel('<g fill="#f00"><rect width="4" height="4" style="fill:currentColor"/></g>', 1, 1)).toEqual([0, 0, 255, 1]);
    expect(pixel('<path fill="none" d="M0 0h4v4H0z"/>', 1, 1)).toEqual([0, 0, 0, 0]);
  });

  test("applies the opacity of a group once, where its shapes overlap too", () => {
    const twice = '<path d="M0 0h4v4H0z"/><path d="M0 0h4v4H0z"/>';
    expect(pixel(`<g opacity=".5">${twice}</g>`, 1, 1)[3]).toBe(0.5);
    expect(pixel(`<g fill-opacity=".5">${twice}</g>`, 1, 1)[3]).toBe(0.75);
  });

  test("draws every kind of shape", () => {
    const covered = (body: string): number => sum(paint(body)!.filter((_, index) => index % 4 === 3));
    expect(covered('<rect x="1" y="1" width="2" height="3"/>')).toBeCloseTo(6, 5);
    expect(covered('<polygon points="0,0 4,0 4,4"/>')).toBeCloseTo(8, 5);
    expect(covered('<polyline points="0 0 4 0 4 4"/>')).toBeCloseTo(8, 5);
    expect(covered('<line x1="0" y1="2" x2="4" y2="2" stroke="currentColor" stroke-width="2"/>')).toBeCloseTo(8, 5);
    expect(Math.abs(covered('<circle cx="2" cy="2" r="2"/>') - Math.PI * 4)).toBeLessThan(0.2);
    expect(Math.abs(covered('<ellipse cx="2" cy="2" rx="2" ry="1"/>') - Math.PI * 2)).toBeLessThan(0.2);
    expect(Math.abs(covered('<rect width="4" height="4" rx="1"/>') - 12 - Math.PI)).toBeLessThan(0.1);
    expect(covered('<defs><path id="a" d="M0 0h1v1H0z"/></defs><use href="#a"/><use href="#a" x="2"/>')).toBeCloseTo(2, 5);
  });

  test("fits the view box into the layer, in the middle", () => {
    const alpha = paint('<path d="M0 0h8v8H0z"/>', 8, { x: 0, y: 0, w: 4, h: 2 })!.filter((_, index) => index % 4 === 3);
    expect(alpha).toEqual([0, 1, 1, 0, 0, 1, 1, 0]);
  });

  test("does not draw what it does not know", () => {
    const wrong = ['<path mask="url(#m)" d="M0 0h4"/>', '<path fill="url(#g)" d="M0 0h4v4"/>', '<path d="oops"/>', '<use href="#none"/>', '<circle r="50%"/>'];
    for (const body of [...wrong, '<g id="a"><use href="#a"/></g>', '<path stroke="red" stroke-dasharray="1" d="M0 0h4"/>'])
      expect([body, paint(body)]).toEqual([body, null]);
  });
});

describe("icon layers in a PNG", () => {
  const SQUARE = { set: "test-raster", name: "square" };
  icons.cacheGlyph(SQUARE, { body: '<path d="M4 4h16v16H4z"/>', width: 24, height: 24 });
  icons.cacheGlyph({ set: "test-raster", name: "masked" }, { body: '<path mask="url(#a)" d="M4 4h16v16H4z"/>', width: 24, height: 24 });

  const draw = (icon: Partial<DesignNode>, frame: Partial<DesignNode> = {}): ((x: number, y: number) => number[]) => {
    const doc = createDoc("icons");
    const layer = createNode("icon", { name: "Icon", x: 0, y: 0, w: 24, h: 24, textColor: "#FF0000", icon: SQUARE, ...icon });
    doc.root.push(createNode("frame", { name: "Home", w: 24, h: 24, fill: "#FFFFFF", radius: 0, children: [layer], ...frame }));
    const { png, width } = renderScreenPng(doc, { screen: "Home" });
    const length = new DataView(png.buffer, png.byteOffset).getUint32(33);
    const pixels = inflateSync(png.subarray(41, 41 + length));
    return (x, y) => [...pixels.subarray(y * (width * 4 + 1) + 1 + x * 4, y * (width * 4 + 1) + 4 + x * 4)];
  };

  test("have the shape, color and opacity of the layer", () => {
    const solid = draw({});
    expect([solid(5, 5), solid(12, 5), solid(2, 2)]).toEqual([
      [255, 0, 0],
      [255, 0, 0],
      [255, 255, 255],
    ]);
    expect(draw({ opacity: 0.5 })(8, 8)).toEqual([255, 128, 128]);
  });

  test("are cut off by their frame", () => {
    const at = draw({}, { children: [], radius: 0 });
    expect(at(8, 8)).toEqual([255, 255, 255]);
    const inner = createNode("frame", { name: "Inner", w: 10, h: 24, fill: "none", radius: 0, clip: true });
    inner.children.push(createNode("icon", { name: "Icon", x: 0, y: 0, w: 24, h: 24, textColor: "#FF0000", icon: SQUARE }));
    const clipped = draw({}, { children: [inner] });
    expect([clipped(8, 8), clipped(12, 8)]).toEqual([
      [255, 0, 0],
      [255, 255, 255],
    ]);
  });

  test("keep the placeholder when the icon is missing or cannot be drawn", () => {
    for (const name of ["missing", "masked"]) {
      const at = draw({ icon: { set: "test-raster", name } });
      expect([name, at(12, 12), at(7, 7)]).toEqual([name, [255, 0, 0], [255, 255, 255]]);
    }
  });
});
