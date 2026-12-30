// Tools for the tasks a person left on layers.

import type { DesignDoc } from "../src/core/design/model.ts";
import { describeLayers, tasksOf } from "../src/core/flow/agent-tags.ts";
import { serializeDesign } from "../src/core/format/serialize.ts";
import { computeLayout } from "../src/core/geometry/layout.ts";
import { optionalText, requiredText } from "./args.ts";
import { change, loadDesign, nodeAt } from "./design-source.ts";
import { DESIGN_INPUT, EDIT_INPUT, type Tool } from "./tool.ts";

export function listTasks(doc: DesignDoc, file?: string): string {
  const tasks = tasksOf(doc);
  if (tasks.length === 0) return `No tasks in "${doc.name}".`;
  const ids = tasks.map(({ node }, index) => `@${index + 1} is #${node.id}`).join(", ");
  return describeLayers(
    doc,
    computeLayout(doc),
    tasks.map(({ node, text }) => ({ id: node.id, task: text })),
    { file, prompt: `${tasks.length} open: ${ids}` },
  );
}

export function finishTask(doc: DesignDoc, id: string): string {
  const node = nodeAt(doc, id);
  if (!node.task) throw new Error(`"${node.name}" (#${id}) has no task`);
  delete node.task;
  return serializeDesign(doc);
}

export const taskTools: Tool[] = [
  {
    name: "agent_tasks",
    description:
      "List the tasks a person left on layers in the design editor: what to do, and for each layer its node id, path, screen, size, the code it was drawn from and its .slate source. Start here when asked to work on the tasks of a design.",
    inputSchema: { type: "object", properties: { ...DESIGN_INPUT } },
    run: async (args) => listTasks(await loadDesign(args), optionalText(args.path)),
  },
  {
    name: "agent_task_done",
    description: "Remove the task from a layer once it is done and get the updated design back.",
    inputSchema: {
      type: "object",
      properties: { ...EDIT_INPUT, id: { type: "string", description: "Node id from agent_tasks." } },
      required: ["id"],
    },
    run: (args) => change(args, (doc) => finishTask(doc, requiredText(args.id))),
  },
];
