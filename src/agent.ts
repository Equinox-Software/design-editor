// Deterministic local stand-in for the design agent: a small command
// interpreter over the design document. No LLM and no network.

import type { DesignDoc, DesignNode } from "./model.ts";
import { cloneNode, createNode, findNode, findParent, insertNode, removeNode } from "./model.ts";

export interface AgentResult {
  reply: string;
  doc: DesignDoc;
  changedIds: string[];
}

const HELP =
  'I can add layers, delete, duplicate, make variants, style, stack, align and resize - try "add a button" or "stack selection column gap 12".';
const NEED_SELECTION = "Select something first.";

function unchanged(doc: DesignDoc, reply: string): AgentResult {
  return { reply, doc, changedIds: [] };
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

/** Existing nodes for the given selection ids, in selection order. */
function selectedNodes(doc: DesignDoc, selection: string[]): DesignNode[] {
  const nodes: DesignNode[] = [];
  for (const id of selection) {
    const node = findNode(doc.root, id);
    if (node) nodes.push(node);
  }
  return nodes;
}

/** Places a new root node near the existing content (or at 80,80 when empty). */
function placeRoot(doc: DesignDoc, node: DesignNode): void {
  const last = doc.root[doc.root.length - 1];
  if (last) {
    node.x = last.x + 40;
    node.y = last.y + 40;
  } else {
    node.x = 80;
    node.y = 80;
  }
  doc.root.push(node);
}

function makeButton(): DesignNode {
  const label = createNode("text", {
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
  });
  return createNode("rect", {
    name: "Button",
    w: 160,
    h: 48,
    radius: 10,
    fill: "#4F6BFF",
    children: [label],
  });
}

function makeCard(): DesignNode {
  const title = createNode("text", {
    name: "Card title",
    x: 20,
    y: 20,
    w: 280,
    h: 28,
    text: "Card title",
    fontSize: 20,
    fontWeight: 600,
  });
  const body = createNode("text", {
    name: "Card body",
    x: 20,
    y: 56,
    w: 280,
    h: 48,
    text: "Supporting copy for the card.",
    fontSize: 14,
    textColor: "#5B6170",
  });
  return createNode("frame", {
    name: "Card",
    w: 320,
    h: 200,
    radius: 16,
    fill: "#FFFFFF",
    children: [title, body],
  });
}

function makeTitle(): DesignNode {
  return createNode("text", {
    name: "Title",
    w: 240,
    h: 40,
    text: "Title",
    fontSize: 28,
    fontWeight: 700,
  });
}

function makeText(phrase: string): DesignNode {
  return createNode("text", {
    name: "Text",
    w: 200,
    h: 32,
    text: phrase || "Text",
  });
}

/** Text after "add text", minus filler words like "layer" or "saying". */
function cleanPhrase(rest: string): string {
  let phrase = rest.trim();
  phrase = phrase.replace(/^(?:layer|node)\b/i, "").trim();
  phrase = phrase.replace(/^(?:saying|that says|with|reading|:)\s*/i, "").trim();
  phrase = phrase.replace(/^["']|["']$/g, "").trim();
  return phrase;
}

export function runAgent(prompt: string, doc: DesignDoc, selection: string[]): AgentResult {
  const input = prompt.trim();
  const text = input.toLowerCase();
  if (!text) return unchanged(doc, HELP);

  // Create: "add a button", "add a card", "add text <phrase>", "add a title".
  if (/\b(?:add|create|insert)\b/.test(text)) {
    if (/\bbutton\b/.test(text)) {
      const work = structuredClone(doc);
      const node = makeButton();
      placeRoot(work, node);
      return { reply: "Added a button to the canvas.", doc: work, changedIds: [node.id] };
    }
    if (/\bcard\b/.test(text)) {
      const work = structuredClone(doc);
      const node = makeCard();
      placeRoot(work, node);
      return { reply: "Added a card to the canvas.", doc: work, changedIds: [node.id] };
    }
    const textMatch = /\b(?:add|create|insert)\s+(?:a\s+)?text\b([\s\S]*)$/i.exec(input);
    if (textMatch) {
      const phrase = cleanPhrase(textMatch[1]);
      const work = structuredClone(doc);
      const node = makeText(phrase);
      placeRoot(work, node);
      return {
        reply: phrase ? `Added text "${phrase}".` : "Added a text layer.",
        doc: work,
        changedIds: [node.id],
      };
    }
    if (/\b(?:title|heading)\b/.test(text)) {
      const work = structuredClone(doc);
      const node = makeTitle();
      placeRoot(work, node);
      return { reply: "Added a title.", doc: work, changedIds: [node.id] };
    }
  }

  // Rename captures arbitrary words, so it runs before the verb commands.
  const renameMatch = /\brename\b\s*(?:to\s+|it\s+)?(.+)$/i.exec(input);
  if (renameMatch) {
    if (selectedNodes(doc, selection).length === 0) return unchanged(doc, NEED_SELECTION);
    const name = renameMatch[1].trim().replace(/^["']|["']$/g, "");
    if (!name) return unchanged(doc, HELP);
    const work = structuredClone(doc);
    const targets = selectedNodes(work, selection);
    for (const node of targets) node.name = name;
    return {
      reply:
        targets.length === 1
          ? `Renamed the layer to "${name}".`
          : `Renamed ${plural(targets.length, "layer")} to "${name}".`,
      doc: work,
      changedIds: targets.map((node) => node.id),
    };
  }

  // Delete: "delete" / "remove" the selection, including subtrees.
  if (/\b(?:delete|remove)\b/.test(text)) {
    if (selectedNodes(doc, selection).length === 0) return unchanged(doc, NEED_SELECTION);
    const work = structuredClone(doc);
    let removed = 0;
    for (const id of selection) {
      if (removeNode(work, id)) removed += 1;
    }
    return { reply: `Deleted ${plural(removed, "layer")}.`, doc: work, changedIds: [] };
  }

  // Stack: wrap selected root-level nodes in a layout frame.
  if (/\bstack\b/.test(text)) {
    if (selection.length === 0) return unchanged(doc, NEED_SELECTION);
    const dir: "row" | "column" = /\brow\b|\bhorizontal\b/.test(text) ? "row" : "column";
    const gapMatch = /\bgap\s+(\d+)/.exec(text);
    const padMatch = /\b(?:pad|padding)\s+(\d+)/.exec(text);
    const gap = gapMatch ? Number(gapMatch[1]) : 8;
    const pad = padMatch ? Number(padMatch[1]) : 16;
    const work = structuredClone(doc);
    const ids = new Set(selection);
    const picked = work.root.filter((node) => ids.has(node.id));
    if (picked.length === 0) return unchanged(doc, "Select top-level layers to stack.");
    const index = work.root.findIndex((node) => ids.has(node.id));
    const minX = Math.min(...picked.map((node) => node.x));
    const minY = Math.min(...picked.map((node) => node.y));
    for (const node of picked) removeNode(work, node.id);
    let cursor = pad;
    for (const node of picked) {
      if (dir === "column") {
        node.x = pad;
        node.y = cursor;
        cursor += node.h + gap;
      } else {
        node.x = cursor;
        node.y = pad;
        cursor += node.w + gap;
      }
    }
    const contentW =
      dir === "column"
        ? Math.max(...picked.map((node) => node.w))
        : picked.reduce((sum, node) => sum + node.w, 0) + gap * (picked.length - 1);
    const contentH =
      dir === "column"
        ? picked.reduce((sum, node) => sum + node.h, 0) + gap * (picked.length - 1)
        : Math.max(...picked.map((node) => node.h));
    const frame = createNode("frame", {
      name: "Stack",
      x: minX - pad,
      y: minY - pad,
      w: contentW + pad * 2,
      h: contentH + pad * 2,
      fill: "none",
      stack: { dir, gap, pad },
      children: picked,
    });
    work.root.splice(Math.min(index, work.root.length), 0, frame);
    return {
      reply: `Stacked ${plural(picked.length, "layer")} in a ${dir}.`,
      doc: work,
      changedIds: [frame.id],
    };
  }

  // Align: move the bounding boxes of a multi-selection.
  const alignMatch = /\balign\s+(left|center|right|top|middle|bottom)\b/i.exec(text);
  if (alignMatch) {
    const nodes = selectedNodes(doc, selection);
    if (nodes.length === 0) return unchanged(doc, NEED_SELECTION);
    if (nodes.length < 2) return unchanged(doc, "Select at least two layers to align.");
    const mode = alignMatch[1].toLowerCase();
    const work = structuredClone(doc);
    const targets = selectedNodes(work, selection);
    const minX = Math.min(...targets.map((node) => node.x));
    const maxX = Math.max(...targets.map((node) => node.x + node.w));
    const minY = Math.min(...targets.map((node) => node.y));
    const maxY = Math.max(...targets.map((node) => node.y + node.h));
    for (const node of targets) {
      if (mode === "left") node.x = Math.round(minX);
      else if (mode === "right") node.x = Math.round(maxX - node.w);
      else if (mode === "center") node.x = Math.round((minX + maxX) / 2 - node.w / 2);
      else if (mode === "top") node.y = Math.round(minY);
      else if (mode === "bottom") node.y = Math.round(maxY - node.h);
      else node.y = Math.round((minY + maxY) / 2 - node.h / 2);
    }
    return {
      reply: `Aligned ${plural(targets.length, "layer")} ${mode}.`,
      doc: work,
      changedIds: targets.map((node) => node.id),
    };
  }

  // Resize: "make wider by 40" / "make taller by 40".
  const resizeMatch = /\b(?:make\s+)?(wider|taller)\b(?:\s+by)?\s+(\d+)/i.exec(input);
  if (resizeMatch) {
    if (selectedNodes(doc, selection).length === 0) return unchanged(doc, NEED_SELECTION);
    const amount = Number(resizeMatch[2]);
    const dimension = resizeMatch[1].toLowerCase();
    const work = structuredClone(doc);
    const targets = selectedNodes(work, selection);
    for (const node of targets) {
      if (dimension === "wider") node.w += amount;
      else node.h += amount;
    }
    return {
      reply: `Made ${plural(targets.length, "layer")} ${amount}px ${dimension}.`,
      doc: work,
      changedIds: targets.map((node) => node.id),
    };
  }

  // Radius: "radius to 12" / "round 12".
  const radiusMatch = /\b(?:radius|corner|round(?:ed)?)\b\s*(?:to\s+)?(\d+(?:\.\d+)?)/i.exec(input);
  if (radiusMatch) {
    if (selectedNodes(doc, selection).length === 0) return unchanged(doc, NEED_SELECTION);
    const radius = Number(radiusMatch[1]);
    const work = structuredClone(doc);
    const targets = selectedNodes(work, selection);
    for (const node of targets) node.radius = radius;
    return {
      reply: `Rounded ${plural(targets.length, "layer")} to ${radius}.`,
      doc: work,
      changedIds: targets.map((node) => node.id),
    };
  }

  // Fill: "fill to #RRGGBB", "fill @token", "background #...".
  const fillMatch = /\b(?:fill|background|bg)\b\s*(?:to|:|=)?\s*(#[0-9a-f]{3,8}|@[\w.-]+|none)\b/i.exec(input);
  if (fillMatch) {
    if (selectedNodes(doc, selection).length === 0) return unchanged(doc, NEED_SELECTION);
    const value = fillMatch[1];
    const work = structuredClone(doc);
    const targets = selectedNodes(work, selection);
    for (const node of targets) node.fill = value;
    return {
      reply:
        targets.length === 1
          ? `Set fill to ${value}.`
          : `Set fill to ${value} on ${plural(targets.length, "layer")}.`,
      doc: work,
      changedIds: targets.map((node) => node.id),
    };
  }

  // Opacity: "opacity 0.5" (a bare number above 1 is read as a percentage).
  const opacityMatch = /\bopacity\b\s*(?:to|:|=)?\s*(\d*\.?\d+)\s*(%?)/i.exec(input);
  if (opacityMatch) {
    if (selectedNodes(doc, selection).length === 0) return unchanged(doc, NEED_SELECTION);
    let value = Number(opacityMatch[1]);
    if (opacityMatch[2] === "%" || value > 1) value /= 100;
    value = Math.min(1, Math.max(0, value));
    const work = structuredClone(doc);
    const targets = selectedNodes(work, selection);
    for (const node of targets) node.opacity = value;
    return {
      reply: `Set opacity to ${value}.`,
      doc: work,
      changedIds: targets.map((node) => node.id),
    };
  }

  // Variants: "<n> variants" (default 3) laid out in a row with a 24px gap.
  const variantMatch = /\b(?:(\d+)\s+)?variants?\b/i.exec(input);
  if (variantMatch) {
    if (selectedNodes(doc, selection).length === 0) return unchanged(doc, NEED_SELECTION);
    const count = Math.min(10, Math.max(1, variantMatch[1] ? Number(variantMatch[1]) : 3));
    const work = structuredClone(doc);
    const targets = selectedNodes(work, selection);
    const created: string[] = [];
    for (const node of targets) {
      const parent = findParent(work.root, node.id);
      const siblings = parent ? parent.children : work.root;
      const index = siblings.findIndex((item) => item.id === node.id);
      let x = node.x + node.w + 24;
      for (let i = 0; i < count; i += 1) {
        const copy = cloneNode(node);
        copy.x = x;
        copy.y = node.y;
        x += copy.w + 24;
        insertNode(work, copy, parent ? parent.id : null, index + 1 + i);
        created.push(copy.id);
      }
    }
    return { reply: `Created ${plural(created.length, "variant")}.`, doc: work, changedIds: created };
  }

  // Duplicate: clone each selected node, offset by 16,16, right after the original.
  if (/\b(?:duplicate|copy)\b/.test(text)) {
    if (selectedNodes(doc, selection).length === 0) return unchanged(doc, NEED_SELECTION);
    const work = structuredClone(doc);
    const created: string[] = [];
    for (const id of selection) {
      const node = findNode(work.root, id);
      if (!node) continue;
      const parent = findParent(work.root, id);
      const siblings = parent ? parent.children : work.root;
      const index = siblings.findIndex((item) => item.id === id);
      const copy = cloneNode(node);
      copy.x += 16;
      copy.y += 16;
      insertNode(work, copy, parent ? parent.id : null, index + 1);
      created.push(copy.id);
    }
    return { reply: `Duplicated ${plural(created.length, "layer")}.`, doc: work, changedIds: created };
  }

  return unchanged(doc, HELP);
}
