// What an instruction of the built-in agent is, and what all of them share.
// The agent works on copies: the design somebody has open stays as it is.

import { findNode } from "../../../core/design/tree.ts";
import type { DesignDoc, DesignNode } from "../../../core/design/model.ts";
import { m } from "../../../paraglide/messages.js";

export interface AgentResult {
  reply: string;
  doc: DesignDoc;
  changedIds: string[];
  /** The instruction is none this agent knows. */
  isUnknown?: boolean;
}

export interface AgentRequest {
  /** What was asked for, as it was written. */
  input: string;
  doc: DesignDoc;
  selection: string[];
}

type Run<Result> = (request: AgentRequest, match: RegExpExecArray) => Result;

export interface Instruction {
  pattern: RegExp;
  /** Null leaves the request to the next instruction that fits. */
  run: Run<AgentResult | null>;
}

export function runFirst(instructions: readonly Instruction[], request: AgentRequest): AgentResult | null {
  for (const { pattern, run } of instructions) {
    const match = pattern.exec(request.input);
    const result = match && run(request, match);
    if (result) return result;
  }
  return null;
}

export const unchanged = ({ doc }: Pick<AgentRequest, "doc">, reply: string): AgentResult => ({ reply, doc, changedIds: [] });

export const layerCount = ({ length }: ArrayLike<unknown>): string => m.count_layers({ count: length });

export const idsOf = (nodes: readonly DesignNode[]): string[] => nodes.map((node) => node.id);

/** Existing nodes for the given selection ids, in selection order. */
export const selectedNodes = (doc: DesignDoc, selection: readonly string[]): DesignNode[] => selection.flatMap((id) => findNode(doc.root, id) ?? []);

/** Changes copies of the selected layers; `change` returns the reply. */
export function changeSelected({ doc, selection }: AgentRequest, change: (targets: DesignNode[]) => string): AgentResult {
  const work = structuredClone(doc);
  const targets = selectedNodes(work, selection);
  return { reply: change(targets), doc: work, changedIds: idsOf(targets) };
}

/** Asks for a selection when there is none to work on. */
export const onLayers =
  (run: Run<AgentResult>): Run<AgentResult> =>
  (request, match) =>
    selectedNodes(request.doc, request.selection).length === 0 ? unchanged(request, m.agent_need_selection()) : run(request, match);

export const unquoted = (text: string): string => text.trim().replace(/^["']|["']$/g, "");

/** A name or text somebody asks for, without filler words like "layer" or "saying". */
export function cleanPhrase(rest: string): string {
  const phrase = rest
    .trim()
    .replace(/^(?:layer|node)\b/i, "")
    .trim()
    .replace(/^(?:saying|that says|with|reading|:)\s*/i, "");
  return unquoted(phrase).trim();
}
