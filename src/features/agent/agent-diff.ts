// Compact node-level diff between what the agent had and what it suggests,
// and applying only the changes the user leaves switched on. Reuses the
// compare/merge primitives so partial application stays layer-precise.

import type { DesignDoc, DesignNode } from "../../core/design/model.ts";
import { textOfNode } from "../../core/design/model.ts";
import { compareDesigns, type LayerChange, type ScreenChange, type TokenChange } from "../../core/editing/compare.ts";
import { m } from "../../paraglide/messages.js";
import { removeNode, walkNodes } from "../../core/design/tree.ts";
import { applyLayerChange, takeScreen } from "../../core/editing/take-changes.ts";
import { screenIdOf, screenStateOf } from "../../core/flow/screens.ts";

export type AgentChangeKind = "added" | "removed" | "changed";

const KIND_LABELS: Record<AgentChangeKind, () => string> = {
  added: m.agent_kind_added,
  removed: m.agent_kind_removed,
  changed: m.agent_kind_changed,
};
export const kindLabel = (kind: AgentChangeKind): string => KIND_LABELS[kind]();

export interface AgentChange {
  id: string;
  kind: AgentChangeKind;
  type: "node" | "token";
  name: string;
  path: string;
  details: string[];
  /** Number of layers in the node's subtree (1 for a leaf). */
  layers: number;
  /** Layers this change adds, removes or edits, for jumping and history. */
  nodeIds: string[];
}

type Entry =
  | { change: AgentChange; kind: "screen"; screen: ScreenChange }
  | { change: AgentChange; kind: "layer"; screen: ScreenChange; layer: LayerChange }
  | { change: AgentChange; kind: "token"; token: TokenChange };

function countLayers(node: DesignNode): number {
  let count = 0;
  walkNodes([node], () => {
    count += 1;
  });
  return count;
}

const shorten = (text: string, max = 40): string => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

function nodeName(node: DesignNode): string {
  if (node.type === "frame") {
    const state = screenStateOf(node);
    return state === "default" ? screenIdOf(node) : `${screenIdOf(node)} · ${state}`;
  }
  return node.name || node.type;
}

function describeNode(node: DesignNode): string[] {
  const details: string[] = [];
  if (textOfNode(node).trim()) details.push(m.agent_detail_text({ text: shorten(textOfNode(node).trim()) }));
  if (node.fill !== "none" && node.fill) details.push(m.agent_detail_fill({ color: node.fill }));
  if (node.link?.screen) details.push(m.agent_detail_link({ screen: `${node.link.screen}${node.link.state ? ` · ${node.link.state}` : ""}` }));
  const layers = countLayers(node);
  if (layers > 1) details.push(m.count_layers({ count: layers }));
  if (details.length === 0) details.push(node.type);
  return details;
}

function entriesFor(before: DesignDoc, after: DesignDoc): Entry[] {
  const comparison = compareDesigns(before, after);
  const entries: Entry[] = [];
  let counter = 0;
  const nextId = (): string => `c${++counter}`;
  for (const screen of comparison.screens) {
    if (screen.kind === "same") continue;
    if (screen.kind === "added" && screen.after) {
      const node = screen.after;
      entries.push({
        kind: "screen",
        screen,
        change: {
          id: nextId(),
          kind: "added",
          type: "node",
          name: nodeName(node),
          path: node.name,
          details: describeNode(node),
          layers: countLayers(node),
          nodeIds: [node.id],
        },
      });
    } else if (screen.kind === "removed" && screen.before) {
      const node = screen.before;
      entries.push({
        kind: "screen",
        screen,
        change: {
          id: nextId(),
          kind: "removed",
          type: "node",
          name: nodeName(node),
          path: node.name,
          details: describeNode(node),
          layers: countLayers(node),
          nodeIds: [node.id],
        },
      });
    } else if (screen.kind === "changed") {
      for (const layer of screen.layers) {
        const node = layer.after ?? layer.before;
        if (!node) continue;
        entries.push({
          kind: "layer",
          screen,
          layer,
          change: {
            id: nextId(),
            kind: layer.kind,
            type: "node",
            name: node.name || node.type,
            path: layer.path,
            details: layer.details.length > 0 ? layer.details : describeNode(node),
            layers: countLayers(node),
            nodeIds: [node.id],
          },
        });
      }
    }
  }
  for (const token of comparison.tokens) {
    const kind: AgentChangeKind = token.before === null ? "added" : token.after === null ? "removed" : "changed";
    entries.push({
      kind: "token",
      token,
      change: {
        id: nextId(),
        kind,
        type: "token",
        name: token.name,
        path: m.agent_detail_token({ name: token.name }),
        details: [`${token.before ?? m.agent_detail_none()} → ${token.after ?? m.agent_kind_removed()}`],
        layers: 0,
        nodeIds: [],
      },
    });
  }
  return entries;
}

/** The compact added / removed / changed list between two designs. */
export function diffDocuments(before: DesignDoc, after: DesignDoc): AgentChange[] {
  return entriesFor(before, after).map((entry) => entry.change);
}

function screenIn(doc: DesignDoc, screen: ScreenChange): DesignNode | null {
  const candidates = [screen.before, screen.after].filter((node): node is DesignNode => node !== null);
  for (const candidate of candidates) {
    const byId = doc.root.find((node) => node.id === candidate.id);
    if (byId) return byId;
  }
  for (const candidate of candidates) {
    const wantedId = candidate.type === "frame" ? screenIdOf(candidate) : candidate.name;
    const wantedState = candidate.type === "frame" ? screenStateOf(candidate) : undefined;
    const match = doc.root.find((node) => {
      if (node.type !== candidate.type) return false;
      if (node.type === "frame") return screenIdOf(node) === wantedId && screenStateOf(node) === wantedState;
      return node.name === wantedId;
    });
    if (match) return match;
  }
  return null;
}

export interface ApplyAgentResult {
  doc: DesignDoc;
  applied: number;
  /** Selected changes that could not be applied to the current document. */
  skipped: string[];
}

/**
 * Applies only the chosen changes from `after` to a copy of `current`.
 * `base` and `after` are the documents the diff was computed from, so ids
 * still match when `current` is unchanged; unrelated later edits in `current`
 * stay untouched where possible.
 */
export function applyAgentChanges(base: DesignDoc, after: DesignDoc, selected: Iterable<string>, current: DesignDoc = base): ApplyAgentResult {
  const entries = entriesFor(base, after);
  const wanted = new Set(selected);
  const chosen = entries.filter((entry) => wanted.has(entry.change.id));
  if (chosen.length === 0) return { doc: structuredClone(current), applied: 0, skipped: [] };
  if (chosen.length === entries.length && JSON.stringify(current) === JSON.stringify(base)) {
    return { doc: structuredClone(after), applied: chosen.length, skipped: [] };
  }
  const work = structuredClone(current);
  let applied = 0;
  const skipped: string[] = [];
  for (const entry of chosen) {
    if (entry.kind === "token") {
      if (entry.token.after === null) delete work.tokens[entry.token.name];
      else work.tokens[entry.token.name] = entry.token.after;
      applied += 1;
      continue;
    }
    if (entry.kind === "screen") {
      if (entry.screen.kind === "added" && entry.screen.after) {
        takeScreen(work, null, after, entry.screen.after);
        applied += 1;
        continue;
      }
      if (entry.screen.kind === "removed") {
        const target = screenIn(work, entry.screen);
        if (target && removeNode(work, target.id)) applied += 1;
        else skipped.push(entry.change.id);
        continue;
      }
      skipped.push(entry.change.id);
      continue;
    }
    const screen = screenIn(work, entry.screen);
    if (screen && applyLayerChange(work, screen, entry.layer, after, "after")) applied += 1;
    else skipped.push(entry.change.id);
  }
  return { doc: work, applied, skipped };
}
