// The tasks left on layers for a coding agent.

import { describeLayers, tasksOf } from "../../core/flow/agent-tags.ts";
import { findNode } from "../../core/design/model.ts";
import { m } from "../../paraglide/messages.js";
import type { Editor } from "../../core/editing/state.ts";
import { button, el } from "../../ui/dom.ts";
import { glyphButton } from "../../ui/glyphs.ts";

export interface TaskHost {
  copy(text: string, what: string): void;
  jump(id: string): void;
  canSend(): boolean;
  send(message: string, title: string): Promise<unknown>;
}

/** Returns what draws the list. */
export function createTaskList(editor: Editor, container: HTMLElement, host: TaskHost): () => void {
  const finishTask = (id: string): void =>
    editor.update((doc) => {
      const node = findNode(doc.root, id);
      if (node) delete node.task;
    });

  const render = (): void => {
    const tasks = tasksOf(editor.doc);
    container.classList.toggle("hidden", tasks.length === 0);
    if (tasks.length === 0) return;
    const what = m.agent_task_label({ count: tasks.length });
    const describe = (): string => {
      const file = editor.file ? `${editor.file.project}/${editor.file.path}` : undefined;
      return describeLayers(
        editor.doc,
        editor.layout(),
        tasks.map((task) => ({ id: task.node.id, task: task.text })),
        { file },
      );
    };
    const head = el("div", "flex items-center justify-between gap-2 text-muted text-xs [&>span]:flex-1");
    head.append(
      el("span", "", tasks.length === 1 ? m.agent_task_count_one() : m.agent_task_count({ count: tasks.length })),
      glyphButton("btn btn-link btn-xs", "copy", m.copy(), m.copy(), () => host.copy(describe(), what)),
    );
    if (host.canSend()) {
      const send = glyphButton("btn btn-link btn-xs", "send", m.agent_task_send(), m.agent_task_send(), () => {
        send.disabled = true;
        void host.send(`Do ${tasks.length === 1 ? "this task" : "these tasks"} of the design.\n\n${describe()}`, what).finally(() => (send.disabled = false));
      });
      head.append(send);
    }
    const rows = tasks.map((task) => {
      const row = el(
        "div",
        "flex items-center justify-between gap-2 [&_small]:overflow-hidden [&_small]:text-muted [&_small]:text-ellipsis [&_small]:whitespace-nowrap",
      );
      const go = button("grid flex-1 min-w-0 py-1 px-0 bg-transparent text-left text-base", "", () => host.jump(task.node.id));
      go.append(el("span", "whitespace-pre-line", task.text), el("small", "", task.path));
      row.append(
        go,
        glyphButton("btn btn-link btn-xs", "check", m.agent_task_done(), m.agent_task_done(), () => finishTask(task.node.id)),
      );
      return row;
    });
    container.replaceChildren(head, ...rows);
  };

  return render;
}
