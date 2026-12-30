// The changes the agent suggests, each to accept or reject, below its message.

import { m } from "../../paraglide/messages.js";
import { button, el } from "../../ui/dom.ts";
import { type AgentChange, type AgentChangeKind, kindLabel } from "./agent-diff.ts";
import type { Suggestion } from "./suggestion.ts";

const LIST = "mt-1.5 border border-base-300 rounded-lg bg-base-100 flex flex-col overflow-hidden";
const ROW =
  "diff-row flex items-start gap-1.75 py-1.5 px-2 border-t border-t-base-300 text-sm leading-[1.35] first:border-t-0 cursor-default [&.accepted]:bg-primary-soft/28";
const BOX = "mt-0.5 mb-0 mx-0 accent-primary flex-none disabled:cursor-default";
const NOTE = "text-xs text-muted wrap-anywhere";
const KIND = "text-xs font-[650] uppercase tracking-[0.03em] py-px px-1.25 rounded-sm";
const KINDS: Record<AgentChangeKind, string> = {
  added: "text-[color:#1b7f4c] bg-[color:rgba(76,175,125,0.16)]",
  removed: "text-[color:#b43c32] bg-[color:rgba(217,108,79,0.16)]",
  changed: "text-[color:#8a5a00] bg-[color:rgba(242,184,75,0.2)]",
};
const CHOICE =
  "diff-choice border border-base-300 rounded-sm bg-transparent text-muted py-px px-1.25 text-xs leading-[1.35] hover:not-[:disabled]:border-primary hover:not-[:disabled]:text-base-content focus-visible:border-primary focus-visible:text-base-content disabled:opacity-55 disabled:cursor-default";
const ACCEPT =
  "accept aria-pressed:border-[color:color-mix(in_srgb,var(--success)_45%,var(--border))] aria-pressed:bg-[color:color-mix(in_srgb,var(--success)_14%,var(--surface))] aria-pressed:text-success";
const REJECT =
  "reject aria-pressed:border-[color:color-mix(in_srgb,var(--danger)_40%,var(--border))] aria-pressed:bg-[color:color-mix(in_srgb,var(--danger)_10%,var(--surface))] aria-pressed:text-error";

interface SuggestionActions {
  /** The person decided on a change, or on all of them. */
  changed(): void;
  apply(): void;
}

function describe({ kind, name, path, details }: AgentChange): HTMLElement {
  const head = el("span", "flex items-center gap-1.5 flex-wrap");
  head.append(el("span", `${KIND} ${KINDS[kind]}`, kindLabel(kind)), el("strong", "", name));
  if (path && path !== name) head.append(el("span", NOTE, path));
  const words = el("span", "flex flex-col gap-0.5 min-w-0");
  words.append(head, el("span", NOTE, details.join(" · ")));
  return words;
}

function changeRow(change: AgentChange, { selected, state }: Suggestion, changed: () => void): HTMLElement {
  const isAccepted = selected.has(change.id);
  const isLocked = state === "applied";
  const accept = (isWanted: boolean): void => {
    if (isWanted) selected.add(change.id);
    else selected.delete(change.id);
    changed();
  };
  const choice = (isYes: boolean, look: string, text: string, label: string): HTMLButtonElement => {
    const node = button(`${CHOICE} ${look}`, text, () => accept(isYes));
    node.setAttribute("aria-pressed", String(isAccepted === isYes));
    node.setAttribute("aria-label", label);
    node.disabled = isLocked;
    return node;
  };

  const box = el("input", BOX);
  Object.assign(box, { type: "checkbox", checked: isAccepted, disabled: isLocked });
  box.setAttribute("aria-label", `${kindLabel(change.kind)} ${change.name}`);
  box.addEventListener("change", () => accept(box.checked));
  const choices = el("span", "flex gap-0.75 flex-none ml-auto");
  choices.append(
    choice(true, ACCEPT, m.agent_accept(), m.agent_apply_aria({ name: change.name })),
    choice(false, REJECT, m.agent_reject(), m.agent_reject_aria({ name: change.name })),
  );
  const strength = isLocked ? "opacity-86" : isAccepted ? "" : "opacity-62";
  const row = el("div", `${ROW} ${strength} ${isAccepted ? "accepted" : "rejected"}`);
  row.title = change.path;
  row.append(box, describe(change), choices);
  return row;
}

function footer(suggestion: Suggestion, { apply, changed }: SuggestionActions): HTMLElement {
  const count = suggestion.selected.size;
  const total = suggestion.changes.length;
  const label = count === total ? m.agent_preview_apply({ count }) : m.agent_preview_apply_of({ count, total });
  const yes = button("btn btn-primary btn-xs", label, apply, m.agent_preview_apply_title());
  yes.disabled = count === 0;
  const no = button("btn btn-outline btn-xs", m.agent_preview_discard(), () => {
    suggestion.state = "discarded";
    changed();
  });
  const foot = el("div", "flex items-center gap-1.5 mt-1.5");
  foot.append(yes, no, el("span", "flex-1 min-w-0 truncate text-xs text-muted text-right", m.agent_preview_note()));
  return foot;
}

/** What is shown of changes that are not discarded. */
export function suggestionView(suggestion: Suggestion, actions: SuggestionActions): HTMLElement[] {
  const list = el("div", LIST);
  list.append(...suggestion.changes.map((change) => changeRow(change, suggestion, actions.changed)));
  return suggestion.state === "applied" ? [list] : [list, footer(suggestion, actions)];
}
