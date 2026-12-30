// Deterministic local stand-in for the design agent: a small command
// interpreter over the design document. No LLM and no network.

import { designChecks } from "../../core/checks/checks.ts";
import { m } from "../../paraglide/messages.js";
import type { DesignDoc, DesignNode } from "../../core/design/model.ts";
import { createNode, textOfNode } from "../../core/design/model.ts";
import { muiIcon } from "../../core/icons/mui-icons.ts";
import { cloneNode, findNode, findParent, insertNode, removeNode, walkNodes } from "../../core/design/tree.ts";
import { horizontalRule, verticalRule } from "../../core/geometry/resize-rules.ts";
import { iconLabel, iconName, parseIconRef } from "../../core/icons/icon-ref.ts";
import { addScreen, addScreenState, rootFrameOf, screenIdOf } from "../../core/flow/screens.ts";
import { applyCheckFix } from "../../core/checks/check-fix.ts";

export interface AgentResult {
  reply: string;
  doc: DesignDoc;
  changedIds: string[];
  /** The instruction is none this agent knows. */
  isUnknown?: boolean;
}

const ALIGNED: Record<string, (inputs: { layers: string }) => string> = {
  left: m.agent_aligned_left,
  center: m.agent_aligned_center,
  right: m.agent_aligned_right,
  top: m.agent_aligned_top,
  middle: m.agent_aligned_middle,
  bottom: m.agent_aligned_bottom,
};

export interface StarterPrompt {
  id: string;
  label: string;
  prompt: string;
  title: string;
}

/** One-click requests offered above the agent input. */
export const STARTER_PROMPTS: readonly StarterPrompt[] = [
  {
    id: "responsive",
    get label() {
      return m.agent_starter_responsive();
    },
    prompt: "make this screen responsive",
    get title() {
      return m.agent_starter_responsive_title();
    },
  },
  {
    id: "contrast",
    get label() {
      return m.agent_starter_contrast();
    },
    prompt: "fix contrast issues",
    get title() {
      return m.agent_starter_contrast_title();
    },
  },
  {
    id: "rename",
    get label() {
      return m.agent_starter_rename();
    },
    prompt: "rename layers meaningfully",
    get title() {
      return m.agent_starter_rename_title();
    },
  },
  {
    id: "empty",
    get label() {
      return m.agent_starter_empty();
    },
    prompt: "create a matching empty state",
    get title() {
      return m.agent_starter_empty_title();
    },
  },
];

const GENERIC_LAYER_NAME = /^(?:rect(?:angle)?|ellipse|circle|frame|button|text|input|field|icon|image|img|group|layer|screen)?[\s_#-]*\d*( copy)?$/i;

function meaningfulName(node: DesignNode): string {
  if (node.type === "frame" && node.screen) return screenIdOf(node);
  const words = (node.type === "text" ? textOfNode(node) : visibleText(node)).trim().split("\n")[0].replace(/\s+/g, " ").trim();
  if (words) return words.slice(0, 40);
  if (node.type === "icon" && node.icon) return iconName(node.icon);
  if (node.type === "frame") return "Section";
  if (node.type === "rect") return "Box";
  if (node.type === "ellipse") return "Circle";
  if (node.type === "image") return "Picture";
  return "Element";
}

function visibleText(node: DesignNode): string {
  if (!node.visible) return "";
  return [node.type === "text" ? textOfNode(node) : "", ...node.children.map(visibleText)].join(" ").replace(/\s+/g, " ").trim();
}

function responsiveTarget(work: DesignDoc, selection: string[]): DesignNode | null {
  if (selection.length > 0) {
    const selected = selectedNodes(work, selection);
    const root = selected.find((node) => work.root.includes(node));
    if (root) return root;
    if (selected[0]) {
      const frame = rootFrameOf(work, selected[0].id);
      if (frame) return frame;
    }
  }
  return work.root.find((node) => node.type === "frame" && node.screen?.start) ?? work.root.find((node) => node.type === "frame") ?? null;
}

function emptyStateInto(work: DesignDoc, frame: DesignNode): DesignNode {
  const accent = work.tokens.accent ? "@accent" : work.tokens.primary ? "@primary" : "#4F6BF0";
  const ink = work.tokens.ink ? "@ink" : work.tokens.text ? "@text" : "#1B1B1A";
  const muted = work.tokens.muted ? "@muted" : "#67645E";
  const width = Math.min(300, Math.max(200, frame.w - 48));
  const height = 240;
  const bottom = frame.children.filter((child) => child.visible).reduce((max, child) => Math.max(max, child.y + child.h), 0);
  const y = frame.children.length > 0 ? Math.round(bottom + 24) : Math.round(Math.max(24, (frame.h - height) / 2));
  const x = Math.round((frame.w - width) / 2);
  const empty = createNode("frame", {
    name: "Empty state",
    x,
    y,
    w: width,
    h: height,
    fill: "none",
    radius: 0,
    children: [
      createNode("ellipse", { name: "Empty state icon background", x: (width - 56) / 2, y: 22, w: 56, h: 56, fill: accent, opacity: 0.16 }),
      createNode("text", {
        name: "Empty state symbol",
        x: (width - 56) / 2,
        y: 36,
        w: 56,
        h: 28,
        text: "◇",
        fontSize: 24,
        textColor: accent,
        align: "center",
      }),
      createNode("text", {
        name: "Empty state title",
        x: 16,
        y: 98,
        w: width - 32,
        h: 26,
        text: "Nothing here yet",
        fontSize: 18,
        fontWeight: 600,
        textColor: ink,
        align: "center",
      }),
      createNode("text", {
        name: "Empty state message",
        x: 16,
        y: 130,
        w: width - 32,
        h: 42,
        text: "When you add items, they will show up here.",
        fontSize: 13,
        textColor: muted,
        align: "center",
      }),
      createNode("frame", {
        name: "Empty state action",
        x: (width - 140) / 2,
        y: 186,
        w: 140,
        h: 40,
        radius: 10,
        fill: accent,
        children: [
          createNode("text", {
            name: "Empty state action label",
            x: 0,
            y: 10,
            w: 140,
            h: 20,
            text: "Get started",
            fontSize: 14,
            fontWeight: 600,
            textColor: "#FFFFFF",
            align: "center",
          }),
        ],
      }),
    ],
  });
  frame.children.push(empty);
  return empty;
}

function unchanged(doc: DesignDoc, reply: string): AgentResult {
  return { reply, doc, changedIds: [] };
}

const layerCount = ({ length }: ArrayLike<unknown>): string => m.count_layers({ count: length });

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
  const last = doc.root.at(-1);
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
  if (!text) return unchanged(doc, m.agent_help());

  // Starter prompts: one-click requests for responsive layouts, contrast, names and empty states.
  if (/\bfix\b.*\bcontrast\b|\bcontrast\b.*\bfix\b/.test(text)) {
    const work = structuredClone(doc);
    const allowed = new Set(selection);
    const findings = designChecks(work).filter(
      (finding) => finding.kind === "Contrast" && finding.nodeId && finding.fix && (allowed.size === 0 || allowed.has(finding.nodeId)),
    );
    const changed = new Set<string>();
    for (const { nodeId, fix } of findings) if (applyCheckFix(work, nodeId!, fix!)) changed.add(fix!.kind === "backdrop-color" ? fix!.layerId : nodeId!);
    if (changed.size === 0) return unchanged(doc, allowed.size > 0 ? m.agent_contrast_fine_selection() : m.agent_contrast_fine());
    return { reply: m.agent_contrast_fixed({ layers: m.count_layers({ count: changed.size }) }), doc: work, changedIds: [...changed] };
  }
  if (/\brename\b.*\bmeaningfully\b/.test(text)) {
    const work = structuredClone(doc);
    const targets: DesignNode[] = [];
    if (selection.length > 0) {
      const seen = new Set<string>();
      const collect = (node: DesignNode): void => {
        if (seen.has(node.id)) return;
        seen.add(node.id);
        targets.push(node);
        node.children.forEach(collect);
      };
      selectedNodes(work, selection).forEach(collect);
    } else {
      walkNodes(work.root, (node) => targets.push(node));
    }
    const names = new Set<string>();
    walkNodes(work.root, (node) => {
      if (!targets.includes(node)) names.add(node.name);
    });
    const changed = new Set<string>();
    for (const node of targets) {
      if (!GENERIC_LAYER_NAME.test(node.name.trim())) continue;
      const base = meaningfulName(node);
      let candidate = base;
      let suffix = 2;
      while (names.has(candidate)) candidate = `${base} ${suffix++}`;
      names.add(candidate);
      node.name = candidate;
      changed.add(node.id);
    }
    if (changed.size === 0) return unchanged(doc, m.agent_names_fine());
    return { reply: m.agent_names_changed({ layers: m.count_layers({ count: changed.size }) }), doc: work, changedIds: [...changed] };
  }
  if (/\bresponsive\b/.test(text)) {
    const work = structuredClone(doc);
    const frame = responsiveTarget(work, selection);
    if (!frame) return unchanged(doc, m.agent_responsive_need());
    const changed: string[] = [];
    const visit = (parent: DesignNode): void => {
      for (const child of parent.children) {
        if (!child.visible) continue;
        if (!parent.stack && !child.resize) {
          child.resize = { x: horizontalRule(parent.w, child), y: verticalRule(parent.h, child) };
          changed.push(child.id);
        }
        visit(child);
      }
    };
    visit(frame);
    if (changed.length === 0) return unchanged(doc, m.agent_responsive_fine({ name: frame.name }));
    return {
      reply: m.agent_responsive_done({ name: frame.name, layers: layerCount(changed) }),
      doc: work,
      changedIds: [frame.id, ...changed],
    };
  }
  if (/\bempty\s*state\b/.test(text)) {
    const work = structuredClone(doc);
    let frame = responsiveTarget(work, selection);
    if (!frame) {
      frame = addScreen(work, "Empty");
      if (!frame) return unchanged(doc, m.agent_empty_failed());
    }
    const empty = emptyStateInto(work, frame);
    return { reply: m.agent_empty_done({ name: frame.name }), doc: work, changedIds: [empty.id, ...empty.children.map((child) => child.id)] };
  }

  // Create: "add a button", "add a card", "add text <phrase>", "add a title".
  if (/\b(?:add|create|insert)\b/.test(text)) {
    if (/\bbutton\b/.test(text)) {
      const work = structuredClone(doc);
      const node = makeButton();
      placeRoot(work, node);
      return { reply: m.agent_added_button(), doc: work, changedIds: [node.id] };
    }
    if (/\bcard\b/.test(text)) {
      const work = structuredClone(doc);
      const node = makeCard();
      placeRoot(work, node);
      return { reply: m.agent_added_card(), doc: work, changedIds: [node.id] };
    }
    const iconMatch = /\b(?:add|create|insert)\s+(?:an?\s+)?icon\b\s*(.*)$/i.exec(input);
    if (iconMatch) {
      const ref = parseIconRef(iconMatch[1]) ?? muiIcon("Star");
      const work = structuredClone(doc);
      const node = createNode("icon", { name: iconName(ref), icon: ref });
      placeRoot(work, node);
      return { reply: m.agent_added_icon({ icon: iconLabel(ref) }), doc: work, changedIds: [node.id] };
    }
    const textMatch = /\b(?:add|create|insert)\s+(?:a\s+)?text\b([\s\S]*)$/i.exec(input);
    if (textMatch) {
      const phrase = cleanPhrase(textMatch[1]);
      const work = structuredClone(doc);
      const node = makeText(phrase);
      placeRoot(work, node);
      return {
        reply: phrase ? m.agent_added_text({ text: phrase }) : m.agent_added_text_layer(),
        doc: work,
        changedIds: [node.id],
      };
    }
    if (/\b(?:title|heading)\b/.test(text)) {
      const work = structuredClone(doc);
      const node = makeTitle();
      placeRoot(work, node);
      return { reply: m.agent_added_title(), doc: work, changedIds: [node.id] };
    }
  }

  // Icon: "icon mui Home outlined" or "icon mdi:home" sets the selection.
  const iconSet = /^icon\s+(.+)$/i.exec(input);
  if (iconSet) {
    if (selection.length === 0) return unchanged(doc, m.agent_need_selection());
    const ref = parseIconRef(iconSet[1]);
    if (!ref) return unchanged(doc, m.agent_icon_which());
    const work = structuredClone(doc);
    const targets = selectedNodes(work, selection);
    for (const node of targets) {
      node.icon = ref;
      node.name = iconName(ref);
    }
    return { reply: m.agent_icon_set({ layers: layerCount(targets), icon: iconLabel(ref) }), doc: work, changedIds: targets.map((node) => node.id) };
  }

  // Screens: "new screen <name>" adds a root frame (screens are root frames).
  const newScreen = /\b(?:new|add|create)\s+screen\b\s*(.*)$/i.exec(input);
  if (newScreen) {
    const work = structuredClone(doc);
    const name = cleanPhrase(newScreen[1]);
    const frame = addScreen(work, name);
    if (!frame) return unchanged(doc, m.agent_screen_exists({ name }));
    return { reply: m.agent_screen_added({ name: frame.name }), doc: work, changedIds: [frame.id] };
  }

  // States: "add state <name>" duplicates the selected root frame as another
  // state of the same screen.
  const addState = /\b(?:add|new)\s+state\s+(.+)$/i.exec(input);
  if (addState) {
    if (selection.length === 0) return unchanged(doc, m.agent_need_selection());
    const state = cleanPhrase(addState[1]);
    const work = structuredClone(doc);
    const created: string[] = [];
    for (const source of selectedNodes(work, selection)) {
      const copy = addScreenState(work, source.id, state);
      if (copy) created.push(copy.id);
    }
    if (created.length === 0) return unchanged(doc, m.agent_state_exists({ state }));
    return { reply: m.agent_state_added({ count: created.length }), doc: work, changedIds: created };
  }

  // Link: "link to <screen> [state <name>]" points the selection at a screen.
  const linkMatch = /\blink\b(?:\s+(?:selection|it|them))?\s+to\s+(.+)$/i.exec(input);
  if (linkMatch) {
    if (selection.length === 0) return unchanged(doc, m.agent_need_selection());
    let target = cleanPhrase(linkMatch[1]);
    let state: string | undefined;
    const linkState = /\b(?:in\s+)?state\s+(.+)$/i.exec(target);
    if (linkState) {
      state = cleanPhrase(linkState[1]);
      target = target.slice(0, linkState.index).trim();
    }
    if (!target) return unchanged(doc, m.agent_link_where());
    const work = structuredClone(doc);
    const targets = selectedNodes(work, selection);
    for (const node of targets) node.link = state ? { screen: target, state } : { screen: target };
    return {
      reply: m.agent_link_done({ layers: layerCount(targets), target: `${target}${state ? ` · ${state}` : ""}` }),
      doc: work,
      changedIds: targets.map((node) => node.id),
    };
  }

  // Start: "start screen" marks the selected root frame as the entry point.
  if (/\b(?:start|mark)\b.*\bscreen\b/i.test(text) && !/\bstate\b/i.test(text)) {
    const roots = selectedNodes(doc, selection).filter((node) => doc.root.includes(node));
    if (roots.length === 0) return unchanged(doc, m.agent_start_need());
    const work = structuredClone(doc);
    for (const frame of work.root) if (frame.screen?.start) frame.screen.start = false;
    const target = findNode(work.root, roots[0].id)!;
    target.screen = { ...target.screen, start: true };
    return { reply: m.agent_start_done({ name: target.name }), doc: work, changedIds: [target.id] };
  }

  // State: "state loading" sets the state of the selected root frame.
  const stateMatch = /^(?:set\s+)?state\s+(.+)$/i.exec(input);
  if (stateMatch) {
    const roots = selectedNodes(doc, selection).filter((node) => doc.root.includes(node));
    if (roots.length === 0) return unchanged(doc, m.agent_state_need());
    const state = cleanPhrase(stateMatch[1]);
    const work = structuredClone(doc);
    const targets = roots.map((node) => findNode(work.root, node.id)!);
    for (const node of targets) {
      node.screen = { ...node.screen, state };
      if (node.screen.id === undefined) node.screen.id = screenIdOf(node);
    }
    return { reply: m.agent_state_set({ state, screens: m.count_screens({ count: targets.length }) }), doc: work, changedIds: targets.map((node) => node.id) };
  }

  // Rename captures arbitrary words, so it runs before the verb commands.
  const renameMatch = /\brename\b\s*(?:to\s+|it\s+)?(.+)$/i.exec(input);
  if (renameMatch) {
    if (selectedNodes(doc, selection).length === 0) return unchanged(doc, m.agent_need_selection());
    const name = renameMatch[1].trim().replace(/^["']|["']$/g, "");
    if (!name) return unchanged(doc, m.agent_help());
    const work = structuredClone(doc);
    const targets = selectedNodes(work, selection);
    for (const node of targets) node.name = name;
    return {
      reply: targets.length === 1 ? m.agent_renamed_one({ name }) : m.agent_renamed({ layers: layerCount(targets), name }),
      doc: work,
      changedIds: targets.map((node) => node.id),
    };
  }

  // Delete: "delete" / "remove" the selection, including subtrees.
  if (/\b(?:delete|remove)\b/.test(text)) {
    if (selectedNodes(doc, selection).length === 0) return unchanged(doc, m.agent_need_selection());
    const work = structuredClone(doc);
    let removed = 0;
    for (const id of selection) {
      if (removeNode(work, id)) removed += 1;
    }
    return { reply: m.agent_deleted({ layers: m.count_layers({ count: removed }) }), doc: work, changedIds: [] };
  }

  // Stack: wrap selected root-level nodes in a layout frame.
  if (/\bstack\b/.test(text)) {
    if (selection.length === 0) return unchanged(doc, m.agent_need_selection());
    const dir: "row" | "column" = /\brow\b|\bhorizontal\b/.test(text) ? "row" : "column";
    const gapMatch = /\bgap\s+(\d+)/.exec(text);
    const padMatch = /\b(?:pad|padding)\s+(\d+)/.exec(text);
    const gap = gapMatch ? Number(gapMatch[1]) : 8;
    const pad = padMatch ? Number(padMatch[1]) : 16;
    const work = structuredClone(doc);
    const ids = new Set(selection);
    const picked = work.root.filter((node) => ids.has(node.id));
    if (picked.length === 0) return unchanged(doc, m.agent_stack_need());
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
    const contentW = dir === "column" ? Math.max(...picked.map((node) => node.w)) : picked.reduce((sum, node) => sum + node.w, 0) + gap * (picked.length - 1);
    const contentH = dir === "column" ? picked.reduce((sum, node) => sum + node.h, 0) + gap * (picked.length - 1) : Math.max(...picked.map((node) => node.h));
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
      reply: (dir === "row" ? m.agent_stacked_row : m.agent_stacked_column)({ layers: layerCount(picked) }),
      doc: work,
      changedIds: [frame.id],
    };
  }

  // Align: move the bounding boxes of a multi-selection.
  const alignMatch = /\balign\s+(left|center|right|top|middle|bottom)\b/i.exec(text);
  if (alignMatch) {
    const nodes = selectedNodes(doc, selection);
    if (nodes.length === 0) return unchanged(doc, m.agent_need_selection());
    if (nodes.length < 2) return unchanged(doc, m.agent_align_need());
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
      reply: ALIGNED[mode]({ layers: layerCount(targets) }),
      doc: work,
      changedIds: targets.map((node) => node.id),
    };
  }

  // Resize: "make wider by 40" / "make taller by 40".
  const resizeMatch = /\b(?:make\s+)?(wider|taller)\b(?:\s+by)?\s+(\d+)/i.exec(input);
  if (resizeMatch) {
    if (selectedNodes(doc, selection).length === 0) return unchanged(doc, m.agent_need_selection());
    const amount = Number(resizeMatch[2]);
    const dimension = resizeMatch[1].toLowerCase();
    const work = structuredClone(doc);
    const targets = selectedNodes(work, selection);
    for (const node of targets) {
      if (dimension === "wider") node.w += amount;
      else node.h += amount;
    }
    return {
      reply: (dimension === "wider" ? m.agent_wider : m.agent_taller)({ layers: layerCount(targets), amount }),
      doc: work,
      changedIds: targets.map((node) => node.id),
    };
  }

  // Radius: "radius to 12" / "round 12".
  const radiusMatch = /\b(?:radius|corner|round(?:ed)?)\b\s*(?:to\s+)?(\d+(?:\.\d+)?)/i.exec(input);
  if (radiusMatch) {
    if (selectedNodes(doc, selection).length === 0) return unchanged(doc, m.agent_need_selection());
    const radius = Number(radiusMatch[1]);
    const work = structuredClone(doc);
    const targets = selectedNodes(work, selection);
    for (const node of targets) node.radius = radius;
    return {
      reply: m.agent_rounded({ layers: layerCount(targets), radius }),
      doc: work,
      changedIds: targets.map((node) => node.id),
    };
  }

  // Fill: "fill to #RRGGBB", "fill @token", "background #...".
  const fillMatch = /\b(?:fill|background|bg)\b\s*(?:to|:|=)?\s*(#[0-9a-f]{3,8}|@[\w.-]+|none)\b/i.exec(input);
  if (fillMatch) {
    if (selectedNodes(doc, selection).length === 0) return unchanged(doc, m.agent_need_selection());
    const value = fillMatch[1];
    const work = structuredClone(doc);
    const targets = selectedNodes(work, selection);
    for (const node of targets) node.fill = value;
    return {
      reply: targets.length === 1 ? m.agent_filled_one({ color: value }) : m.agent_filled({ color: value, layers: layerCount(targets) }),
      doc: work,
      changedIds: targets.map((node) => node.id),
    };
  }

  // Opacity: "opacity 0.5" (a bare number above 1 is read as a percentage).
  const opacityMatch = /\bopacity\b\s*(?:to|:|=)?\s*(\d*\.?\d+)\s*(%?)/i.exec(input);
  if (opacityMatch) {
    if (selectedNodes(doc, selection).length === 0) return unchanged(doc, m.agent_need_selection());
    let value = Number(opacityMatch[1]);
    if (opacityMatch[2] === "%" || value > 1) value /= 100;
    value = Math.min(1, Math.max(0, value));
    const work = structuredClone(doc);
    const targets = selectedNodes(work, selection);
    for (const node of targets) node.opacity = value;
    return {
      reply: m.agent_opacity({ value }),
      doc: work,
      changedIds: targets.map((node) => node.id),
    };
  }

  // Variants: "<n> variants" (default 3) laid out in a row with a 24px gap.
  const variantMatch = /\b(?:(\d+)\s+)?variants?\b/i.exec(input);
  if (variantMatch) {
    if (selectedNodes(doc, selection).length === 0) return unchanged(doc, m.agent_need_selection());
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
    return { reply: m.agent_variants({ count: created.length }), doc: work, changedIds: created };
  }

  // Duplicate: clone each selected node, offset by 16,16, right after the original.
  if (/\b(?:duplicate|copy)\b/.test(text)) {
    if (selectedNodes(doc, selection).length === 0) return unchanged(doc, m.agent_need_selection());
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
    return { reply: m.agent_duplicated({ layers: layerCount(created) }), doc: work, changedIds: created };
  }

  return { ...unchanged(doc, m.agent_help()), isUnknown: true };
}
