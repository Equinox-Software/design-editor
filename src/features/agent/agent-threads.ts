// Who gets an instruction: the built-in agent, or a thread in T3 Code that is
// followed until it is done.

import { errorMessage } from "../../shared/text.ts";
import type { Editor } from "../../core/editing/state.ts";
import { agentInfo, agentPlaces, continueThread, followThread, startThread, type AgentPlace, type ThreadInfo, type ThreadProgress } from "../../api/agents.ts";
import type { Level, Toast } from "../../ui/alert.ts";
import { m } from "../../paraglide/messages.js";
import { el } from "../../ui/dom.ts";
import type { AgentChat, ChatMessage, TagLabel } from "./agent-chat.ts";

const BUILT_IN = "built-in";
const TARGET_KEY = "slate.agent";

export interface ThreadHost {
  toast: Toast;
  /** Brings the project file up to date; false when that did not work. */
  save(): Promise<boolean>;
  /** Opens a newer version of the project file. */
  refresh(): Promise<void>;
  /** An agent in T3 Code is done, has a question or stopped. */
  finished(title: string, text: string, thread: string, level: Level): void;
  /** Other agents can be chosen, or another one is. */
  changed(): void;
}

export interface AgentThreads {
  /** Whether the chosen agent works in T3 Code. */
  usesT3(): boolean;
  /** Where new work goes when no T3 Code agent is chosen; null without T3 Code. */
  defaultTarget(): string | null;
  /** Looks up where T3 Code can work on the open design. */
  load(): Promise<void>;
  /** Looks again when another project is open. */
  followProject(): void;
  /** Hands work to T3 Code and shows how it goes on. */
  handOver(message: string, about: { title: string; said?: { text: string; tags: TagLabel[] } }, target: string): Promise<boolean>;
}

export function createAgentThreads(editor: Editor, select: HTMLSelectElement, chat: AgentChat, host: ThreadHost): AgentThreads {
  let places: AgentPlace[] = [];
  /** The project the places were looked up for. */
  let project: string | null = null;

  const usesT3 = (): boolean => /^(new|thread):/.test(select.value);

  const showPlaces = (): void => {
    const wanted = select.value || (localStorage.getItem(TARGET_KEY) ?? BUILT_IN);
    const option = (value: string, label: string): HTMLOptionElement => {
      const node = el("option", "", label);
      node.value = value;
      return node;
    };
    const threads = places.flatMap((place) => place.threads);
    const groups = [
      { label: m.agent_thread_new_group(), options: places.map(({ place, label }) => option(`new:${place}`, m.agent_thread_new({ label }))) },
      {
        label: m.agent_thread_go_on(),
        options: [...new Map(threads.map((thread) => [thread.id, thread])).values()].map((thread) =>
          option(`thread:${thread.id}`, thread.isWorking ? m.agent_thread_busy({ title: thread.title }) : thread.title),
        ),
      },
    ].filter(({ options }) => options.length > 0);
    select.replaceChildren(
      option(BUILT_IN, m.agent_builtin()),
      ...groups.map(({ label, options }) => {
        const group = el("optgroup");
        group.label = label;
        group.append(...options);
        return group;
      }),
    );
    const values = [...select.options].map(({ value }) => value);
    select.value = values.includes(wanted) ? wanted : wanted.startsWith("new:") && values.length > 1 ? values[1] : BUILT_IN;
    select.classList.toggle("hidden", places.length === 0);
    host.changed();
  };

  const load = async (): Promise<void> => {
    const name = editor.file?.project ?? null;
    project = name;
    if (!name || !(await agentInfo())?.t3) return;
    // Asking T3 Code for its threads takes a moment, the choice of a new one should not.
    for (const withThreads of [false, true]) {
      if (!withThreads && places.length > 0) continue;
      const found = await agentPlaces(name, withThreads).catch(() => null);
      if (project !== name) return;
      if (!found) continue;
      places = found;
      showPlaces();
    }
  };

  const handOver = async (message: string, { title, said }: { title: string; said?: { text: string; tags: TagLabel[] } }, target: string): Promise<boolean> => {
    if (!(await host.save()) || !editor.file) return false;
    const { project: name, path } = editor.file;
    const instruction = { project: name, path, title, message };
    const known = places.flatMap((place) => place.threads).find(({ id }) => target === `thread:${id}`);
    let thread: ThreadInfo;
    try {
      if (known) await continueThread(known.id, instruction);
      thread = known ? Object.assign(known, { isWorking: true, isWaiting: false }) : await startThread(target.replace(/^new:/, ""), instruction);
    } catch (cause) {
      host.toast(`T3 Code: ${errorMessage(cause)}`, "error");
      return false;
    }
    if (said) chat.add({ role: "user", ...said });
    if (!known) {
      const place = places.find((entry) => target === `new:${entry.place}`) ?? places[0];
      place.threads.unshift(thread);
      select.value = "";
      showPlaces();
      select.value = `thread:${thread.id}`;
      host.changed();
    }
    const answer: ChatMessage = { role: "agent", text: m.agent_thread_working(), thread };
    chat.add(answer);
    const step = (progress: ThreadProgress): void => {
      Object.assign(thread, { title: progress.title, link: progress.link ?? thread.link, isWorking: progress.isWorking, isWaiting: progress.isWaiting });
      showPlaces();
      if (progress.reply) answer.text = progress.reply;
      else if (progress.error) answer.text = m.agent_thread_stopped({ error: progress.error });
      else if (progress.isWaiting) answer.text = m.agent_thread_waiting();
      else if (!progress.isWorking) answer.text = m.agent_thread_finished();
      chat.render();
      if (!progress.isWorking) {
        const headline = progress.error ? m.agent_thread_has_stopped : progress.isWaiting ? m.agent_thread_has_question : m.agent_thread_is_done;
        host.finished(
          headline({ title: progress.title || m.agent_thread_unnamed() }),
          answer.text,
          thread.id,
          progress.error ? "error" : progress.isWaiting ? "warning" : "success",
        );
      }
      if (editor.file?.project === name && editor.file.path === path) void host.refresh();
    };
    void followThread(thread.id, step).catch((cause: unknown) => {
      thread.isWorking = false;
      answer.text = errorMessage(cause);
      chat.render();
    });
    return true;
  };

  const followProject = (): void => {
    if ((editor.file?.project ?? null) === project) return;
    places = [];
    void load();
    showPlaces();
  };

  select.addEventListener("change", () => {
    // A thread belongs to one project, so only the kind of agent is kept.
    localStorage.setItem(TARGET_KEY, select.value.startsWith("thread:") ? "new:code" : select.value);
    host.changed();
  });

  return { usesT3, defaultTarget: () => (places.length > 0 ? `new:${places[0].place}` : null), load, followProject, handOver };
}
