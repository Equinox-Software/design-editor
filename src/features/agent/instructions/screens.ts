// Instructions about screens, their states and the ways between them.

import { findNode } from "../../../core/design/tree.ts";
import type { DesignNode } from "../../../core/design/model.ts";
import { addScreen, addScreenState, screenIdOf } from "../../../core/flow/screens.ts";
import { m } from "../../../paraglide/messages.js";
import {
  type AgentRequest,
  type AgentResult,
  changeSelected,
  cleanPhrase,
  idsOf,
  type Instruction,
  layerCount,
  selectedNodes,
  unchanged,
} from "./instruction.ts";

const selectedScreens = ({ doc, selection }: AgentRequest): DesignNode[] => selectedNodes(doc, selection).filter((node) => doc.root.includes(node));

function newScreen({ doc }: AgentRequest, wanted: string): AgentResult {
  const work = structuredClone(doc);
  const name = cleanPhrase(wanted);
  const frame = addScreen(work, name);
  if (!frame) return unchanged({ doc }, m.agent_screen_exists({ name }));
  return { reply: m.agent_screen_added({ name: frame.name }), doc: work, changedIds: [frame.id] };
}

/** Duplicates the selected screens as another state of the same screen. */
function addState(request: AgentRequest, wanted: string): AgentResult {
  if (request.selection.length === 0) return unchanged(request, m.agent_need_selection());
  const state = cleanPhrase(wanted);
  const work = structuredClone(request.doc);
  const created = selectedNodes(work, request.selection).flatMap((source) => addScreenState(work, source.id, state) ?? []);
  if (created.length === 0) return unchanged(request, m.agent_state_exists({ state }));
  return { reply: m.agent_state_added({ count: created.length }), doc: work, changedIds: idsOf(created) };
}

/** Reads "Checkout in state error" as a screen and its state. */
function readTarget(text: string): { screen: string; state?: string } {
  const target = cleanPhrase(text);
  const inState = /\b(?:in\s+)?state\s+(.+)$/i.exec(target);
  return inState ? { screen: target.slice(0, inState.index).trim(), state: cleanPhrase(inState[1]) } : { screen: target };
}

function linkTo(request: AgentRequest, text: string): AgentResult {
  if (request.selection.length === 0) return unchanged(request, m.agent_need_selection());
  const { screen, state } = readTarget(text);
  if (!screen) return unchanged(request, m.agent_link_where());
  return changeSelected(request, (targets) => {
    for (const node of targets) node.link = state ? { screen, state } : { screen };
    return m.agent_link_done({ layers: layerCount(targets), target: `${screen}${state ? ` · ${state}` : ""}` });
  });
}

function startWith(request: AgentRequest): AgentResult | null {
  if (/\bstate\b/i.test(request.input)) return null;
  const [chosen] = selectedScreens(request);
  if (!chosen) return unchanged(request, m.agent_start_need());
  const work = structuredClone(request.doc);
  for (const frame of work.root) if (frame.screen?.start) frame.screen.start = false;
  const target = findNode(work.root, chosen.id)!;
  target.screen = { ...target.screen, start: true };
  return { reply: m.agent_start_done({ name: target.name }), doc: work, changedIds: [target.id] };
}

function setState(request: AgentRequest, wanted: string): AgentResult {
  const screens = selectedScreens(request);
  if (screens.length === 0) return unchanged(request, m.agent_state_need());
  const state = cleanPhrase(wanted);
  return changeSelected({ ...request, selection: idsOf(screens) }, (targets) => {
    for (const node of targets) {
      node.screen = { ...node.screen, state };
      node.screen.id ??= screenIdOf(node);
    }
    return m.agent_state_set({ state, screens: m.count_screens({ count: targets.length }) });
  });
}

export const SCREENS: readonly Instruction[] = [
  { pattern: /\b(?:new|add|create)\s+screen\b\s*(.*)$/i, run: (request, [, name]) => newScreen(request, name) },
  { pattern: /\b(?:add|new)\s+state\s+(.+)$/i, run: (request, [, state]) => addState(request, state) },
  { pattern: /\blink\b(?:\s+(?:selection|it|them))?\s+to\s+(.+)$/i, run: (request, [, target]) => linkTo(request, target) },
  { pattern: /\b(?:start|mark)\b.*\bscreen\b/i, run: startWith },
  { pattern: /^(?:set\s+)?state\s+(.+)$/i, run: (request, [, state]) => setState(request, state) },
];
