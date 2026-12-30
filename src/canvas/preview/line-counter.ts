// How many lines a text takes, as the browser draws it.

import { type DesignNode, textOfNode } from "../../core/design/model.ts";
import { wrapText, wrapTextSpaced, type CountLines } from "../../core/design/text-metrics.ts";

const MOST_REMEMBERED = 5000;

const estimatedLines = (node: DesignNode, width: number): number =>
  wrapTextSpaced(textOfNode(node), width, node.fontSize, node.fontWeight, node.letterSpacing ?? 0).length;

/** Counts lines with the browser's own text metrics, so text wraps as it is drawn. */
export function browserLineCounter(): CountLines {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return estimatedLines;
  const defaultFamily = getComputedStyle(document.body).fontFamily;
  const known = new Map<string, number>();

  const measuredLines = (node: DesignNode, width: number, family: string, spacing: number): number => {
    context.font = `${node.fontWeight} ${node.fontSize}px ${family}`;
    const widthOf = (text: string): number => context.measureText(text).width + Math.max(0, [...text].length - 1) * spacing;
    return wrapText(textOfNode(node), width, node.fontSize, node.fontWeight, widthOf).length;
  };

  return (node, width) => {
    const family = node.fontFamily || defaultFamily;
    const spacing = node.letterSpacing ?? 0;
    const key = `${width}|${node.fontSize}|${node.fontWeight}|${family}|${spacing}|${textOfNode(node)}`;
    let count = known.get(key);
    if (count === undefined) {
      count = measuredLines(node, width, family, spacing);
      if (known.size > MOST_REMEMBERED) known.clear();
      known.set(key, count);
    }
    return count;
  };
}
