// Lays out nodes in ranks that follow each other, with lines between them that
// run through no node. Diagrams in Markdown and the map of the screens share it.

import { planColumns, type Point } from "./graph-columns.ts";
import { leadCurves, leadDetours, leadLoops } from "./graph-lines.ts";
import { round, roundedPath, withoutBends } from "./graph-paths.ts";
import type { GraphLink, GraphNode } from "./graph-ranks.ts";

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

const PAD = 14;

/** Sets the places of the nodes and leads the links between them; `isSquare` draws the curves at right angles too. */
export function layoutGraph<N extends GraphNode, L extends GraphLink>(nodes: N[], links: L[], direction: string, isSquare = false): GraphLayout<L> {
  const isHorizontal = direction === "LR" || direction === "RL";
  const isReversed = direction === "BT" || direction === "RL";
  const plan = planColumns(nodes, links, isHorizontal);
  const reach = { before: 0, after: plan.breadth };
  const lines = [...leadLoops(plan), ...leadCurves(plan, reach), ...leadDetours(plan, reach)];

  const place = ([along, across]: Point): readonly [number, number] => {
    const main = PAD + (isReversed ? plan.length - along : along);
    const cross = PAD + across - reach.before;
    return isHorizontal ? [main, cross] : [cross, main];
  };
  for (const node of nodes) {
    const [x, y] = place(plan.middleOf.get(node)!);
    node.x = x - node.w / 2;
    node.y = y - node.h / 2;
  }
  const curvePath = (points: Point[]): string => {
    const [a, b, c1, c2, c, d1, d2, d, e] = points.map((point) => place(point).map(round).join(" "));
    return `M ${a} L ${b} C ${c1}, ${c2}, ${c} C ${d1}, ${d2}, ${d} L ${e}`;
  };
  const length = plan.length + PAD * 2;
  const breadth = reach.after - reach.before + PAD * 2;
  return {
    width: isHorizontal ? length : breadth,
    height: isHorizontal ? breadth : length,
    links: lines.map(({ link, points, curve, label }) => {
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
