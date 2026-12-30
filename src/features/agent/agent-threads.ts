// Hands work to a thread of a coding agent, and follows it until it is done.

import { continueThread, followThread, type Instruction, startThread, type ThreadInfo, type ThreadProgress } from "../../api/agents.ts";
import type { Editor } from "../../core/editing/state.ts";
import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import type { Level, Toast } from "../../ui/alert.ts";
import type { AgentChat, ChatMessage, TagLabel } from "./agent-chat.ts";
import type { AgentChoice, ThreadTarget } from "./agent-choice.ts";
import { THREAD_APPS } from "./agent-kinds.ts";

export interface ThreadHost {
  toast: Toast;
  /** Brings the project file up to date; false when that did not work. */
  save(): Promise<boolean>;
  /** Opens a newer version of the project file. */
  refresh(): Promise<void>;
  /** The agent in a thread is done, has a question or stopped. */
  finished(title: string, text: string, thread: string, level: Level): void;
}

interface Work {
  title: string;
  /** What the person wrote, for the chat. */
  said?: { text: string; tags: TagLabel[] };
}

/** Resolves to whether the agent took the work. */
export type HandOver = (message: string, work: Work, target: ThreadTarget) => Promise<boolean>;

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

/** Goes on in the thread of the target, or starts one. */
async function send(instruction: Instruction, target: ThreadTarget): Promise<ThreadInfo> {
  if ("place" in target) return startThread(target.place, instruction);
  await continueThread(target.thread, instruction);
  return Object.assign(target.thread, { isWorking: true, isWaiting: false });
}

export function createHandOver(editor: Editor, choice: AgentChoice, chat: AgentChat, host: ThreadHost): HandOver {
  const follow = (thread: ThreadInfo, answer: ChatMessage, { project, path }: Instruction): void => {
    const step = (progress: ThreadProgress): void => {
      const { title, link, isWorking, isWaiting } = progress;
      Object.assign(thread, { title, link: link ?? thread.link, isWorking, isWaiting });
      choice.refresh();
      answer.text = replyOf(progress) ?? answer.text;
      chat.render();
      if (!isWorking) {
        const { headline, level } = endOf(progress);
        host.finished(headline, answer.text, thread.id, level);
      }
      if (editor.file?.project === project && editor.file.path === path) void host.refresh();
    };
    void followThread(thread, step).catch((cause: unknown) => {
      thread.isWorking = false;
      answer.text = errorMessage(cause);
      chat.render();
    });
  };

  return async (message, { title, said }, target) => {
    if (!(await host.save()) || !editor.file) return false;
    const instruction = { project: editor.file.project, path: editor.file.path, title, message };
    let thread: ThreadInfo;
    try {
      thread = await send(instruction, target);
    } catch (cause) {
      const { kind } = "place" in target ? target.place : target.thread;
      host.toast(`${THREAD_APPS[kind].name}: ${errorMessage(cause)}`, "error");
      return false;
    }
    if (said) chat.add({ role: "user", ...said });
    if ("place" in target) choice.add(thread, target.place);
    const answer: ChatMessage = { role: "agent", text: m.agent_thread_working(), thread };
    chat.add(answer);
    follow(thread, answer, instruction);
    return true;
  };
}
