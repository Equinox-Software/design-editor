import { describe, expect, test } from "bun:test";
import { pathBounds } from "../../src/exchange/image/svg-path-bounds.ts";

describe("pathBounds", () => {
  test("follows absolute and relative commands", () => {
    expect(pathBounds("M 10 20 H 40 V 5 L 0 0")).toEqual({ x: 0, y: 0, w: 40, h: 20 });
    expect(pathBounds("m 10 20 h 30 v -15 l -40 -5")).toEqual({ x: 0, y: 0, w: 40, h: 20 });
  });

  test("goes on from the start of a shape after closing it", () => {
    expect(pathBounds("M 10 10 h 5 v 5 z l -4 0")).toEqual({ x: 6, y: 10, w: 9, h: 5 });
  });

  test("counts the handles of curves and the ends of arcs", () => {
    expect(pathBounds("M 0 0 C 0 30 20 30 20 0")).toEqual({ x: 0, y: 0, w: 20, h: 30 });
    expect(pathBounds("M 0 0 A 50 50 0 0 1 10 10")).toEqual({ x: 0, y: 0, w: 10, h: 10 });
  });

  test("gives nothing for what is no path", () => {
    expect(pathBounds("")).toBeNull();
    expect(pathBounds("X 1 2")).toBeNull();
    expect(pathBounds("1 2")).toBeNull();
  });
});
