// Leads the lines of a graph past its nodes, once these have their places.

import { type GraphPlan, LOOP, type Point, type Route, TRACK } from "./graph-columns.ts";
import type { GraphLink, GraphNode } from "./graph-ranks.ts";

export interface GraphLine<L extends GraphLink> {
  link: L;
  points: Point[];
  /** The points of the same line when it is drawn as a curve. */
  curve?: Point[];
  label: Point | null;
}

/** How far the lines reach across the columns, on both sides. */
export interface Reach {
  before: number;
  after: number;
}

const LANE_GAP = 8;

/** Moves centers apart until the labels do not overlap, keeping their middle. */
function spread(labels: Array<{ center: number; size: number }>): void {
  if (labels.length === 0) return;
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

/** Lines from a node to itself, one inside the other, with their labels stacked above. */
export function leadLoops<N extends GraphNode, L extends GraphLink>({ loops, middleOf, mainOf, crossOf }: GraphPlan<N, L>): Array<GraphLine<L>> {
  return [...loops].flatMap(([node, routes]) => {
    const [middle, center] = middleOf.get(node)!;
    const edge = center - crossOf(node) / 2;
    let labelEdge = edge - LOOP;
    return routes.map(({ link }, index): GraphLine<L> => {
      const reach = Math.min(12, mainOf(node) / 4) + index * 5;
      const size = link.label ? crossOf(link.label) : 0;
      labelEdge -= size;
      const points: Point[] = [
        [middle - reach, edge],
        [middle - reach, edge - LOOP],
        [middle + reach, edge - LOOP],
        [middle + reach, edge],
      ];
      return { link, points, label: link.label ? [middle, labelEdge + size / 2] : null };
    });
  });
}

/** Lines to the next column run through the gap between the two. */
export function leadCurves<N extends GraphNode, L extends GraphLink>(plan: GraphPlan<N, L>, reach: Reach): Array<GraphLine<L>> {
  const { curves, columnOf, columns, middleOf, mainOf, crossOf } = plan;
  const lead = ({ link, from, to }: Route<N, L>, index: number, center: number): GraphLine<L> => {
    const [fromMain, fromCross] = middleOf.get(from)!;
    const [toMain, toCross] = middleOf.get(to)!;
    const first: Point = [fromMain + mainOf(from) / 2, fromCross];
    const end: Point = [toMain - mainOf(to) / 2, toCross];
    const start = columns[index].end + columns[index].exitRoom;
    const last = columns[index + 1].start - columns[index + 1].entryRoom - 8;
    const middle = (start + last + 8) / 2;
    const bend = (middle - start) / 2;
    const corners: Point[] = link.label
      ? [
          [start + 6, fromCross],
          [start + 6, center],
          [last - 6, center],
          [last - 6, toCross],
        ]
      : [
          [middle, fromCross],
          [middle, toCross],
        ];
    const curve: Point[] = [
      first,
      [start, fromCross],
      [start + bend, fromCross],
      [middle - bend, center],
      [middle, center],
      [middle + bend, center],
      [last - bend, toCross],
      [last, toCross],
      end,
    ];
    return { link, points: [first, ...corners, end], curve, label: link.label ? [middle, center] : null };
  };

  return [...columns.keys()].flatMap((index) => {
    const inGap = curves
      .filter(({ from }) => columnOf.get(from) === index)
      .map((route) => ({
        route,
        center: (middleOf.get(route.from)![1] + middleOf.get(route.to)![1]) / 2,
        size: route.link.label ? crossOf(route.link.label) : 0,
      }));
    spread(inGap.filter(({ route }) => route.link.label));
    for (const { center, size } of inGap) {
      reach.before = Math.min(reach.before, center - size / 2);
      reach.after = Math.max(reach.after, center + size / 2);
    }
    return inGap.map(({ route, center }) => lead(route, index, center));
  });
}

interface Detour<N extends GraphNode, L extends GraphLink> {
  route: Route<N, L>;
  /** Where it leaves the gap after its first node, and where it turns into the one before its last. */
  exit: number;
  entry: number;
  middle: number;
  start: number;
  end: number;
  isBack: boolean;
}

/** Puts detours that do not touch into one lane, the short ones closest to the nodes. */
function lanesOf<N extends GraphNode, L extends GraphLink>(detours: Array<Detour<N, L>>): Array<Array<Detour<N, L>>> {
  const lanes: Array<Array<Detour<N, L>>> = [];
  for (const detour of detours.sort((a, b) => a.end - a.start - (b.end - b.start))) {
    const lane = lanes.find((taken) => taken.every((other) => detour.start > other.end + 8 || detour.end < other.start - 8));
    if (lane) lane.push(detour);
    else lanes.push([detour]);
  }
  return lanes;
}

/** All other lines run in lanes beside the nodes: those that skip columns on one side, those back on the other. */
export function leadDetours<N extends GraphNode, L extends GraphLink>(plan: GraphPlan<N, L>, reach: Reach): Array<GraphLine<L>> {
  const { columnOf, columns, middleOf, mainOf, crossOf, length } = plan;
  const detours = plan.detours.map((route): Detour<N, L> => {
    const [from, to] = [columnOf.get(route.from)!, columnOf.get(route.to)!];
    const exit = columns[from].end + 2 + (columns[from].exits.indexOf(route) + 0.5) * TRACK;
    const entry = columns[to].start - 10 - (columns[to].entries.indexOf(route) + 0.5) * TRACK;
    const label = route.link.label ? mainOf(route.link.label) : 0;
    const half = Math.max(Math.abs(exit - entry), label) / 2;
    const middle = Math.min(Math.max((exit + entry) / 2, label / 2), length - label / 2);
    return { route, exit, entry, middle, start: middle - half, end: middle + half, isBack: to <= from };
  });

  const lead = ({ route: { link, from, to }, exit, entry, middle, isBack }: Detour<N, L>, across: number): GraphLine<L> => {
    const [fromMain, fromCross] = middleOf.get(from)!;
    const [toMain, toCross] = middleOf.get(to)!;
    const besideMiddle = (node: N): number => (node.isPointed ? 0 : (isBack ? 1 : -1) * Math.min(7, crossOf(node) / 4));
    const leave = fromCross + besideMiddle(from);
    const arrive = toCross + besideMiddle(to);
    const points: Point[] = [
      [fromMain + mainOf(from) / 2, leave],
      [exit, leave],
      [exit, across],
      [entry, across],
      [entry, arrive],
      [toMain - mainOf(to) / 2, arrive],
    ];
    return { link, points, label: link.label ? [middle, across] : null };
  };

  return [false, true].flatMap((isBack) =>
    lanesOf(detours.filter((detour) => detour.isBack === isBack)).flatMap((lane) => {
      const size = Math.max(8, ...lane.map(({ route }) => (route.link.label ? crossOf(route.link.label) : 0)));
      const across = isBack ? reach.after + LANE_GAP + size / 2 : reach.before - LANE_GAP - size / 2;
      if (isBack) reach.after += LANE_GAP + size;
      else reach.before -= LANE_GAP + size;
      return lane.map((detour) => lead(detour, across));
    }),
  );
}
