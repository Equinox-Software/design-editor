// The list of who can get an instruction: the built-in agent, a new thread in T3 Code, or one that is there.

import type { AgentPlace } from "../../api/agents.ts";
import { m } from "../../paraglide/messages.js";
import { el } from "../../ui/dom.ts";

export const BUILT_IN = "built-in";

export const newThreadIn = (place: string): string => `new:${place}`;
export const existingThread = (id: string): string => `thread:${id}`;
export const isInT3 = (target: string): boolean => /^(new|thread):/.test(target);

function option(value: string, label: string): HTMLOptionElement {
  const node = el("option", "", label);
  node.value = value;
  return node;
}

function group(label: string, options: HTMLOptionElement[]): HTMLOptGroupElement[] {
  if (options.length === 0) return [];
  const node = el("optgroup");
  node.label = label;
  node.append(...options);
  return [node];
}

/** Shows the choices, with the wanted one chosen when it is among them. */
export function fillTargets(select: HTMLSelectElement, places: readonly AgentPlace[], wanted: string): void {
  const threads = new Map(places.flatMap((place) => place.threads).map((thread) => [thread.id, thread]));
  select.replaceChildren(
    option(BUILT_IN, m.agent_builtin()),
    ...group(
      m.agent_thread_new_group(),
      places.map(({ place, label }) => option(newThreadIn(place), m.agent_thread_new({ label }))),
    ),
    ...group(
      m.agent_thread_go_on(),
      [...threads.values()].map(({ id, title, isWorking }) => option(existingThread(id), isWorking ? m.agent_thread_busy({ title }) : title)),
    ),
  );
  const values = [...select.options].map(({ value }) => value);
  const another = wanted.startsWith("new:") && values.length > 1 ? values[1] : BUILT_IN;
  select.value = values.includes(wanted) ? wanted : another;
  select.classList.toggle("hidden", places.length === 0);
}
