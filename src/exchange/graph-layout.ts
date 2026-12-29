// Lays out nodes in ranks that follow each other, with lines between them that
// run through no node. Diagrams in Markdown and the map of the screens share it.

export interface GraphNode {
  id: string;
  w: number;
  h: number;
  /** Top left corner, set by the layout. */
  x: number;
  y: number;
  /** Lines meet at the middle of its sides, as on a diamond or a circle. */
  isPointed?: boolean;
}

export interface GraphLink {
  from: string;
  to: string;
  label: { w: number; h: number } | null;
}

export interface DrawnLink<L extends GraphLink> {
  link: L;
  path: string;
  /** Corners of the line when it runs at right angles. */
  points: Array<{ x: number; y: number }>;
  /** Center of the label. */
  label: { x: number; y: number } | null;
}

export interface GraphLayout<L extends GraphLink> {
  width: number;
  height: number;
  links: Array<DrawnLink<L>>;
}

const TRACK = 10;
const LANE_GAP = 8;
const NODE_GAP = 28;
const LOOP = 14;
const PAD = 14;

type Point = readonly [main: number, cross: number];

const round = (value: number): number => Math.round(value * 10) / 10;

/** The rank of each node: one after the last node that leads to it, cycles aside. */
function ranksOf(nodes: GraphNode[], links: GraphLink[]): Map<string, number> {
  const outgoing = Map.groupBy(links, (link) => link.from);
  const state = new Map<string, "open" | "done">();
  const back = new Set<GraphLink>();
  const visit = (id: string): void => {
    state.set(id, "open");
    for (const link of outgoing.get(id) ?? []) {
      const target = state.get(link.to);
      if (target === "open") back.add(link);
      else if (!target) visit(link.to);
    }
    state.set(id, "done");
  };
  for (const { id } of nodes) if (!state.has(id)) visit(id);

  const waiting = new Map(nodes.map(({ id }) => [id, 0]));
  for (const link of links) if (!back.has(link)) waiting.set(link.to, waiting.get(link.to)! + 1);
  const rank = new Map(nodes.map(({ id }) => [id, 0]));
  const queue = nodes.filter(({ id }) => waiting.get(id) === 0).map(({ id }) => id);
  for (const id of queue) {
    for (const link of outgoing.get(id) ?? []) {
      if (back.has(link)) continue;
      rank.set(link.to, Math.max(rank.get(link.to)!, rank.get(id)! + 1));
      waiting.set(link.to, waiting.get(link.to)! - 1);
      if (waiting.get(link.to) === 0) queue.push(link.to);
    }
  }
  return rank;
}

/** The nodes by rank, each rank ordered by where its neighbors are. */
function orderedRanks<N extends GraphNode>(nodes: N[], links: GraphLink[]): N[][] {
  const rank = ranksOf(nodes, links);
  const ranks = [...Map.groupBy(nodes, ({ id }) => rank.get(id)!)].sort(([a], [b]) => a - b).map(([, list]) => list);
  const neighbors = new Map<string, string[]>(nodes.map(({ id }) => [id, []]));
  for (const { from, to } of links) {
    if (rank.get(from) === rank.get(to)) continue;
    neighbors.get(from)!.push(to);
    neighbors.get(to)!.push(from);
  }
  const first = new Map(nodes.map((node, index) => [node, index]));
  for (let pass = 0; pass < 4; pass += 1) {
    for (const list of ranks) {
      const position = new Map(ranks.flatMap((other) => other.map(({ id }, index) => [id, index - (other.length - 1) / 2] as const)));
      const score = new Map(
        list.map((node) => {
          const near = neighbors.get(node.id)!;
          return [node, near.length === 0 ? position.get(node.id)! : near.reduce((sum, id) => sum + position.get(id)!, 0) / near.length];
        }),
      );
      list.sort((a, b) => score.get(a)! - score.get(b)! || first.get(a)! - first.get(b)!);
    }
  }
  return ranks;
}

/** A path with right angles and rounded corners. */
function roundedPath(points: ReadonlyArray<readonly [number, number]>, radius = 8): string {
  const parts = [`M ${round(points[0][0])} ${round(points[0][1])}`];
  for (let index = 1; index < points.length - 1; index += 1) {
    const [x, y] = points[index];
    const toward = ([ax, ay]: readonly [number, number]): string => {
      const length = Math.hypot(ax - x, ay - y) || 1;
      const step = Math.min(radius, length / 2) / length;
      return `${round(x + (ax - x) * step)} ${round(y + (ay - y) * step)}`;
    };
    parts.push(`L ${toward(points[index - 1])} Q ${round(x)} ${round(y)}, ${toward(points[index + 1])}`);
  }
  const [x, y] = points.at(-1)!;
  return `${parts.join(" ")} L ${round(x)} ${round(y)}`;
}

/** Leaves out points on a straight line between their neighbors. */
const withoutBends = (points: ReadonlyArray<readonly [number, number]>): Array<readonly [number, number]> =>
  points.filter(([x, y], index) => {
    const [before, after] = [points[index - 1], points[index + 1]];
    if (!before || !after) return true;
    return !((Math.abs(before[0] - x) < 0.5 && Math.abs(after[0] - x) < 0.5) || (Math.abs(before[1] - y) < 0.5 && Math.abs(after[1] - y) < 0.5));
  });

/** Moves centers apart until the labels do not overlap, keeping their middle. */
function spread(labels: Array<{ center: number; size: number }>): void {
  labels.sort((a, b) => a.center - b.center);
  const middle = (): number => labels.reduce((sum, { center }) => sum + center, 0) / labels.length;
  const wanted = middle();
  for (let index = 1; index < labels.length; index += 1) {
    const previous = labels[index - 1];
    labels[index].center = Math.max(labels[index].center, previous.center + (previous.size + labels[index].size) / 2 + 4);
  }
  const shift = wanted - middle();
  for (const label of labels) label.center += shift;
}

/**
 * Ranks follow each other along `main`, the nodes of a rank lie side by side
 * along `cross`. Lines to the next rank are curves through the gap between them;
 * all others leave into the gap, run in a lane beside the nodes and come back in
 * front of their target: those that skip ranks on one side, those back on the other.
 * `isSquare` draws the curves at right angles too.
 */
export function layoutGraph<N extends GraphNode, L extends GraphLink>(nodes: N[], links: L[], direction: string, isSquare = false): GraphLayout<L> {
  const horizontal = direction === "LR" || direction === "RL";
  const reversed = direction === "BT" || direction === "RL";
  const columns = orderedRanks(nodes, links);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const columnOf = new Map(columns.flatMap((column, index) => column.map((node) => [node, index] as const)));
  const mainOf = (size: { w: number; h: number }): number => (horizontal ? size.w : size.h);
  const crossOf = (size: { w: number; h: number }): number => (horizontal ? size.h : size.w);

  const routes = links.map((link) => ({ link, from: byId.get(link.from)!, to: byId.get(link.to)! }));
  type Route = (typeof routes)[number];
  const loops = Map.groupBy(
    routes.filter(({ from, to }) => from === to),
    ({ from }) => from,
  );
  const isNext = ({ from, to }: Route): boolean => columnOf.get(to) === columnOf.get(from)! + 1;
  const curves = routes.filter(isNext);
  const detours = routes.filter((route) => route.from !== route.to && !isNext(route));

  const loopLabel = (node: N): number => (loops.get(node) ?? []).reduce((sum, { link }) => sum + (link.label ? crossOf(link.label) : 0), 0);
  const loopSize = (node: N): number => (loops.has(node) ? LOOP + loopLabel(node) : 0);
  const columnMain = columns.map((column) =>
    Math.max(...column.flatMap((node) => [mainOf(node), ...(loops.get(node) ?? []).map(({ link }) => (link.label ? mainOf(link.label) : 0))])),
  );
  const columnCross = columns.map((column) => column.reduce((sum, node) => sum + crossOf(node) + loopSize(node), 0) + NODE_GAP * (column.length - 1));
  const maxCross = Math.max(...columnCross);

  const exits = columns.map((_, index) => detours.filter(({ from }) => columnOf.get(from) === index));
  const entries = columns.map((_, index) => detours.filter(({ to }) => columnOf.get(to) === index));
  const exitRoom = (index: number): number => (exits[index].length > 0 ? 4 + exits[index].length * TRACK : 0);
  const entryRoom = (index: number): number => (entries[index].length > 0 ? 8 + entries[index].length * TRACK : 0);
  const columnStart: number[] = [];
  let main = entryRoom(0);
  for (const index of columns.keys()) {
    columnStart.push(main);
    main += columnMain[index] + exitRoom(index);
    if (index === columns.length - 1) break;
    const labels = curves.filter(({ from, link }) => link.label && columnOf.get(from) === index).map(({ link }) => mainOf(link.label!));
    main += Math.max(44, ...labels.map((size) => size + 40)) + entryRoom(index + 1);
  }
  const totalMain = main;

  const middleOf = new Map<N, Point>();
  for (const [index, column] of columns.entries()) {
    let across = (maxCross - columnCross[index]) / 2;
    for (const node of column) {
      across += loopSize(node);
      middleOf.set(node, [columnStart[index] + columnMain[index] / 2, across + crossOf(node) / 2]);
      across += crossOf(node) + NODE_GAP;
    }
  }

  const drawn: Array<{ link: L; points: Point[]; curve?: Point[]; label: Point | null }> = [];
  for (const [node, all] of loops) {
    const [middle, center] = middleOf.get(node)!;
    const edge = center - crossOf(node) / 2;
    let labelEdge = edge - LOOP;
    for (const [index, { link }] of all.entries()) {
      const reach = Math.min(12, mainOf(node) / 4) + index * 5;
      const size = link.label ? crossOf(link.label) : 0;
      labelEdge -= size;
      drawn.push({
        link,
        points: [
          [middle - reach, edge],
          [middle - reach, edge - LOOP],
          [middle + reach, edge - LOOP],
          [middle + reach, edge],
        ],
        label: link.label ? [middle, labelEdge + size / 2] : null,
      });
    }
  }

  let before = 0;
  let after = maxCross;
  for (const index of columns.keys()) {
    const inGap = curves
      .filter(({ from }) => columnOf.get(from) === index)
      .map((route) => ({
        route,
        center: (middleOf.get(route.from)![1] + middleOf.get(route.to)![1]) / 2,
        size: route.link.label ? crossOf(route.link.label) : 0,
      }));
    const labelled = inGap.filter(({ route }) => route.link.label);
    if (labelled.length > 0) spread(labelled);
    for (const { route, center, size } of inGap) {
      const [fromMain, fromCross] = middleOf.get(route.from)!;
      const [toMain, toCross] = middleOf.get(route.to)!;
      const start = columnStart[index] + columnMain[index] + exitRoom(index);
      const last = columnStart[index + 1] - entryRoom(index + 1) - 8;
      const middle = (start + last + 8) / 2;
      const bend = (middle - start) / 2;
      drawn.push({
        link: route.link,
        points: route.link.label
          ? [
              [fromMain + mainOf(route.from) / 2, fromCross],
              [start + 6, fromCross],
              [start + 6, center],
              [last - 6, center],
              [last - 6, toCross],
              [toMain - mainOf(route.to) / 2, toCross],
            ]
          : [
              [fromMain + mainOf(route.from) / 2, fromCross],
              [middle, fromCross],
              [middle, toCross],
              [toMain - mainOf(route.to) / 2, toCross],
            ],
        curve: [
          [fromMain + mainOf(route.from) / 2, fromCross],
          [start, fromCross],
          [start + bend, fromCross],
          [middle - bend, center],
          [middle, center],
          [middle + bend, center],
          [last - bend, toCross],
          [last, toCross],
          [toMain - mainOf(route.to) / 2, toCross],
        ],
        label: route.link.label ? [middle, center] : null,
      });
      before = Math.min(before, center - size / 2);
      after = Math.max(after, center + size / 2);
    }
  }

  const tracks = detours.map((route) => {
    const from = columnOf.get(route.from)!;
    const to = columnOf.get(route.to)!;
    const exit = columnStart[from] + columnMain[from] + 2 + (exits[from].indexOf(route) + 0.5) * TRACK;
    const entry = columnStart[to] - 10 - (entries[to].indexOf(route) + 0.5) * TRACK;
    const label = route.link.label ? mainOf(route.link.label) : 0;
    const half = Math.max(Math.abs(exit - entry), label) / 2;
    const middle = Math.min(Math.max((exit + entry) / 2, label / 2), totalMain - label / 2);
    return { route, exit, entry, middle, start: middle - half, end: middle + half, isBack: to <= from };
  });
  for (const isBack of [false, true]) {
    const lanes: Array<typeof tracks> = [];
    for (const track of tracks.filter((entry) => entry.isBack === isBack).sort((a, b) => a.end - a.start - (b.end - b.start))) {
      const lane = lanes.find((taken) => taken.every((other) => track.start > other.end + 8 || track.end < other.start - 8));
      if (lane) lane.push(track);
      else lanes.push([track]);
    }
    const side = isBack ? 1 : -1;
    for (const lane of lanes) {
      const size = Math.max(8, ...lane.map(({ route }) => (route.link.label ? crossOf(route.link.label) : 0)));
      const across = isBack ? after + LANE_GAP + size / 2 : before - LANE_GAP - size / 2;
      if (isBack) after += LANE_GAP + size;
      else before -= LANE_GAP + size;
      for (const { route, exit, entry, middle } of lane) {
        const [fromMain, fromCross] = middleOf.get(route.from)!;
        const [toMain, toCross] = middleOf.get(route.to)!;
        const leave = fromCross + (route.from.isPointed ? 0 : side * Math.min(7, crossOf(route.from) / 4));
        const arrive = toCross + (route.to.isPointed ? 0 : side * Math.min(7, crossOf(route.to) / 4));
        drawn.push({
          link: route.link,
          points: [
            [fromMain + mainOf(route.from) / 2, leave],
            [exit, leave],
            [exit, across],
            [entry, across],
            [entry, arrive],
            [toMain - mainOf(route.to) / 2, arrive],
          ],
          label: route.link.label ? [middle, across] : null,
        });
      }
    }
  }

  const place = ([along, across]: Point): readonly [number, number] => {
    const mirrored = PAD + (reversed ? totalMain - along : along);
    const beside = PAD + across - before;
    return horizontal ? [mirrored, beside] : [beside, mirrored];
  };
  for (const node of nodes) {
    const [x, y] = place(middleOf.get(node)!);
    node.x = x - node.w / 2;
    node.y = y - node.h / 2;
  }
  const curvePath = (points: Point[]): string => {
    const [a, b, c1, c2, c, d1, d2, d, e] = points.map((point) => place(point).map(round).join(" "));
    return `M ${a} L ${b} C ${c1}, ${c2}, ${c} C ${d1}, ${d2}, ${d} L ${e}`;
  };
  const size = { main: totalMain + PAD * 2, cross: after - before + PAD * 2 };
  return {
    width: horizontal ? size.main : size.cross,
    height: horizontal ? size.cross : size.main,
    links: drawn.map(({ link, points, curve, label }) => {
      const [x, y] = label ? place(label) : [0, 0];
      const corners = withoutBends(points.map(place));
      return {
        link,
        path: curve && !isSquare ? curvePath(curve) : roundedPath(corners),
        points: corners.map(([left, top]) => ({ x: left, y: top })),
        label: label && { x, y },
      };
    }),
  };
}
