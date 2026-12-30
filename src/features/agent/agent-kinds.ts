// The kinds of agent that can get an instruction, and what the panel says for each.

import type { ThreadKind } from "../../api/agents.ts";
import { m } from "../../paraglide/messages.js";

export type AgentKind = "built-in" | ThreadKind;

interface KindTexts {
  placeholder: () => string;
  /** Below the input, while layers are tagged or only selected. */
  taggedHint: () => string;
  selectionHint: () => string;
}

export const KIND_TEXTS: Record<AgentKind, KindTexts> = {
  "built-in": { placeholder: m.agent_input_placeholder, taggedHint: m.agent_hint_tagged, selectionHint: m.agent_hint_selection },
  t3: { placeholder: m.agent_input_placeholder_t3, taggedHint: m.agent_hint_tagged_t3, selectionHint: m.agent_hint_selection_t3 },
};

/** The apps that threads run in. */
export const THREAD_APPS: Record<ThreadKind, { name: string; open: () => string }> = {
  t3: { name: "T3 Code", open: m.agent_open_t3 },
};
