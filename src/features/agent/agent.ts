// Deterministic local stand-in for the design agent: a small command
// interpreter over the design document. No LLM and no network.

import type { DesignDoc } from "../../core/design/model.ts";
import { m } from "../../paraglide/messages.js";
import { ARRANGEMENTS } from "./instructions/arrange.ts";
import { EDITS, ICON_CHANGES, LOOK_CHANGES } from "./instructions/change.ts";
import { CREATIONS } from "./instructions/create.ts";
import { IMPROVEMENTS } from "./instructions/improve.ts";
import { type AgentResult, runFirst, unchanged } from "./instructions/instruction.ts";
import { SCREENS } from "./instructions/screens.ts";

/** The first one that fits is taken. */
const INSTRUCTIONS = [...IMPROVEMENTS, ...CREATIONS, ...ICON_CHANGES, ...SCREENS, ...EDITS, ...ARRANGEMENTS, ...LOOK_CHANGES];

export function runAgent(prompt: string, doc: DesignDoc, selection: string[]): AgentResult {
  const input = prompt.trim();
  if (!input) return unchanged({ doc }, m.agent_help());
  return runFirst(INSTRUCTIONS, { input, doc, selection }) ?? { ...unchanged({ doc }, m.agent_help()), isUnknown: true };
}
