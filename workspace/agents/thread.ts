// A conversation with a coding agent that a design can be linked to.

export interface AgentThread {
  id: string;
  /** A thread of T3 Code, or a session of Claude Code or Claude Desktop. */
  agent: "t3" | "claude";
  title: string;
  /** Opens it; null when there is no address for it. */
  link: string | null;
  isWorking: boolean;
  isWaiting: boolean;
}

export interface AgentProgress extends AgentThread {
  /** What the agent said last. */
  reply: string | null;
  error: string | null;
}

const CLAUDE_ID = /[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/i;

/**
 * Finds what a person pasted: the address or id of a thread in T3 Code, or the
 * id of a session, also inside of `claude --resume <id>` or the path of its file.
 */
export function readReference(pasted: string): Pick<AgentThread, "agent" | "id"> | null {
  const text = pasted.trim();
  if (/^t3-thread:|^https?:/.test(text)) {
    const id = decodeURIComponent(
      text
        .replace(/[?#].*$/, "")
        .split("/")
        .filter(Boolean)
        .at(-1) ?? "",
    );
    return /^[\w-]{8,80}$/.test(id) ? { agent: "t3", id } : null;
  }
  const id = CLAUDE_ID.exec(text)?.[0];
  if (id && (text === id || /claude|\.jsonl$/.test(text))) return { agent: "claude", id };
  return /^[\w-]{8,80}$/.test(text) && !text.startsWith("-") ? { agent: "t3", id: text } : null;
}
