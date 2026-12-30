// Places the nodes of a graph in columns that follow each other. Everything here is measured
// `main`, along the direction of the graph, and `cross`, along a column.

import { type GraphLink, type GraphNode, orderedRanks } from "./graph-ranks.ts";

interface Size {
  w: number;
  h: number;
}

export type Point = readonly [main: number, cross: number];

export interface Route<N extends GraphNode, L extends GraphLink> {
  link: L;
  from: N;
  to: N;
}

export interface GraphPlan<N extends GraphNode, L extends GraphLink> {
  /** Lines from a node to itself. */
  loops: Map<N, Array<Route<N, L>>>;
  /** Lines to the next column. */
  curves: Array<Route<N, L>>;
  /** All others: they leave into the gap after a column and come back in the one before their target. */
  detours: Array<Route<N, L>>;
  columnOf: Map<N, number>;
  columns: Array<Column<N, L>>;
  middleOf: Map<N, Point>;
  mainOf: (size: Size) => number;
  crossOf: (size: Size) => number;
  length: number;
  breadth: number;
}

interface Column<N extends GraphNode, L extends GraphLink> {
  nodes: N[];
  start: number;
  length: number;
  end: number;
  breadth: number;
  /** The detours that leave after it and those that arrive before it, each with a track of its own. */
  exits: Array<Route<N, L>>;
  entries: Array<Route<N, L>>;
  exitRoom: number;
  entryRoom: number;
}

/** The room between two detours that run beside each other in a gap. */
export const TRACK = 10;
export const LOOP = 14;
const NODE_GAP = 28;
const LEAST_GAP = 44;

export function planColumns<N extends GraphNode, L extends GraphLink>(nodes: N[], links: L[], isHorizontal: boolean): GraphPlan<N, L> {
  const mainOf = (size: Size): number => (isHorizontal ? size.w : size.h);
  const crossOf = (size: Size): number => (isHorizontal ? size.h : size.w);
  const ranks = orderedRanks(nodes, links);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const columnOf = new Map(ranks.flatMap((rank, index) => rank.map((node) => [node, index] as const)));

  const routes = links.map((link): Route<N, L> => ({ link, from: byId.get(link.from)!, to: byId.get(link.to)! }));
  const isNext = ({ from, to }: Route<N, L>): boolean => columnOf.get(to) === columnOf.get(from)! + 1;
  const loops = Map.groupBy(
    routes.filter(({ from, to }) => from === to),
    ({ from }) => from,
  );
  const curves = routes.filter(isNext);
  const detours = routes.filter((route) => route.from !== route.to && !isNext(route));

  const loopLabels = (node: N): Size[] => (loops.get(node) ?? []).flatMap(({ link }) => link.label ?? []);
  const loopRoom = (node: N): number => (loops.has(node) ? LOOP + loopLabels(node).reduce((sum, label) => sum + crossOf(label), 0) : 0);

  let main = 0;
  let gap = 0;
  const columns = ranks.map((rank, index): Column<N, L> => {
    const exits = detours.filter(({ from }) => columnOf.get(from) === index);
    const entries = detours.filter(({ to }) => columnOf.get(to) === index);
    const exitRoom = exits.length > 0 ? 4 + exits.length * TRACK : 0;
    const entryRoom = entries.length > 0 ? 8 + entries.length * TRACK : 0;
    const start = main + (gap + entryRoom);
    const length = Math.max(...rank.flatMap((node) => [mainOf(node), ...loopLabels(node).map(mainOf)]));
    const end = start + length;
    const labels = curves.filter(({ from }) => columnOf.get(from) === index).flatMap(({ link }) => (link.label ? mainOf(link.label) + 40 : []));
    main = start + (length + exitRoom);
    gap = Math.max(LEAST_GAP, ...labels);
    const breadth = rank.reduce((sum, node) => sum + crossOf(node) + loopRoom(node), 0) + NODE_GAP * (rank.length - 1);
    return { nodes: rank, start, length, end, breadth, exits, entries, exitRoom, entryRoom };
  });
  const breadth = Math.max(...columns.map((column) => column.breadth));

  const middleOf = new Map<N, Point>();
  for (const column of columns) {
    let across = (breadth - column.breadth) / 2;
    for (const node of column.nodes) {
      across += loopRoom(node);
      middleOf.set(node, [column.start + column.length / 2, across + crossOf(node) / 2]);
      across += crossOf(node) + NODE_GAP;
    }
  }
  return { loops, curves, detours, columnOf, columns, middleOf, mainOf, crossOf, length: main, breadth };
}
