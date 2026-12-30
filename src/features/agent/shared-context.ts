// Tells the MCP server what is open and selected in the editor.

import { agentInfo } from "../../api/agents.ts";
import { sendJson } from "../../api/http.ts";
import { indexPaths } from "../../core/flow/agent-tags.ts";
import type { Editor } from "../../core/editing/state.ts";

const CONTEXT_DELAY = 500;

/** Keeps the MCP server informed about the open file, the selection and the tags. */
export function shareContext(editor: Editor, isDirty: () => boolean): void {
  let sent = "";
  let timer: ReturnType<typeof setTimeout> | undefined;

  const send = async (): Promise<void> => {
    if (!(await agentInfo())) return;
    const file = editor.file && { project: editor.file.project, path: editor.file.path };
    const context = { file, isDirty: isDirty(), selection: indexPaths(editor.doc, editor.selection), tags: indexPaths(editor.doc, editor.tags) };
    const text = JSON.stringify(context);
    if (text === sent) return;
    sent = text;
    await fetch("api/agent/context", sendJson("PUT", context)).catch(() => {});
  };
  const plan = (): void => {
    clearTimeout(timer);
    timer = setTimeout(() => void send(), CONTEXT_DELAY);
  };
  editor.onChange(plan);
  // Another window may have reported its own design in the meantime.
  window.addEventListener("focus", () => {
    sent = "";
    plan();
  });
  plan();
}
