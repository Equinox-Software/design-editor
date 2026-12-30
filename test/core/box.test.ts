import { describe, expect, test } from "bun:test";
import { areBeside, boundsOf, contains, overlaps } from "../../src/core/geometry/box.ts";
import { breakLines } from "../../src/core/geometry/row-wrapping.ts";

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });

describe("Boxes", () => {
  test("The bounds of several boxes surround all of them", () => {
    expect(boundsOf([box(10, 20, 30, 40), box(-5, 50, 10, 100)])).toEqual(box(-5, 20, 45, 130));
    expect(boundsOf([])).toBeNull();
  });

  test("Boxes that only touch do not overlap", () => {
    expect(overlaps(box(0, 0, 10, 10), box(10, 0, 10, 10))).toBe(false);
    expect(overlaps(box(0, 0, 10, 10), box(9, 9, 10, 10))).toBe(true);
  });

  test("A box contains others up to half a pixel over its edge", () => {
    expect(contains(box(0, 0, 100, 100), box(0, 0, 100.5, 100))).toBe(true);
    expect(contains(box(0, 0, 100, 100), box(0, 0, 101, 100))).toBe(false);
  });

  test("Boxes are beside each other when they share half the height of the lower one", () => {
    expect(areBeside(box(0, 0, 10, 100), box(20, 80, 10, 40))).toBe(true);
    expect(areBeside(box(0, 0, 10, 100), box(20, 81, 10, 40))).toBe(false);
  });
});

describe("Lines of a wrapping row", () => {
  test("A line takes what fits together with the gaps", () => {
    expect(breakLines([40, 40, 40], 90, 10)).toEqual([[0, 1], [2]]);
    expect(breakLines([40, 40, 40], 140, 10)).toEqual([[0, 1, 2]]);
  });

  test("Something wider than the row gets a line of its own", () => {
    expect(breakLines([200, 20], 100, 10)).toEqual([[0], [1]]);
    expect(breakLines([], 100, 10)).toEqual([]);
  });
});
