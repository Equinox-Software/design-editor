// Screenshots of a live page: the whole page or a drawn rectangle, built from
// the measured capture and rendered with the mock image renderer.

import type { DesignDoc, DesignNode } from "../../core/design/model.ts";
import { screenFromCapture } from "./capture/captured-screen.ts";
import { renderMockImage, type MockImage } from "../../exchange/image/export-image.ts";

export interface CaptureArea {
  x: number;
  y: number;
  w: number;
  h: number;
}

function shift(nodes: DesignNode[], dx: number, dy: number): void {
  for (const node of nodes) {
    node.x -= dx;
    node.y -= dy;
  }
}

/** A PNG-ready image of the whole captured page, or of a rectangle of it. */
export function pageMockImage(page: unknown, doc: DesignDoc, area?: CaptureArea | null): MockImage | null {
  const captured = screenFromCapture(page, doc);
  if (!captured || captured.screen.children.length === 0) return null;
  const screen = captured.screen;
  let root = screen;
  if (area && area.w >= 1 && area.h >= 1) {
    const x = Math.max(0, Math.min(screen.w - 1, Math.round(area.x)));
    const y = Math.max(0, Math.min(screen.h - 1, Math.round(area.y)));
    const w = Math.max(1, Math.min(screen.w - x, Math.round(area.w)));
    const h = Math.max(1, Math.min(screen.h - y, Math.round(area.h)));
    shift(screen.children, x, y);
    root = { ...screen, name: "Capture", w, h, radius: 0, children: screen.children };
  }
  const temp: DesignDoc = {
    name: doc.name,
    tokens: doc.tokens,
    images: { ...(doc.images ?? {}), ...captured.images },
    root: [root],
  };
  const image = renderMockImage(temp, [{ frameId: root.id }], { padding: 0, gap: 0, background: screen.fill });
  return image.frameCount > 0 ? image : null;
}
