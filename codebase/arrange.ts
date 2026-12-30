// Where drawn screens stand on the page.

import type { DesignNode } from "../src/core/design/model.ts";

const SCREEN_GAP = 80;
const SHEET_ASPECT = 1.6;

/** Places screens in rows, each as tall as its tallest screen, on a sheet about as wide as a window. */
export function arrangeScreens(screens: DesignNode[]): void {
  const area = screens.reduce((sum, screen) => sum + (screen.w + SCREEN_GAP) * (screen.h + SCREEN_GAP), 0);
  const rowWidth = Math.sqrt(area * SHEET_ASPECT);
  let x = 0;
  let y = 0;
  let rowHeight = 0;
  for (const screen of screens) {
    if (x > 0 && x + screen.w > rowWidth) {
      x = 0;
      y += rowHeight + SCREEN_GAP;
      rowHeight = 0;
    }
    screen.x = x;
    screen.y = y;
    x += screen.w + SCREEN_GAP;
    rowHeight = Math.max(rowHeight, screen.h);
  }
}
