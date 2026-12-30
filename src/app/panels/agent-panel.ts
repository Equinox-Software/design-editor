// The panel for tasks to coding agents.

import type { Editor } from "../../core/editing/state.ts";
import { createAgentView, type AgentView } from "../../features/agent/agent-view.ts";
import { shareContext } from "../../features/agent/shared-context.ts";
import type { FileSession } from "../../features/projects/file-session.ts";
import { notify } from "../../platform/app-shell.ts";
import { copyText } from "../files/downloads.ts";
import { $ } from "../base/page.ts";
import type { Preferences } from "../settings/preferences.ts";
import { toast } from "../base/toast.ts";

export function createAgentPanel(editor: Editor, session: FileSession, preferences: Preferences, jump: (id: string) => void): AgentView {
  const agentView = createAgentView(
    editor,
    {
      panel: $("#agent-panel"),
      toggle: $<HTMLButtonElement>("#agent-toggle"),
      close: $<HTMLButtonElement>("#agent-close"),
      target: $<HTMLSelectElement>("#agent-target"),
      tasks: $("#agent-tasks"),
      messages: $("#agent-messages"),
      form: $<HTMLFormElement>("#agent-form"),
      tags: $("#agent-tags"),
      input: $<HTMLTextAreaElement>("#agent-input"),
      hint: $("#agent-hint"),
      pick: $<HTMLButtonElement>("#agent-pick"),
      task: $<HTMLButtonElement>("#agent-task"),
      history: $("#agent-history"),
      prompts: $("#agent-prompts"),
    },
    {
      toast,
      copy: copyText,
      jump: (id) => jump(id),
      save: async () => !session.isDirty() || (await session.save()),
      refresh: () => session.refresh(),
      finished: (title, text, thread, level) => {
        if (preferences.get().notifyAgent) void notify(title, text.slice(0, 200), thread);
        if (!agentView.isOpen()) toast(title, level);
      },
    },
  );
  editor.onChange(agentView.render);
  shareContext(editor, () => session.isDirty());
  return agentView;
}
