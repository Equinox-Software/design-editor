// Size figures for large designs, so the editor can offer calm safeguards
// before a big file makes every edit feel heavy. Pure data, no DOM.

import type { DesignDoc } from "./model.ts";
import { walkNodes } from "./tree.ts";

/** From this many layers on, the editor offers a dismissible large-design notice. */
export const LARGE_DESIGN_LAYERS = 1200;

export interface DesignSize {
  layers: number;
  screens: number;
  tokens: number;
}

export function designSize(doc: DesignDoc): DesignSize {
  let layers = 0;
  walkNodes(doc.root, () => {
    layers += 1;
  });
  return {
    layers,
    screens: doc.root.filter((node) => node.type === "frame").length,
    tokens: Object.keys(doc.tokens).length,
  };
}

export function isLargeDesign(doc: DesignDoc, threshold = LARGE_DESIGN_LAYERS): boolean {
  return designSize(doc).layers >= threshold;
}

/** A short count for the large-design notice. */
export function largeDesignSummary(doc: DesignDoc): string {
  const size = designSize(doc);
  return `${size.layers.toLocaleString("en-US")} layers across ${size.screens} ${size.screens === 1 ? "screen" : "screens"}`;
}

/** Number of layers in the largest root screen, to name where the weight sits. */
export function largestScreenLayers(doc: DesignDoc): number {
  let most = 0;
  for (const screen of doc.root) {
    let count = 0;
    walkNodes([screen], () => {
      count += 1;
    });
    most = Math.max(most, count);
  }
  return most;
}
