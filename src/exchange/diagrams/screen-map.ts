// The map of the screens as data: which screens there are, and which ways lead from one to another.

import type { DesignDoc } from "../../core/design/model.ts";
import { DEFAULT_STATE } from "../../core/flow/screens.ts";
import type { FlowReport } from "../../core/flow/flow-report.ts";
import type { MapWay } from "./chart.ts";

export interface MapScreen {
  id: string;
  /** Names of its states, unless it only has the usual one. */
  states: string[];
  isStart: boolean;
  /** `missing` is linked but not drawn, `rest` stands for screens that are left out. */
  kind: "screen" | "missing" | "rest";
  frameId: string | null;
}

export interface MapLink {
  from: string;
  to: string;
  ways: MapWay[];
}

export interface ScreenMap {
  screens: MapScreen[];
  links: MapLink[];
}

/** The start comes first; ways that stay on a screen are not part of the map. */
export function screenMapOf(flow: FlowReport, doc: DesignDoc): ScreenMap {
  const frames = new Map(doc.root.map((frame) => [frame.id, frame]));
  const screens = flow.screens.map((screen): MapScreen => {
    const frame = screen.frames.map((id) => frames.get(id)!).find((entry) => entry.visible);
    const states = screen.states.map((state) => state.name);
    return {
      id: screen.id,
      states: states.length > 1 || states[0] !== DEFAULT_STATE ? states : [],
      isStart: flow.start === screen.id,
      kind: "screen",
      frameId: frame?.id ?? null,
    };
  });
  const known = new Set(screens.map((screen) => screen.id));
  const links = new Map<string, MapLink>();
  for (const edge of flow.edges) {
    if (edge.from === edge.to) continue;
    if (!known.has(edge.to)) {
      known.add(edge.to);
      screens.push({ id: edge.to, states: [], isStart: false, kind: "missing", frameId: null });
    }
    const key = JSON.stringify([edge.from, edge.to]);
    const link = links.get(key) ?? { from: edge.from, to: edge.to, ways: [] };
    links.set(key, link);
    const text = `${edge.path.length > 1 ? edge.nodeName : "On its own"}${edge.toState ? ` → ${edge.toState}` : ""}`;
    if (!link.ways.some((way) => way.text === text && way.when === (edge.when ?? ""))) link.ways.push({ text, when: edge.when ?? "", nodeId: edge.nodeId });
  }
  return { screens: screens.sort((a, b) => Number(b.isStart) - Number(a.isStart)), links: [...links.values()] };
}

/** Only a screen and the ones beside it; `most` on each side, the others counted. */
export function mapAround({ screens, links }: ScreenMap, id: string, most = 5): ScreenMap {
  const byId = new Map(screens.map((screen) => [screen.id, screen]));
  const side = (near: string[], rest: string): { shown: string[]; left: MapScreen[] } => {
    if (near.length <= most) return { shown: near, left: [] };
    const shown = near.slice(0, most - 1);
    return { shown, left: [{ id: rest, states: [], isStart: false, kind: "rest", frameId: null }] };
  };
  const from = links.filter((link) => link.to === id).map((link) => link.from);
  const to = links.filter((link) => link.from === id && !from.includes(link.to)).map((link) => link.to);
  const before = side(from, `${from.length - most + 1} more`);
  const after = side(to, `${to.length - most + 1} others`);
  const kept = new Set([...before.shown, id, ...after.shown]);
  return {
    screens: [...before.shown.map((name) => byId.get(name)!), ...before.left, byId.get(id)!, ...after.shown.map((name) => byId.get(name)!), ...after.left],
    links: [
      ...links.filter((link) => (link.to === id && kept.has(link.from)) || (link.from === id && kept.has(link.to))),
      ...before.left.map((screen) => ({ from: screen.id, to: id, ways: [] })),
      ...after.left.map((screen) => ({ from: id, to: screen.id, ways: [] })),
    ],
  };
}
