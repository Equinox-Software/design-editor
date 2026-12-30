// The tasks left on layers for a coding agent.

import { findNode } from "../../core/design/tree.ts";
import type { Editor } from "../../core/editing/state.ts";
import { describeLayers, type Task, tasksOf } from "../../core/flow/agent-tags.ts";
import { m } from "../../paraglide/messages.js";
import { button, el } from "../../ui/dom.ts";
import { glyphButton } from "../../ui/glyphs.ts";

export interface TaskHost {
  copy(text: string, what: string): void;
  jump(id: string): void;
  canSend(): boolean;
  send(message: string, title: string): Promise<unknown>;
}

const ACTION = "btn btn-link btn-xs";

/** Where the design is, for an agent that reads the file; undefined before it was saved in a project. */
export const designPath = ({ file }: Editor): string | undefined => (file ? `${file.project}/${file.path}` : undefined);

const describe = (editor: Editor, tasks: Task[]): string =>
  describeLayers(
    editor.doc,
    editor.layout(),
    tasks.map((task) => ({ id: task.node.id, task: task.text })),
    { file: designPath(editor) },
  );

/** Returns what draws the list. */
export function createTaskList(editor: Editor, container: HTMLElement, host: TaskHost): () => void {
  const finish = (id: string): void =>
    editor.update((doc) => {
      const node = findNode(doc.root, id);
      if (node) delete node.task;
    });

  const head = (tasks: Task[]): HTMLElement => {
    const what = m.agent_task_label({ count: tasks.length });
    const bar = el("div", "flex items-center justify-between gap-2 text-muted text-xs");
    bar.append(
      el("span", "flex-1", tasks.length === 1 ? m.agent_task_count_one() : m.agent_task_count({ count: tasks.length })),
      glyphButton(ACTION, "copy", m.copy(), m.copy(), () => host.copy(describe(editor, tasks), what)),
    );
    if (host.canSend()) {
      const send = glyphButton(ACTION, "send", m.agent_task_send(), m.agent_task_send(), () => {
        send.disabled = true;
        const request = `Do ${tasks.length === 1 ? "this task" : "these tasks"} of the design.\n\n${describe(editor, tasks)}`;
        void host.send(request, what).finally(() => (send.disabled = false));
      });
      bar.append(send);
    }
    return bar;
  };

  const row = ({ node, text, path }: Task): HTMLElement => {
    const go = button("grid flex-1 min-w-0 py-1 px-0 bg-transparent text-left text-base", "", () => host.jump(node.id));
    go.append(el("span", "whitespace-pre-line", text), el("small", "text-muted truncate", path));
    const line = el("div", "flex items-center justify-between gap-2");
    line.append(
      go,
      glyphButton(ACTION, "check", m.agent_task_done(), m.agent_task_done(), () => finish(node.id)),
    );
    return line;
  };

  return () => {
    const tasks = tasksOf(editor.doc);
    container.classList.toggle("hidden", tasks.length === 0);
    if (tasks.length > 0) container.replaceChildren(head(tasks), ...tasks.map(row));
  };
}
