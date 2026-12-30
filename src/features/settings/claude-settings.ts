// The line of the settings about Claude Code: whether it knows the MCP servers
// for designs and for Jira and Confluence, with a button for what is missing.

import { type ClaudeInfo, claudeInfo, connectClaude, tryMcpServer } from "../../api/agents.ts";
import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import { say } from "../../ui/alert.ts";
import { button, el } from "../../ui/dom.ts";

export interface ClaudeRow {
  slate: HTMLElement;
  atlassian: HTMLElement;
}

/** Two controls that keep themselves up to date. `copyCommand` is the way for a terminal. */
export function claudeControls(copyCommand: () => void): ClaudeRow {
  const slate = el("div", "flex flex-wrap items-center justify-end gap-y-2 gap-x-2.5 max-sm:justify-start");
  const atlassian = el("div", "flex flex-wrap items-center justify-end gap-y-2 gap-x-2.5 max-sm:justify-start");
  const status = el("p", "empty:hidden basis-full m-0 text-sm");
  status.setAttribute("role", "status");

  const state = (isOn: boolean, text: string): HTMLElement =>
    el(
      "span",
      `inline-flex items-center gap-1.75 text-muted text-sm before:size-1.75 before:rounded-full before:bg-line-strong [&.on]:before:bg-success${isOn ? " on" : ""}`,
      text,
    );

  const work = async (busy: string, run: () => Promise<string>): Promise<void> => {
    for (const control of [...slate.querySelectorAll("button"), ...atlassian.querySelectorAll("button")]) control.disabled = true;
    say(status, busy, "busy");
    let message: [string, "success" | "error"];
    try {
      message = [await run(), "success"];
    } catch (cause) {
      message = [errorMessage(cause), "error"];
    }
    await refresh();
    say(status, ...message);
  };
  const connect = (server: "slate" | "atlassian", done: () => string): Promise<void> =>
    work(m.claude_connecting(), async () => {
      await connectClaude(server);
      return done();
    });
  const tryOut = (): Promise<void> =>
    work(m.claude_trying(), async () => {
      const { tools, ms } = await tryMcpServer();
      return m.claude_works({ tools: String(tools), ms: String(ms) });
    });

  const draw = (info: ClaudeInfo): void => {
    if (!info.isFound) {
      slate.replaceChildren(state(false, m.claude_missing()), button("btn btn-outline btn-sm", m.settings_copy_command(), copyCommand), status);
      atlassian.replaceChildren(state(false, m.claude_missing()));
      return;
    }
    const isReady = info.slate === "ready";
    slate.replaceChildren(
      state(isReady, isReady ? m.claude_connected() : info.slate === "other" ? m.claude_other() : m.claude_not_connected()),
      isReady
        ? button("btn btn-outline btn-sm", m.claude_try(), () => void tryOut())
        : button("btn btn-primary btn-sm", info.slate === "other" ? m.claude_update() : m.claude_connect(), () => void connect("slate", m.claude_ready)),
      status,
    );
    atlassian.replaceChildren(
      state(info.atlassian, info.atlassian ? m.claude_connected() : m.claude_not_connected()),
      ...(info.atlassian ? [] : [button("btn btn-outline btn-sm", m.claude_connect(), () => void connect("atlassian", m.claude_atlassian_ready))]),
    );
  };

  const refresh = async (): Promise<void> => {
    try {
      draw(await claudeInfo());
    } catch {
      draw({ isFound: false, slate: "missing", atlassian: false });
    }
  };
  void refresh();
  return { slate, atlassian };
}
