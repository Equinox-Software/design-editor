// Instructions that change the selected layers: their icon, name, size and look, or how many there are.

import { cloneNode, findParent, insertNode, removeNode } from "../../../core/design/tree.ts";
import type { DesignDoc, DesignNode } from "../../../core/design/model.ts";
import { iconLabel, iconName, parseIconRef } from "../../../core/icons/icon-ref.ts";
import { m } from "../../../paraglide/messages.js";
import { changeSelected, idsOf, type Instruction, layerCount, onLayers, selectedNodes, unchanged, unquoted } from "./instruction.ts";

const VARIANT_GAP = 24;
const COPY_OFFSET = 16;

const setIcon: Instruction = {
  pattern: /^icon\s+(.+)$/i,
  run(request, [, name]) {
    if (request.selection.length === 0) return unchanged(request, m.agent_need_selection());
    const icon = parseIconRef(name);
    if (!icon) return unchanged(request, m.agent_icon_which());
    return changeSelected(request, (targets) => {
      for (const node of targets) Object.assign(node, { icon, name: iconName(icon) });
      return m.agent_icon_set({ layers: layerCount(targets), icon: iconLabel(icon) });
    });
  },
};

const rename: Instruction = {
  pattern: /\brename\b\s*(?:to\s+|it\s+)?(.+)$/i,
  run: onLayers((request, [, words]) => {
    const name = unquoted(words);
    if (!name) return unchanged(request, m.agent_help());
    return changeSelected(request, (targets) => {
      for (const node of targets) node.name = name;
      return targets.length === 1 ? m.agent_renamed_one({ name }) : m.agent_renamed({ layers: layerCount(targets), name });
    });
  }),
};

const remove: Instruction = {
  pattern: /\b(?:delete|remove)\b/i,
  run: onLayers(({ doc, selection }) => {
    const work = structuredClone(doc);
    const removed = selection.filter((id) => removeNode(work, id));
    return { reply: m.agent_deleted({ layers: layerCount(removed) }), doc: work, changedIds: [] };
  }),
};

const resize: Instruction = {
  pattern: /\b(?:make\s+)?(wider|taller)\b(?:\s+by)?\s+(\d+)/i,
  run: onLayers((request, [, direction, by]) => {
    const amount = Number(by);
    const [side, reply] = direction.toLowerCase() === "wider" ? (["w", m.agent_wider] as const) : (["h", m.agent_taller] as const);
    return changeSelected(request, (targets) => {
      for (const node of targets) node[side] += amount;
      return reply({ layers: layerCount(targets), amount });
    });
  }),
};

const round: Instruction = {
  pattern: /\b(?:radius|corner|round(?:ed)?)\b\s*(?:to\s+)?(\d+(?:\.\d+)?)/i,
  run: onLayers((request, [, value]) => {
    const radius = Number(value);
    return changeSelected(request, (targets) => {
      for (const node of targets) node.radius = radius;
      return m.agent_rounded({ layers: layerCount(targets), radius });
    });
  }),
};

const fill: Instruction = {
  pattern: /\b(?:fill|background|bg)\b\s*(?:to|:|=)?\s*(#[0-9a-f]{3,8}|@[\w.-]+|none)\b/i,
  run: onLayers((request, [, color]) =>
    changeSelected(request, (targets) => {
      for (const node of targets) node.fill = color;
      return targets.length === 1 ? m.agent_filled_one({ color }) : m.agent_filled({ color, layers: layerCount(targets) });
    }),
  ),
};

/** A number above 1 is a percentage, with or without its sign. */
function readOpacity(digits: string, percent: string): number {
  const value = Number(digits);
  return Math.min(1, Math.max(0, percent === "%" || value > 1 ? value / 100 : value));
}

const fade: Instruction = {
  pattern: /\bopacity\b\s*(?:to|:|=)?\s*(\d*\.?\d+)\s*(%?)/i,
  run: onLayers((request, [, digits, percent]) => {
    const value = readOpacity(digits, percent);
    return changeSelected(request, (targets) => {
      for (const node of targets) node.opacity = value;
      return m.agent_opacity({ value });
    });
  }),
};

/** Puts copies right after a layer, in the order given. */
function insertAfter(work: DesignDoc, node: DesignNode, copies: DesignNode[]): void {
  const parent = findParent(work.root, node.id);
  const index = (parent ? parent.children : work.root).findIndex((item) => item.id === node.id);
  copies.forEach((copy, offset) => insertNode(work, copy, parent ? parent.id : null, index + 1 + offset));
}

const makeVariants: Instruction = {
  pattern: /\b(?:(\d+)\s+)?variants?\b/i,
  run: onLayers(({ doc, selection }, [, wanted]) => {
    const count = Math.min(10, Math.max(1, Number(wanted ?? 3)));
    const work = structuredClone(doc);
    const created = selectedNodes(work, selection).flatMap((node) => {
      const copies = Array.from({ length: count }, () => cloneNode(node));
      let x = node.x + node.w + VARIANT_GAP;
      for (const copy of copies) {
        copy.x = x;
        x += copy.w + VARIANT_GAP;
      }
      insertAfter(work, node, copies);
      return copies;
    });
    return { reply: m.agent_variants({ count: created.length }), doc: work, changedIds: idsOf(created) };
  }),
};

const duplicate: Instruction = {
  pattern: /\b(?:duplicate|copy)\b/i,
  run: onLayers(({ doc, selection }) => {
    const work = structuredClone(doc);
    const created = selectedNodes(work, selection).map((node) => {
      const copy = cloneNode(node);
      copy.x += COPY_OFFSET;
      copy.y += COPY_OFFSET;
      insertAfter(work, node, [copy]);
      return copy;
    });
    return { reply: m.agent_duplicated({ layers: layerCount(created) }), doc: work, changedIds: idsOf(created) };
  }),
};

/** Goes before the instructions about screens. */
export const ICON_CHANGES: readonly Instruction[] = [setIcon];
/** Renaming takes any words, so it goes before the instructions that could be among them. */
export const EDITS: readonly Instruction[] = [rename, remove];
export const LOOK_CHANGES: readonly Instruction[] = [resize, round, fill, fade, makeVariants, duplicate];
