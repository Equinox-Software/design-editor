// Who gets an instruction: the built-in agent, or a thread in T3 Code that is
// followed until it is done.

import {
  agentInfo,
  type AgentPlace,
  agentPlaces,
  continueThread,
  followThread,
  type Instruction,
  startThread,
  type ThreadInfo,
  type ThreadProgress,
} from "../../api/agents.ts";
import type { Editor } from "../../core/editing/state.ts";
import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import type { Level, Toast } from "../../ui/alert.ts";
import type { AgentChat, ChatMessage, TagLabel } from "./agent-chat.ts";
import { BUILT_IN, existingThread, fillTargets, isInT3, newThreadIn } from "./target-select.ts";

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

interface Work {
  title: string;
  /** What the person wrote, for the chat. */
  said?: { text: string; tags: TagLabel[] };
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
  handOver(message: string, work: Work, target: string): Promise<boolean>;
}

/** What the chat says about a thread; null while there is nothing new. */
function replyOf({ reply, error, isWaiting, isWorking }: ThreadProgress): string | null {
  if (reply) return reply;
  if (error) return m.agent_thread_stopped({ error });
  if (isWaiting) return m.agent_thread_waiting();
  return isWorking ? null : m.agent_thread_finished();
}

function endOf({ error, isWaiting, title }: ThreadProgress): { headline: string; level: Level } {
  const [headline, level] = error
    ? ([m.agent_thread_has_stopped, "error"] as const)
    : isWaiting
      ? ([m.agent_thread_has_question, "warning"] as const)
      : ([m.agent_thread_is_done, "success"] as const);
  return { headline: headline({ title: title || m.agent_thread_unnamed() }), level };
}

export function createAgentThreads(editor: Editor, select: HTMLSelectElement, chat: AgentChat, host: ThreadHost): AgentThreads {
  let places: AgentPlace[] = [];
  /** The project the places were looked up for. */
  let project: string | null = null;

  const openProject = (): string | null => editor.file?.project ?? null;

  const showPlaces = (wanted = select.value || (localStorage.getItem(TARGET_KEY) ?? BUILT_IN)): void => {
    fillTargets(select, places, wanted);
    host.changed();
  };

  const load = async (): Promise<void> => {
    const name = openProject();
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

  const threadOf = (target: string): ThreadInfo | undefined => places.flatMap((place) => place.threads).find(({ id }) => target === existingThread(id));

  /** Goes on in the thread of the target, or starts one; null when T3 Code does not take it. */
  const send = async (instruction: Instruction, target: string): Promise<ThreadInfo | null> => {
    const known = threadOf(target);
    try {
      if (!known) return await startThread(target.replace(/^new:/, ""), instruction);
      await continueThread(known.id, instruction);
      return Object.assign(known, { isWorking: true, isWaiting: false });
    } catch (cause) {
      host.toast(`T3 Code: ${errorMessage(cause)}`, "error");
      return null;
    }
  };

  /** Offers a thread that was just started, and chooses it for what comes next. */
  const addThread = (thread: ThreadInfo, target: string): void => {
    const place = places.find((entry) => target === newThreadIn(entry.place)) ?? places[0];
    place.threads.unshift(thread);
    showPlaces(existingThread(thread.id));
  };

  const follow = (thread: ThreadInfo, answer: ChatMessage, { project: name, path }: Instruction): void => {
    const step = (progress: ThreadProgress): void => {
      const { title, link, isWorking, isWaiting } = progress;
      Object.assign(thread, { title, link: link ?? thread.link, isWorking, isWaiting });
      showPlaces();
      answer.text = replyOf(progress) ?? answer.text;
      chat.render();
      if (!isWorking) {
        const { headline, level } = endOf(progress);
        host.finished(headline, answer.text, thread.id, level);
      }
      if (editor.file?.project === name && editor.file.path === path) void host.refresh();
    };
    void followThread(thread.id, step).catch((cause: unknown) => {
      thread.isWorking = false;
      answer.text = errorMessage(cause);
      chat.render();
    });
  };

  const handOver = async (message: string, { title, said }: Work, target: string): Promise<boolean> => {
    if (!(await host.save()) || !editor.file) return false;
    const instruction = { project: editor.file.project, path: editor.file.path, title, message };
    const isNew = !threadOf(target);
    const thread = await send(instruction, target);
    if (!thread) return false;
    if (said) chat.add({ role: "user", ...said });
    if (isNew) addThread(thread, target);
    const answer: ChatMessage = { role: "agent", text: m.agent_thread_working(), thread };
    chat.add(answer);
    follow(thread, answer, instruction);
    return true;
  };

  const followProject = (): void => {
    if (openProject() === project) return;
    places = [];
    void load();
    showPlaces();
  };

  select.addEventListener("change", () => {
    // A thread belongs to one project, so only the kind of agent is kept.
    localStorage.setItem(TARGET_KEY, select.value.startsWith("thread:") ? newThreadIn("code") : select.value);
    host.changed();
  });

  return {
    usesT3: () => isInT3(select.value),
    defaultTarget: () => (places.length > 0 ? newThreadIn(places[0].place) : null),
    load,
    followProject,
    handOver,
  };
}
