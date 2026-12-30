// Sorts the nodes of a graph into ranks that follow each other along its links.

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
export function orderedRanks<N extends GraphNode>(nodes: N[], links: GraphLink[]): N[][] {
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
