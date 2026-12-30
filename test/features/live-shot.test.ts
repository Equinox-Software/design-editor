import { describe, expect, test } from "bun:test";
import { createDoc } from "../../src/core/design/model.ts";
import type { PageCapture } from "../../src/shared/live-protocol.ts";
import { pageMockImage } from "../../src/features/live/live-shot.ts";

const page = (): PageCapture => ({
  title: "Page",
  width: 200,
  height: 100,
  background: "#FFFFFF",
  isCut: false,
  layers: [
    { kind: "box", name: "Banner", x: 20, y: 10, w: 40, h: 30, fill: "#123456", children: [] },
    { kind: "text", name: "Title", x: 70, y: 20, w: 80, h: 20, text: "Hello", fontSize: 16, fontWeight: 400, color: "#111111", align: "left" },
  ],
});

describe("live page screenshots", () => {
  test("full page screenshot matches the page size", () => {
    const image = pageMockImage(page(), createDoc("Live"))!;
    expect(image.width).toBe(200);
    expect(image.height).toBe(100);
    expect(image.frameCount).toBe(1);
    expect(image.svg).toContain("#123456");
    expect(image.svg).toContain("Hello");
  });

  test("a drawn box crops the page to the chosen rectangle", () => {
    const image = pageMockImage(page(), createDoc("Live"), { x: 10, y: 5, w: 60, h: 45 })!;
    expect(image.width).toBe(60);
    expect(image.height).toBe(45);
    expect(image.svg).toContain('x="10" y="5" width="40" height="30"');
    // The text starts outside the crop and is clipped by the new frame.
    expect(image.svg).toContain("Hello");
  });

  test("an empty or invalid capture yields nothing", () => {
    expect(pageMockImage(null, createDoc("Live"))).toBeNull();
    expect(pageMockImage({ ...page(), layers: [] }, createDoc("Live"))).toBeNull();
  });
});
