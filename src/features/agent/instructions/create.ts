// Instructions that add something new, such as "add a button" or "add text Hello".

import { createNode, type DesignDoc, type DesignNode } from "../../../core/design/model.ts";
import { iconLabel, iconName, parseIconRef } from "../../../core/icons/icon-ref.ts";
import { muiIcon } from "../../../core/icons/mui-icons.ts";
import { m } from "../../../paraglide/messages.js";
import { cleanPhrase, type Instruction, runFirst } from "./instruction.ts";

/** Places a new root node near the last one. */
function placeRoot(doc: DesignDoc, node: DesignNode): void {
  const last = doc.root.at(-1);
  node.x = last ? last.x + 40 : 80;
  node.y = last ? last.y + 40 : 80;
  doc.root.push(node);
}

/** Adds what `make` returns, with the rest of the instruction as its text. */
const adds = (pattern: RegExp, make: (rest: string) => { node: DesignNode; reply: string }): Instruction => ({
  pattern,
  run({ doc }, match) {
    const work = structuredClone(doc);
    const { node, reply } = make(match[1] ?? "");
    placeRoot(work, node);
    return { reply, doc: work, changedIds: [node.id] };
  },
});

const makeButton = (): DesignNode =>
  createNode("rect", {
    name: "Button",
    w: 160,
    h: 48,
    radius: 10,
    fill: "#4F6BFF",
    children: [
      createNode("text", {
        name: "Button label",
        x: 0,
        y: 12,
        w: 160,
        h: 24,
        text: "Button",
        fontSize: 15,
        fontWeight: 600,
        textColor: "#FFFFFF",
        align: "center",
      }),
    ],
  });

const makeCard = (): DesignNode =>
  createNode("frame", {
    name: "Card",
    w: 320,
    h: 200,
    radius: 16,
    fill: "#FFFFFF",
    children: [
      createNode("text", { name: "Card title", x: 20, y: 20, w: 280, h: 28, text: "Card title", fontSize: 20, fontWeight: 600 }),
      createNode("text", {
        name: "Card body",
        x: 20,
        y: 56,
        w: 280,
        h: 48,
        text: "Supporting copy for the card.",
        fontSize: 14,
        textColor: "#5B6170",
      }),
    ],
  });

const makeTitle = (): DesignNode => createNode("text", { name: "Title", w: 240, h: 40, text: "Title", fontSize: 28, fontWeight: 700 });

const KINDS: readonly Instruction[] = [
  adds(/\bbutton\b/i, () => ({ node: makeButton(), reply: m.agent_added_button() })),
  adds(/\bcard\b/i, () => ({ node: makeCard(), reply: m.agent_added_card() })),
  adds(/\b(?:add|create|insert)\s+(?:an?\s+)?icon\b\s*(.*)$/i, (name) => {
    const icon = parseIconRef(name) ?? muiIcon("Star");
    return { node: createNode("icon", { name: iconName(icon), icon }), reply: m.agent_added_icon({ icon: iconLabel(icon) }) };
  }),
  adds(/\b(?:add|create|insert)\s+(?:a\s+)?text\b([\s\S]*)$/i, (rest) => {
    const text = cleanPhrase(rest);
    return {
      node: createNode("text", { name: "Text", w: 200, h: 32, text: text || "Text" }),
      reply: text ? m.agent_added_text({ text }) : m.agent_added_text_layer(),
    };
  }),
  adds(/\b(?:title|heading)\b/i, () => ({ node: makeTitle(), reply: m.agent_added_title() })),
];

export const CREATIONS: readonly Instruction[] = [{ pattern: /\b(?:add|create|insert)\b/i, run: (request) => runFirst(KINDS, request) }];
