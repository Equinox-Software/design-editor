// Absolute layout of the document tree: resolves nested coordinates and
// stack layouts into one flat map of world-space rectangles.

import { textOfNode, type DesignDoc, type DesignNode, type SizingMode, type StackLayout } from "../design/model.ts";
import { estimateTextWidth, wrapText } from "../design/text-metrics.ts";

export interface LayoutEntry {
  node: DesignNode;
  parentId: string | null;
  /** Root layer the entry belongs to (useful for incremental layout). */
  rootId?: string;
  depth: number;
  /** Absolute position and size in world coordinates. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Camera of the canvas: zoom and pan in screen pixels. */
export interface View {
  zoom: number;
  panX: number;
  panY: number;
}

export interface Padding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Per-side padding of a stack, falling back to its uniform `pad`. */
export function stackPadding(stack: StackLayout): Padding {
  const base = stack.pad;
  return {
    top: stack.padTop ?? base,
    right: stack.padRight ?? base,
    bottom: stack.padBottom ?? base,
    left: stack.padLeft ?? base,
  };
}

export function clipsContent(node: DesignNode): boolean {
  return node.clip ?? node.type === "frame";
}

export function sizeMode(node: DesignNode, axis: "x" | "y"): SizingMode {
  return node.sizing?.[axis] ?? "fixed";
}

/** Applies min/max width and height constraints to a proposed size. */
export function constrainSize(node: DesignNode, width: number, height: number): { w: number; h: number } {
  let w = width;
  let h = height;
  if (node.minW !== undefined) w = Math.max(w, Math.max(0, node.minW));
  if (node.maxW !== undefined) w = Math.min(w, Math.max(node.minW ?? 0, node.maxW));
  if (node.minH !== undefined) h = Math.max(h, Math.max(0, node.minH));
  if (node.maxH !== undefined) h = Math.min(h, Math.max(node.minH ?? 0, node.maxH));
  return { w, h };
}

function clampWidth(node: DesignNode, width: number): number {
  if (node.minW === undefined && node.maxW === undefined) return width;
  let w = width;
  if (node.minW !== undefined) w = Math.max(w, Math.max(0, node.minW));
  if (node.maxW !== undefined) w = Math.min(w, Math.max(node.minW ?? 0, node.maxW));
  return w;
}

function clampHeight(node: DesignNode, height: number): number {
  if (node.minH === undefined && node.maxH === undefined) return height;
  let h = height;
  if (node.minH !== undefined) h = Math.max(h, Math.max(0, node.minH));
  if (node.maxH !== undefined) h = Math.min(h, Math.max(node.minH ?? 0, node.maxH));
  return h;
}

function nodeText(node: DesignNode): string {
  return textOfNode(node);
}

/** Natural width when a layer hugs its content. */
export function hugWidth(node: DesignNode): number {
  if (node.type === "text") {
    const lines = nodeText(node).split("\n");
    const width = Math.max(0, ...lines.map((line) => estimateTextWidth(line, node.fontSize, node.fontWeight, node.letterSpacing ?? 0)));
    return clampWidth(node, Math.max(1, width));
  }
  if (node.type === "frame" && node.stack) {
    const pad = stackPadding(node.stack);
    const children = node.children.filter((child) => child.visible);
    if (children.length === 0) return clampWidth(node, Math.max(1, pad.left + pad.right));
    const widths = children.map((child) => {
      const mode = sizeMode(child, "x");
      return mode === "hug" ? hugWidth(child) : mode === "fill" ? child.w : clampWidth(child, child.w);
    });
    const inner =
      node.stack.dir === "row" && !node.stack.wrap
        ? widths.reduce((total, width) => total + width, 0) + node.stack.gap * (children.length - 1)
        : Math.max(...widths);
    return clampWidth(node, Math.max(1, inner + pad.left + pad.right));
  }
  if (node.type === "frame" && node.children.length > 0) {
    const right = Math.max(
      ...node.children.filter((child) => child.visible).map((child) => child.x + (sizeMode(child, "x") === "hug" ? hugWidth(child) : child.w)),
      1,
    );
    return clampWidth(node, right);
  }
  return clampWidth(node, node.w);
}

/** Natural height when a layer hugs its content at a given width. */
export function hugHeight(node: DesignNode, width: number): number {
  const w = Math.max(1, width);
  if (node.type === "text") {
    const lines = wrapText(nodeText(node), w, node.fontSize, node.fontWeight);
    const lineHeight = node.lineHeight ?? 1.3;
    return clampHeight(node, Math.max(1, lines.length * node.fontSize * lineHeight));
  }
  if (node.type === "frame" && node.stack) {
    const stack = node.stack;
    const pad = stackPadding(stack);
    const innerW = Math.max(1, w - pad.left - pad.right);
    const children = node.children.filter((child) => child.visible);
    if (children.length === 0) return clampHeight(node, Math.max(1, pad.top + pad.bottom));
    if (stack.dir === "column") {
      const heights = children.map((child) => {
        const mode = sizeMode(child, "y");
        if (mode === "hug") {
          const childMode = sizeMode(child, "x");
          const childW = childMode === "fill" ? innerW : childMode === "hug" ? Math.min(innerW, hugWidth(child)) : clampWidth(child, child.w);
          return hugHeight(child, childW);
        }
        return clampHeight(child, child.h);
      });
      return clampHeight(node, pad.top + pad.bottom + heights.reduce((sum, h) => sum + h, 0) + stack.gap * (children.length - 1));
    }
    const widths = children.map((child) => {
      const mode = sizeMode(child, "x");
      return mode === "hug" ? Math.min(innerW, hugWidth(child)) : mode === "fill" ? Math.min(innerW, Math.max(1, child.w)) : clampWidth(child, child.w);
    });
    const lines: Array<{ indexes: number[]; height: number }> = [];
    let current: number[] = [];
    let used = 0;
    children.forEach((child, index) => {
      const width = widths[index];
      if (current.length > 0 && stack.wrap && used + stack.gap + width > innerW + 0.5) {
        lines.push({
          indexes: current,
          height: Math.max(
            ...current.map((at) => {
              const mode = sizeMode(children[at], "y");
              return mode === "hug" ? hugHeight(children[at], widths[at]) : clampHeight(children[at], children[at].h);
            }),
          ),
        });
        current = [];
        used = 0;
      }
      if (current.length > 0) used += stack.gap;
      current.push(index);
      used += width;
    });
    if (current.length > 0) {
      lines.push({
        indexes: current,
        height: Math.max(
          ...current.map((at) => {
            const mode = sizeMode(children[at], "y");
            return mode === "hug" ? hugHeight(children[at], widths[at]) : clampHeight(children[at], children[at].h);
          }),
        ),
      });
    }
    const total = lines.reduce((sum, line) => sum + line.height, 0) + stack.gap * Math.max(0, lines.length - 1);
    return clampHeight(node, pad.top + pad.bottom + total);
  }
  if (node.type === "frame" && node.children.length > 0) {
    const bottom = Math.max(
      ...node.children.filter((child) => child.visible).map((child) => child.y + (sizeMode(child, "y") === "hug" ? hugHeight(child, child.w) : child.h)),
      1,
    );
    return clampHeight(node, bottom);
  }
  return clampHeight(node, node.h);
}

/** Splits the children of a wrapping row into the lines they take. */
export function wrapLines(children: DesignNode[], innerWidth: number, gap: number): DesignNode[][] {
  const lines: DesignNode[][] = [];
  let used = 0;
  for (const child of children) {
    const line = lines.at(-1);
    if (line && used + gap + child.w <= innerWidth + 0.5) {
      line.push(child);
      used += gap + child.w;
    } else {
      lines.push([child]);
      used = child.w;
    }
  }
  return lines;
}

interface ChildBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Resolves the local box of every child of a stack, honouring sizing, alignment and justification. */
export function stackChildBoxes(parent: DesignNode, width: number, height: number): Map<string, ChildBox> {
  const boxes = new Map<string, ChildBox>();
  const stack = parent.stack!;
  const pad = stackPadding(stack);
  const gap = stack.gap;
  const innerW = Math.max(1, width - pad.left - pad.right);
  const innerH = Math.max(1, height - pad.top - pad.bottom);
  const visible = parent.children.filter((child) => child.visible);
  for (const child of parent.children)
    if (!child.visible) boxes.set(child.id, { x: pad.left, y: pad.top, w: clampWidth(child, child.w), h: clampHeight(child, child.h) });
  if (visible.length === 0) return boxes;
  const align = stack.align ?? "start";
  const justify = stack.justify ?? "start";

  const distribute = (sizes: number[], available: number): { offsets: number[]; gap: number } => {
    const totalGap = gap * Math.max(0, sizes.length - 1);
    const free = Math.max(0, available - sizes.reduce((sum, size) => sum + size, 0) - totalGap);
    let offset = 0;
    let step = gap;
    if (justify === "center") offset = free / 2;
    else if (justify === "end") offset = free;
    else if (justify === "between" && sizes.length > 1) step = gap + free / (sizes.length - 1);
    const offsets: number[] = [];
    let cursor = offset;
    for (const size of sizes) {
      offsets.push(cursor);
      cursor += size + step;
    }
    return { offsets, gap: step };
  };

  if (stack.dir === "column") {
    const widths = visible.map((child) => {
      const mode = sizeMode(child, "x");
      if (mode === "fill") return clampWidth(child, innerW);
      if (mode === "hug") return clampWidth(child, Math.min(innerW, hugWidth(child)));
      if (align === "stretch") return clampWidth(child, innerW);
      return clampWidth(child, child.w);
    });
    const heights: number[] = [];
    const fills: number[] = [];
    let fixedHeight = 0;
    visible.forEach((child, index) => {
      const mode = sizeMode(child, "y");
      if (mode === "fill") {
        heights.push(0);
        fills.push(index);
        return;
      }
      const h = mode === "hug" ? hugHeight(child, widths[index]) : clampHeight(child, child.h);
      heights[index] = h;
      fixedHeight += h;
    });
    if (fills.length > 0) {
      const available = innerH - fixedHeight - gap * Math.max(0, visible.length - 1);
      const share = Math.max(1, available / fills.length);
      for (const index of fills) heights[index] = clampHeight(visible[index], share);
    }
    const { offsets } = distribute(heights, innerH);
    visible.forEach((child, index) => {
      const w = widths[index];
      const h = heights[index];
      const x = pad.left + (align === "center" ? (innerW - w) / 2 : align === "end" ? innerW - w : 0);
      boxes.set(child.id, { x, y: pad.top + offsets[index], w, h });
    });
    return boxes;
  }

  if (stack.wrap) {
    const baseWidths = visible.map((child) => {
      const mode = sizeMode(child, "x");
      if (mode === "hug") return clampWidth(child, Math.min(innerW, hugWidth(child)));
      return clampWidth(child, Math.min(innerW, Math.max(1, child.w)));
    });
    const lines: number[][] = [];
    let line: number[] = [];
    let used = 0;
    visible.forEach((child, index) => {
      const width = baseWidths[index];
      if (line.length > 0 && used + gap + width > innerW + 0.5) {
        lines.push(line);
        line = [];
        used = 0;
      }
      if (line.length > 0) used += gap;
      line.push(index);
      used += width;
    });
    if (line.length > 0) lines.push(line);
    let cursorY = pad.top;
    for (const indexes of lines) {
      const widths = indexes.map((index) => {
        const child = visible[index];
        if (sizeMode(child, "x") !== "fill") return baseWidths[index];
        return Math.max(
          1,
          (innerW - gap * (indexes.length - 1) - indexes.reduce((sum, at) => sum + (sizeMode(visible[at], "x") === "fill" ? 0 : baseWidths[at]), 0)) /
            Math.max(1, indexes.filter((at) => sizeMode(visible[at], "x") === "fill").length),
        );
      });
      const heights = indexes.map((index, at) => {
        const child = visible[index];
        const mode = sizeMode(child, "y");
        if (mode === "hug") return hugHeight(child, widths[at]);
        return clampHeight(child, child.h);
      });
      const lineHeight = Math.max(...heights);
      const { offsets } = distribute(widths, innerW);
      indexes.forEach((index, at) => {
        const child = visible[index];
        const modeY = sizeMode(child, "y");
        const h = modeY === "fill" || (align === "stretch" && modeY !== "hug") ? lineHeight : heights[at];
        const y = cursorY + (align === "center" ? (lineHeight - h) / 2 : align === "end" ? lineHeight - h : 0);
        boxes.set(child.id, { x: pad.left + offsets[at], y, w: widths[at], h });
      });
      cursorY += lineHeight + gap;
    }
    return boxes;
  }

  // Row without wrapping.
  const widths = visible.map((child) => {
    const mode = sizeMode(child, "x");
    if (mode === "hug") return clampWidth(child, hugWidth(child));
    if (mode === "fill") return 0;
    return clampWidth(child, child.w);
  });
  const fillIndexes = visible.flatMap((child, index) => (sizeMode(child, "x") === "fill" ? [index] : []));
  if (fillIndexes.length > 0) {
    const fixed = visible.reduce((sum, _child, index) => sum + (fillIndexes.includes(index) ? 0 : widths[index]), 0);
    const share = Math.max(1, (innerW - fixed - gap * Math.max(0, visible.length - 1)) / fillIndexes.length);
    for (const index of fillIndexes) widths[index] = clampWidth(visible[index], share);
  }
  const heights = visible.map((child, index) => {
    const mode = sizeMode(child, "y");
    if (mode === "fill") return clampHeight(child, innerH);
    if (mode === "hug") return hugHeight(child, widths[index]);
    if (align === "stretch") return clampHeight(child, innerH);
    return clampHeight(child, child.h);
  });
  const { offsets } = distribute(widths, innerW);
  visible.forEach((child, index) => {
    const w = widths[index];
    const h = heights[index];
    const y = pad.top + (align === "center" ? (innerH - h) / 2 : align === "end" ? innerH - h : 0);
    boxes.set(child.id, { x: pad.left + offsets[index], y, w, h });
  });
  return boxes;
}

/** Local position of each child inside a parent, honouring its stack layout. */
export function childPositions(parent: DesignNode): Map<string, { x: number; y: number }> {
  const positions = new Map<string, { x: number; y: number }>();
  if (!parent.stack) {
    for (const child of parent.children) positions.set(child.id, { x: child.x, y: child.y });
    return positions;
  }
  for (const [id, box] of stackChildBoxes(parent, parent.w, parent.h)) positions.set(id, { x: box.x, y: box.y });
  return positions;
}

function visitLayout(
  node: DesignNode,
  x: number,
  y: number,
  parentId: string | null,
  depth: number,
  rootId: string,
  entries: Map<string, LayoutEntry>,
  ids: string[],
  resolvedW?: number,
  resolvedH?: number,
): void {
  let w = resolvedW ?? node.w;
  let h = resolvedH ?? node.h;
  if (resolvedW === undefined) {
    if (sizeMode(node, "x") === "hug") w = hugWidth(node);
    if (sizeMode(node, "y") === "hug") h = hugHeight(node, w);
    const size = constrainSize(node, w, h);
    w = size.w;
    h = size.h;
  }
  const entry: LayoutEntry = { node, parentId, rootId, depth, x, y, w, h };
  entries.set(node.id, entry);
  ids.push(node.id);
  if (node.children.length === 0) return;
  if (node.stack) {
    const boxes = stackChildBoxes(node, w, h);
    for (const child of node.children) {
      const box = boxes.get(child.id) ?? { x: child.x, y: child.y, w: clampWidth(child, child.w), h: clampHeight(child, child.h) };
      visitLayout(child, x + box.x, y + box.y, node.id, depth + 1, rootId, entries, ids, box.w, box.h);
    }
    return;
  }
  for (const child of node.children) {
    const cw = sizeMode(child, "x") === "hug" ? hugWidth(child) : clampWidth(child, child.w);
    const ch = sizeMode(child, "y") === "hug" ? hugHeight(child, cw) : clampHeight(child, child.h);
    visitLayout(child, x + child.x, y + child.y, node.id, depth + 1, rootId, entries, ids, cw, ch);
  }
}

function visitRoot(root: DesignNode, entries: Map<string, LayoutEntry>): string[] {
  const ids: string[] = [];
  visitLayout(root, root.x, root.y, null, 0, root.id, entries, ids);
  return ids;
}

/** Entry ids per root for layout maps produced here, so incremental updates need not scan every entry. */
const LAYOUT_GROUPS = new WeakMap<Map<string, LayoutEntry>, Map<string, string[]>>();

export function computeLayout(doc: DesignDoc): Map<string, LayoutEntry> {
  const entries = new Map<string, LayoutEntry>();
  const groups = new Map<string, string[]>();
  for (const node of doc.root) groups.set(node.id, visitRoot(node, entries));
  LAYOUT_GROUPS.set(entries, groups);
  return entries;
}

/**
 * Incremental layout: roots that did not change reuse their previous entries
 * (same objects, no traversal of their subtrees), while changed/new roots are
 * resolved again. Falls back to a full layout when a changed id cannot be
 * matched to a current root.
 */
export function updateLayout(doc: DesignDoc, previous: Map<string, LayoutEntry>, changedRoots: ReadonlySet<string>): Map<string, LayoutEntry> {
  const currentRoots = new Map(doc.root.map((root) => [root.id, root]));
  const changed = new Set<string>();
  for (const id of changedRoots) {
    if (currentRoots.has(id)) {
      changed.add(id);
      continue;
    }
    const old = previous.get(id);
    if (!old) return computeLayout(doc);
    let rootId = old.rootId;
    if (!rootId) {
      let entry: LayoutEntry | undefined = old;
      while (entry?.parentId) entry = previous.get(entry.parentId);
      rootId = entry?.node.id;
    }
    if (!rootId) return computeLayout(doc);
    // A removed root has no new entries to resolve; the regular pass below drops its old ones.
    if (!currentRoots.has(rootId)) continue;
    changed.add(rootId);
  }
  const previousGroups = LAYOUT_GROUPS.get(previous);
  if (previousGroups) {
    const entries = new Map(previous);
    const keep = new Set<string>();
    for (const [rootId, ids] of previousGroups) {
      if (!changed.has(rootId) && currentRoots.has(rootId)) {
        keep.add(rootId);
        continue;
      }
      for (const id of ids) entries.delete(id);
    }
    const groups = new Map<string, string[]>();
    for (const rootId of keep) groups.set(rootId, previousGroups.get(rootId)!);
    for (const root of doc.root) {
      if (keep.has(root.id)) continue;
      groups.set(root.id, visitRoot(root, entries));
    }
    LAYOUT_GROUPS.set(entries, groups);
    return entries;
  }
  const grouped = new Map<string, Array<[string, LayoutEntry]>>();
  for (const [id, entry] of previous) {
    const rootId =
      entry.rootId ??
      (() => {
        let current: LayoutEntry | undefined = entry;
        while (current?.parentId) current = previous.get(current.parentId);
        return current?.node.id;
      })();
    if (!rootId) continue;
    const list = grouped.get(rootId);
    if (list) list.push([id, entry]);
    else grouped.set(rootId, [[id, entry]]);
  }
  const entries = new Map<string, LayoutEntry>();
  const groups = new Map<string, string[]>();
  for (const root of doc.root) {
    if (!changed.has(root.id) && grouped.has(root.id)) {
      const ids: string[] = [];
      for (const [id, entry] of grouped.get(root.id)!) {
        entries.set(id, entry);
        ids.push(id);
      }
      groups.set(root.id, ids);
    } else {
      groups.set(root.id, visitRoot(root, entries));
    }
  }
  LAYOUT_GROUPS.set(entries, groups);
  return entries;
}

export interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Bounding box of several layout entries. */
export function boundsOf(entries: LayoutEntry[]): Bounds | null {
  if (entries.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const entry of entries) {
    minX = Math.min(minX, entry.x);
    minY = Math.min(minY, entry.y);
    maxX = Math.max(maxX, entry.x + entry.w);
    maxY = Math.max(maxY, entry.y + entry.h);
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/** Rectangle of the deepest, topmost node under the world point. Frames clip their children. */
export function hitTest(layout: Map<string, LayoutEntry>, doc: DesignDoc, x: number, y: number): LayoutEntry | null {
  interface Clip {
    x: number;
    y: number;
    w: number;
    h: number;
  }
  const intersects = (clip: Clip | null) => !clip || (x >= clip.x && x <= clip.x + clip.w && y >= clip.y && y <= clip.y + clip.h);
  const visit = (nodes: DesignNode[], clip: Clip | null): LayoutEntry | null => {
    for (let i = nodes.length - 1; i >= 0; i--) {
      const node = nodes[i];
      if (!node.visible || node.locked) continue;
      const entry = layout.get(node.id);
      if (!entry) continue;
      if (!intersects(clip)) continue;
      const inside = x >= entry.x && x <= entry.x + entry.w && y >= entry.y && y <= entry.y + entry.h;
      if (!inside) {
        // An unclipped frame lets children that stick out be picked too.
        if (!clipsContent(node) && node.children.length > 0) {
          const deeper = visit(node.children, clip);
          if (deeper) return deeper;
        }
        continue;
      }
      // Frames clip their content by default, so children are only hittable inside them.
      const childClip = clipsContent(node) ? { x: entry.x, y: entry.y, w: entry.w, h: entry.h } : clip;
      const deeper = visit(node.children, childClip);
      return deeper ?? entry;
    }
    return null;
  };
  return visit(doc.root, null);
}

/** The camera that centers a box in a viewport, as large as the margin and the zoom limit allow. */
export function fitBounds(box: Bounds, viewportW: number, viewportH: number, margin: number, maxZoom: number): View {
  const zoom = Math.max(0.05, Math.min((viewportW - margin * 2) / box.w, (viewportH - margin * 2) / box.h, maxZoom));
  return {
    zoom,
    panX: (viewportW - box.w * zoom) / 2 - box.x * zoom,
    panY: (viewportH - box.h * zoom) / 2 - box.y * zoom,
  };
}

/** Fit the whole document into the viewport with padding. */
export function fitView(doc: DesignDoc, layout: Map<string, LayoutEntry>, viewportW: number, viewportH: number): View {
  const box = doc.root.length > 0 ? boundsOf([...layout.values()]) : null;
  return box ? fitBounds(box, viewportW, viewportH, 80, 1.5) : { zoom: 1, panX: 48, panY: 48 };
}
