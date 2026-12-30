// Instructions that look for what could be better: contrast, names, other screen sizes, empty states.

import { applyCheckFix } from "../../../core/checks/check-fix.ts";
import { designChecks } from "../../../core/checks/checks.ts";
import { type DesignDoc, type DesignNode, type NodeType, textOfNode } from "../../../core/design/model.ts";
import { walkNodes } from "../../../core/design/tree.ts";
import { addScreen, rootFrameOf, screenIdOf } from "../../../core/flow/screens.ts";
import { horizontalRule, verticalRule } from "../../../core/geometry/resize-rules.ts";
import { iconName } from "../../../core/icons/icon-ref.ts";
import { m } from "../../../paraglide/messages.js";
import { addEmptyState } from "./empty-state.ts";
import { type AgentRequest, type AgentResult, idsOf, type Instruction, layerCount, selectedNodes, unchanged } from "./instruction.ts";

function fixContrast({ doc, selection }: AgentRequest): AgentResult {
  const work = structuredClone(doc);
  const allowed = new Set(selection);
  const findings = designChecks(work).filter(
    ({ kind, nodeId, fix }) => kind === "Contrast" && nodeId !== undefined && fix && (allowed.size === 0 || allowed.has(nodeId)),
  );
  const changed = new Set<string>();
  for (const { nodeId, fix } of findings) if (applyCheckFix(work, nodeId!, fix!)) changed.add(fix!.kind === "backdrop-color" ? fix!.layerId : nodeId!);
  if (changed.size === 0) return unchanged({ doc }, allowed.size > 0 ? m.agent_contrast_fine_selection() : m.agent_contrast_fine());
  return { reply: m.agent_contrast_fixed({ layers: layerCount([...changed]) }), doc: work, changedIds: [...changed] };
}

// ------------------------------------------------------------ names

const GENERIC_NAME = /^(?:rect(?:angle)?|ellipse|circle|frame|button|text|input|field|icon|image|img|group|layer|screen)?[\s_#-]*\d*( copy)?$/i;
const NAME_OF_KIND: Partial<Record<NodeType, string>> = {
  frame: "Section",
  rect: "Box",
  ellipse: "Circle",
  image: "Picture",
};

const oneLine = (text: string): string => text.replace(/\s+/g, " ").trim();

function visibleText(node: DesignNode): string {
  if (!node.visible) return "";
  return oneLine([node.type === "text" ? textOfNode(node) : "", ...node.children.map(visibleText)].join(" "));
}

function meaningfulName(node: DesignNode): string {
  if (node.type === "frame" && node.screen) return screenIdOf(node);
  const words = oneLine((node.type === "text" ? textOfNode(node) : visibleText(node)).trim().split("\n")[0]);
  if (words) return words.slice(0, 40);
  return node.type === "icon" && node.icon ? iconName(node.icon) : (NAME_OF_KIND[node.type] ?? "Element");
}

/** Every layer, or the selected ones with all that is in them. */
function layersToName(work: DesignDoc, selection: string[]): Set<DesignNode> {
  const targets = new Set<DesignNode>();
  walkNodes(selection.length > 0 ? selectedNodes(work, selection) : work.root, (node) => void targets.add(node));
  return targets;
}

function unusedName(wanted: string, taken: ReadonlySet<string>): string {
  let name = wanted;
  for (let suffix = 2; taken.has(name); suffix += 1) name = `${wanted} ${suffix}`;
  return name;
}

function renameMeaningfully({ doc, selection }: AgentRequest): AgentResult {
  const work = structuredClone(doc);
  const targets = layersToName(work, selection);
  const names = new Set<string>();
  walkNodes(work.root, (node) => {
    if (!targets.has(node)) names.add(node.name);
  });
  const changed: DesignNode[] = [];
  for (const node of targets) {
    if (!GENERIC_NAME.test(node.name.trim())) continue;
    node.name = unusedName(meaningfulName(node), names);
    names.add(node.name);
    changed.push(node);
  }
  if (changed.length === 0) return unchanged({ doc }, m.agent_names_fine());
  return { reply: m.agent_names_changed({ layers: layerCount(changed) }), doc: work, changedIds: idsOf(changed) };
}

// ------------------------------------------------------------ screens

/** The screen of the selection, else the one the design starts with. */
function screenFor(work: DesignDoc, selection: string[]): DesignNode | null {
  const selected = selectedNodes(work, selection);
  const chosen = selected.find((node) => work.root.includes(node)) ?? (selected[0] && rootFrameOf(work, selected[0].id));
  return chosen ?? work.root.find((node) => node.type === "frame" && node.screen?.start) ?? work.root.find((node) => node.type === "frame") ?? null;
}

/** Tells layers without a rule how to follow the size of their parent; returns those it told. */
function addResizeRules(parent: DesignNode): DesignNode[] {
  return parent.children
    .filter((child) => child.visible)
    .flatMap((child) => {
      const needsRule = !parent.stack && !child.resize;
      if (needsRule) child.resize = { x: horizontalRule(parent.w, child), y: verticalRule(parent.h, child) };
      return [...(needsRule ? [child] : []), ...addResizeRules(child)];
    });
}

function makeResponsive({ doc, selection }: AgentRequest): AgentResult {
  const work = structuredClone(doc);
  const frame = screenFor(work, selection);
  if (!frame) return unchanged({ doc }, m.agent_responsive_need());
  const changed = addResizeRules(frame);
  if (changed.length === 0) return unchanged({ doc }, m.agent_responsive_fine({ name: frame.name }));
  return {
    reply: m.agent_responsive_done({ name: frame.name, layers: layerCount(changed) }),
    doc: work,
    changedIds: [frame.id, ...idsOf(changed)],
  };
}

function createEmptyState({ doc, selection }: AgentRequest): AgentResult {
  const work = structuredClone(doc);
  const frame = screenFor(work, selection) ?? addScreen(work, "Empty");
  if (!frame) return unchanged({ doc }, m.agent_empty_failed());
  const empty = addEmptyState(work, frame);
  return { reply: m.agent_empty_done({ name: frame.name }), doc: work, changedIds: [empty.id, ...idsOf(empty.children)] };
}

export const IMPROVEMENTS: readonly Instruction[] = [
  { pattern: /\bfix\b.*\bcontrast\b|\bcontrast\b.*\bfix\b/i, run: fixContrast },
  { pattern: /\brename\b.*\bmeaningfully\b/i, run: renameMeaningfully },
  { pattern: /\bresponsive\b/i, run: makeResponsive },
  { pattern: /\bempty\s*state\b/i, run: createEmptyState },
];
