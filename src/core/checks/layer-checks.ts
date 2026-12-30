// What is checked on every layer by itself: its tokens, its text, its size as a target
// and its place in the frame around it.

import { type DesignNode, textOfNode } from "../design/model.ts";
import { linkOf } from "../flow/links.ts";
import { right, bottom } from "../geometry/box.ts";
import type { LayoutEntry } from "../geometry/layout.ts";
import { addFinding, type CheckRun, heightOfText, textFits } from "./check-run.ts";
import type { CheckFix } from "./check-fix.ts";
import type { CheckFinding, CheckKind, CheckRule } from "./findings.ts";
import type { ContrastCheck } from "./text-contrast.ts";

/** WCAG 2.2 AA: targets of 24 by 24. */
const MIN_TARGET = 24;
const MIN_FONT_SIZE = 11;

/** What the checks of the layers of one screen share. */
export interface ScreenRun {
  run: CheckRun;
  contrast: ContrastCheck;
  screen: DesignNode;
  /** The name of the screen in messages. */
  where: string;
  /** The names of all tokens. */
  tokens: Readonly<Record<string, string>>;
}

interface LayerFinding {
  kind: CheckKind;
  severity: CheckFinding["severity"];
  /** What is wrong, following the name of the layer. */
  says: string;
  rule: CheckRule;
  fix?: CheckFix | undefined;
  value?: string;
}

function report({ run, where }: ScreenRun, node: DesignNode, { kind, severity, says, rule, fix, value }: LayerFinding): void {
  const details = { rule, layer: node.name, screen: where, ...(value ? { value } : {}), ...(fix ? { fix } : {}) };
  addFinding(run, kind, severity, `${where}: "${node.name}" ${says}`, node.id, details);
}

const AT = "@".charCodeAt(0);

function checkToken(at: ScreenRun, node: DesignNode, color: string | undefined): void {
  if (color?.charCodeAt(0) !== AT || at.tokens[color.slice(1)] !== undefined) return;
  report(at, node, { kind: "Tokens", severity: "error", says: `uses the missing token ${color}`, rule: "token-missing", value: color });
}

function checkText(at: ScreenRun, node: DesignNode): void {
  const { countLines } = at.run;
  at.contrast.check(at.screen, at.where, node);
  if (node.fontSize < MIN_FONT_SIZE) {
    const size = MIN_FONT_SIZE + 1;
    report(at, node, {
      kind: "Text",
      severity: "warning",
      says: `is set in ${node.fontSize}px, hard to read below ${MIN_FONT_SIZE}px`,
      rule: "text-small",
      fix: { kind: "font-size", label: `Set text to ${size}px`, size },
      value: `${node.fontSize}px`,
    });
  }
  if (textFits(node, countLines)) return;
  const height = heightOfText(node, countLines);
  report(at, node, {
    kind: "Text",
    severity: "error",
    says: "does not fit its box, the end is cut off",
    rule: "text-cut",
    fix: { kind: "fit-height", label: `Fit the box height to ${height}px`, height },
  });
}

function checkTarget(at: ScreenRun, node: DesignNode, entry: LayoutEntry): void {
  if (entry.w >= MIN_TARGET && entry.h >= MIN_TARGET) return;
  const width = Math.max(node.w, MIN_TARGET);
  const height = Math.max(node.h, MIN_TARGET);
  const size = `${Math.round(entry.w)} × ${Math.round(entry.h)}`;
  report(at, node, {
    kind: "Targets",
    severity: "warning",
    says: `is ${size}, too small to tap (at least ${MIN_TARGET} × ${MIN_TARGET})`,
    rule: "target-small",
    fix: { kind: "target-size", label: `Resize to ${width} × ${height}px`, width, height },
    value: size,
  });
}

/** Where a layer has to go to be seen whole; nothing when it is too large or its frame places it. */
function moveInside(node: DesignNode, entry: LayoutEntry, parent: DesignNode, box: LayoutEntry): CheckFix | undefined {
  if (parent.stack || entry.w > box.w || entry.h > box.h) return undefined;
  const x = Math.round(node.x + Math.min(Math.max(entry.x, box.x), box.x + box.w - entry.w) - entry.x);
  const y = Math.round(node.y + Math.min(Math.max(entry.y, box.y), box.y + box.h - entry.h) - entry.y);
  return { kind: "move", label: `Move it inside ${parent.name}`, x, y };
}

function checkPlace(at: ScreenRun, node: DesignNode, entry: LayoutEntry, parent: DesignNode): void {
  const box = at.run.layout.get(parent.id)!;
  const isCut = entry.x < box.x - 1 || entry.y < box.y - 1 || right(entry) > right(box) + 1 || bottom(entry) > bottom(box) + 1;
  const isOutside = entry.x >= right(box) || entry.y >= bottom(box) || right(entry) <= box.x || bottom(entry) <= box.y;
  if (!isCut && !isOutside) return;
  const fix = moveInside(node, entry, parent, box);
  if (isOutside) report(at, node, { kind: "Layout", severity: "error", says: `lies outside ${parent.name} and is not visible`, rule: "layer-outside", fix });
  else report(at, node, { kind: "Layout", severity: "warning", says: `is cut off by ${parent.name}`, rule: "layer-cut", fix });
}

/** Checks a layer and everything in it. */
export function checkLayers(at: ScreenRun, node: DesignNode, parent: DesignNode | null = null, isInLink = false): void {
  if (!node.visible) return;
  const entry = at.run.layout.get(node.id)!;
  const isLink = linkOf(node) !== null;
  checkToken(at, node, node.fill);
  checkToken(at, node, node.textColor);
  checkToken(at, node, node.border?.color);
  if (node.type === "text" && textOfNode(node).trim()) checkText(at, node);
  if (node.type === "icon" && (isInLink || isLink)) at.contrast.check(at.screen, at.where, node);
  if (isLink) checkTarget(at, node, entry);
  if (parent?.type === "frame") checkPlace(at, node, entry, parent);
  for (const child of node.children) checkLayers(at, child, node, isInLink || isLink);
}
