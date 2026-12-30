// Describes designs and open tasks as text.

import { describeLayers, tasksOf } from "../src/core/flow/agent-tags.ts";
import { serializeDesign } from "../src/core/format/serialize.ts";
import { iconLabel } from "../src/core/icons/icons.ts";
import { boundsOf, computeLayout, type LayoutEntry } from "../src/core/geometry/layout.ts";
import { type DesignDoc, type DesignNode, findNode } from "../src/core/design/model.ts";

export const round = (value: number): number => Math.round(value * 10) / 10;

export function rectText(entry: LayoutEntry): string {
  return `${round(entry.w)}×${round(entry.h)} @ (${round(entry.x)}, ${round(entry.y)})`;
}

function nodeLine(entry: LayoutEntry, indent: number): string {
  const { node } = entry;
  const bits = [`${"  ".repeat(indent)}${node.name} [${node.type}] #${node.id} ${rectText(entry)}`];
  if (node.stack) bits.push(`stack ${node.stack.dir} gap=${node.stack.gap} pad=${node.stack.pad}`);
  if (!node.visible) bits.push("hidden");
  if (node.jsonforms) {
    const scope = typeof node.jsonforms.scope === "string" ? ` ${node.jsonforms.scope}` : "";
    bits.push(`jf ${node.jsonforms.type}${scope}`);
  }
  if (node.type === "text") bits.push(`"${node.text.split("\n")[0].slice(0, 40)}"`);
  if (node.icon) bits.push(`icon ${iconLabel(node.icon)}`);
  return bits.join("  ");
}

export function formatTree(doc: DesignDoc, only?: string): string {
  const layout = computeLayout(doc);
  const lines: string[] = [];
  const visit = (nodes: DesignNode[], depth: number): void => {
    for (const node of nodes) {
      const entry = layout.get(node.id);
      if (entry) lines.push(nodeLine(entry, depth));
      visit(node.children, depth + 1);
    }
  };
  if (only) {
    const node = findNode(doc.root, only);
    if (!node) throw new Error(`no node with id ${only}`);
    visit([node], 0);
  } else {
    visit(doc.root, 0);
  }
  const box = boundsOf([...layout.values()]);
  if (box) lines.push("", `Design "${doc.name}": ${layout.size} nodes, bounds ${round(box.w)}×${round(box.h)} at (${round(box.x)}, ${round(box.y)})`);
  return lines.join("\n");
}

export function describeNode(doc: DesignDoc, id: string): string {
  const node = findNode(doc.root, id);
  if (!node) throw new Error(`no node with id ${id}`);
  const layout = computeLayout(doc);
  const entry = layout.get(id)!;
  const lines = [
    `${node.name} [${node.type}] #${node.id}`,
    `local   ${round(node.x)}, ${round(node.y)}  ${round(node.w)}×${round(node.h)}`,
    `world   ${rectText(entry)}  (depth ${entry.depth})`,
    `style   fill=${node.fill} radius=${node.radius} opacity=${node.opacity}${node.border ? ` border=${node.border.width}px ${node.border.color}` : ""}`,
    `state   ${node.visible ? "visible" : "hidden"}${node.stack ? `  stack ${node.stack.dir} gap=${node.stack.gap} pad=${node.stack.pad}` : ""}`,
  ];
  if (node.type === "text") {
    lines.push(`text    "${node.text}"  ${node.fontSize}px / ${node.fontWeight}  ${node.textColor}  ${node.align}`);
  }
  if (node.icon) lines.push(`icon    ${iconLabel(node.icon)}  ${node.textColor}`);
  if (node.jsonforms) lines.push(`jf      ${JSON.stringify(node.jsonforms)}`);
  if (node.children.length > 0) {
    lines.push(`children (${node.children.length}):`);
    for (const child of node.children) {
      const childEntry = layout.get(child.id);
      if (childEntry) lines.push(`  ${nodeLine(childEntry, 1)}`);
    }
  }
  return lines.join("\n");
}

export function pathOf(doc: DesignDoc, id: string): string {
  const parts: string[] = [];
  const visit = (nodes: DesignNode[], trail: string[]): boolean => {
    for (const node of nodes) {
      const next = [...trail, node.name];
      if (node.id === id) {
        parts.push(...next);
        return true;
      }
      if (visit(node.children, next)) return true;
    }
    return false;
  };
  visit(doc.root, []);
  return parts.join(" / ");
}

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
  const node = findNode(doc.root, id);
  if (!node) throw new Error(`no node with id ${id}`);
  if (!node.task) throw new Error(`"${node.name}" (#${id}) has no task`);
  delete node.task;
  return serializeDesign(doc);
}
