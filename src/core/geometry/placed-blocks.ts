// Which freely placed layers belong together, and how they make room for each other.

import { areBeside, type Bounds, bottom, boundsOf, overlaps, overlapX, right } from "./box.ts";
import type { DesignNode } from "../design/model.ts";
import { isBox } from "./resize-rules.ts";

/** Boxes side by side that take at least this share of the parent are columns. */
const COLUMNS_SHARE = 0.5;

/** Free space kept around layers that move because the space got tight. */
const KEPT_GAP = 48;

/** Layers that move as one: a single layer or a row of columns. */
export interface Block {
  from: Bounds;
  children: DesignNode[];
}

/** Boxes drawn side by side that together fill much of the parent. */
export function columnRows(parent: DesignNode): DesignNode[][] {
  const free = parent.children.filter(
    (child) => child.visible && isBox(child) && !child.resize?.x && child.w >= 80 && child.x >= 0 && right(child) <= parent.w + 0.5,
  );
  const rows: DesignNode[][] = [];
  const taken = new Set<DesignNode>();
  for (const seed of free) {
    if (taken.has(seed)) continue;
    const row = free.filter((child) => !taken.has(child) && areBeside(seed, child)).sort((a, b) => a.x - b.x);
    const separate = row.every((child, index) => index === 0 || child.x >= right(row[index - 1]) - 1);
    if (row.length < 2 || !separate || row.reduce((total, child) => total + child.w, 0) < parent.w * COLUMNS_SHARE) continue;
    for (const child of row) taken.add(child);
    rows.push(row);
  }
  return rows;
}

/** Moves blocks down where the ones above them grew or where they would now collide. */
export function flow(blocks: Block[]): Array<Block & { to: Bounds; dy: number }> {
  const placed: Array<Block & { to: Bounds; dy: number }> = [];
  for (const block of blocks.toSorted((a, b) => a.from.y - b.from.y || a.from.x - b.from.x)) {
    const { from } = block;
    const to = boundsOf(block.children)!;
    const start = to.y;
    for (const above of placed) {
      const gap = from.y - bottom(above.from);
      if (gap >= -1 && overlapX(from, above.from) > 0) to.y = Math.max(to.y, bottom(above.to) + Math.min(gap, KEPT_GAP));
    }
    for (let hit: (Block & { to: Bounds }) | undefined; (hit = placed.find((other) => overlaps(to, other.to) && !overlaps(from, other.from)));) {
      to.y = bottom(hit.to) + 8;
    }
    placed.push({ ...block, to, dy: to.y - start });
  }
  return placed;
}
