// Which agents can be chosen: the built-in one, a new thread in a place of the open project, or a thread that is there.

import { agentInfo, type AgentPlace, agentPlaces, type ThreadInfo } from "../../api/agents.ts";
import type { Editor } from "../../core/editing/state.ts";
import { m } from "../../paraglide/messages.js";
import { el, option } from "../../ui/dom.ts";
import type { AgentKind } from "./agent-kinds.ts";

/** A thread to go on in, or a place for a new one. */
export type ThreadTarget = { thread: ThreadInfo } | { place: AgentPlace };

export interface AgentChoice {
  /** The kind of the chosen agent. */
  kind(): AgentKind;
  /** Where the chosen agent works; null for the built-in one. */
  target(): ThreadTarget | null;
  /** Where new work goes when nobody chose; null when only the built-in agent is there. */
  usualTarget(): ThreadTarget | null;
  /** Looks up who can work on the open design. */
  load(): Promise<void>;
  /** Looks again when another project is open. */
  followProject(): void;
  /** Offers a thread that was just started in a place, and chooses it for what comes next. */
  add(thread: ThreadInfo, place: AgentPlace): void;
  /** Shows what is now known of the threads. */
  refresh(): void;
}

const CHOICE_KEY = "slate.agent";
const BUILT_IN = "built-in";
const PLACE_PREFIX = "new:";
const THREAD_PREFIX = "thread:";

const placeValue = (place: AgentPlace["place"]): string => `${PLACE_PREFIX}${place}`;
const threadValue = (id: string): string => `${THREAD_PREFIX}${id}`;

function group(label: string, options: HTMLOptionElement[]): HTMLOptGroupElement[] {
  if (options.length === 0) return [];
  const node = el("optgroup");
  node.label = label;
  node.append(...options);
  return [node];
}

/** Shows the choices, with the wanted one chosen when it is among them. */
function fillChoices(select: HTMLSelectElement, places: readonly AgentPlace[], wanted: string): void {
  const threads = new Map(places.flatMap((place) => place.threads).map((thread) => [thread.id, thread]));
  select.replaceChildren(
    option(BUILT_IN, m.agent_builtin()),
    ...group(
      m.agent_thread_new_group(),
      places.map(({ place, label }) => option(placeValue(place), m.agent_thread_new({ label }))),
    ),
    ...group(
      m.agent_thread_go_on(),
      [...threads.values()].map(({ id, title, isWorking }) => option(threadValue(id), isWorking ? m.agent_thread_busy({ title }) : title)),
    ),
  );
  const values = [...select.options].map(({ value }) => value);
  const another = wanted.startsWith(PLACE_PREFIX) && values.length > 1 ? values[1] : BUILT_IN;
  select.value = values.includes(wanted) ? wanted : another;
  select.classList.toggle("hidden", places.length === 0);
}

/** `changed` is called when other agents can be chosen, or another one is. */
export function createAgentChoice(editor: Editor, select: HTMLSelectElement, changed: () => void): AgentChoice {
  let places: AgentPlace[] = [];
  /** The project the places were looked up for. */
  let project: string | null = null;

  const openProject = (): string | null => editor.file?.project ?? null;

  const show = (wanted = select.value || (localStorage.getItem(CHOICE_KEY) ?? BUILT_IN)): void => {
    fillChoices(select, places, wanted);
    changed();
  };

  const target = (): ThreadTarget | null => {
    const thread = places.flatMap((place) => place.threads).find(({ id }) => select.value === threadValue(id));
    if (thread) return { thread };
    const place = places.find((entry) => select.value === placeValue(entry.place));
    return place ? { place } : null;
  };

  const kind = (): AgentKind => {
    const chosen = target();
    if (!chosen) return "built-in";
    return "thread" in chosen ? chosen.thread.kind : chosen.place.kind;
  };

  const load = async (): Promise<void> => {
    const name = openProject();
    project = name;
    if (!name || !(await agentInfo())?.t3) return;
    // Asking for the threads takes a moment, the choice of a new one should not.
    for (const withThreads of [false, true]) {
      if (!withThreads && places.length > 0) continue;
      const found = await agentPlaces(name, withThreads).catch(() => null);
      if (project !== name) return;
      if (!found) continue;
      places = found;
      show();
    }
  };

  const followProject = (): void => {
    if (openProject() === project) return;
    places = [];
    void load();
    show();
  };

  select.addEventListener("change", () => {
    // A thread belongs to one project, so only the kind of agent is kept.
    localStorage.setItem(CHOICE_KEY, select.value.startsWith(THREAD_PREFIX) ? placeValue("code") : select.value);
    changed();
  });

  return {
    kind,
    target,
    usualTarget: () => (places.length > 0 ? { place: places[0] } : null),
    load,
    followProject,
    add(thread, { place }) {
      const home = places.find((entry) => entry.place === place) ?? places[0];
      home.threads.unshift(thread);
      show(threadValue(thread.id));
    },
    refresh: () => show(),
  };
}
