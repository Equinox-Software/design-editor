// Design checks: problems a reader or a user of the app would hit - low
// contrast, cut-off text, tiny targets, layouts that break on a phone. Each
// finding names the layer, so the panel can jump to it. Pure data, no DOM.

import { allTokens, findNode, resolveColor, textOfNode, type DesignDoc, type DesignNode } from "./model.ts";
import { computeLayout, type LayoutEntry } from "./layout.ts";
import { barriersOn } from "./accessibility.ts";
import { languageName, messagesIn, missingTexts, targetLanguages, textRows } from "./translations.ts";
import { linkOf, readFlow, screenIdOf, screenStateOf } from "./flow.ts";
import { luminance, parseHex } from "./theme.ts";
import { wrapTextSpaced } from "./text-metrics.ts";
import { devices } from "./devices.ts";
import { brokenLayers, fitScreen, viewports, widthFits, type CountLines } from "./viewport.ts";

export type CheckKind = "Contrast" | "Accessibility" | "Translations" | "Text" | "Layout" | "Targets" | "Viewports" | "Tokens" | "Flow" | "Libraries";

/** A one-click change that resolves a finding, described as plain data. */
export type CheckFix =
  | { kind: "font-size"; label: string; size: number }
  | { kind: "fit-height"; label: string; height: number }
  | { kind: "target-size"; label: string; width: number; height: number }
  | { kind: "text-color"; label: string; color: string };

export interface CheckFinding {
  kind: CheckKind;
  severity: "error" | "warning";
  message: string;
  nodeId?: string;
  fix?: CheckFix;
}

/** WCAG 2.2 AA: contrast 4.5 (3 for large text) and targets of 24 by 24. */
const MIN_CONTRAST = 4.5;
const MIN_CONTRAST_LARGE = 3;
const MIN_CONTRAST_ICON = 3;
const MIN_TARGET = 24;
const MIN_FONT_SIZE = 11;
const DEFAULT_LINE_HEIGHT = 1.3;

/** Contrast ratio of two opaque hex colors, or null when one is not a plain hex color. */
export function contrastRatio(a: string, b: string): number | null {
  const [first, second] = [parseHex(a), parseHex(b)];
  if (!first || !second) return null;
  const [light, dark] = [luminance(first), luminance(second)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** Color behind a layer: the last filled box drawn before it that covers its center. */
function backdropOf(layout: Map<string, LayoutEntry>, screen: DesignNode, target: DesignNode, resolve: (value: string) => string): string | null {
  const at = layout.get(target.id)!;
  const x = at.x + at.w / 2;
  const y = at.y + at.h / 2;
  let color: string | null = null;
  let done = false;
  const visit = (node: DesignNode): void => {
    if (done || node === target) {
      done = true;
      return;
    }
    const entry = layout.get(node.id)!;
    const covers = x >= entry.x && x <= entry.x + entry.w && y >= entry.y && y <= entry.y + entry.h;
    if (!node.visible || (node.type === "frame" && !covers)) return;
    if (covers && node.type !== "text" && node.type !== "icon" && node.fill !== "none") color = resolve(node.fill);
    for (const child of node.children) visit(child);
  };
  visit(screen);
  return color;
}

interface LineCount {
  text: string;
  fontSize: number;
  fontWeight: number;
  letterSpacing: number;
  count: number;
}

export function designChecks(doc: DesignDoc, lines?: CountLines, layout: Map<string, LayoutEntry> = computeLayout(doc)): CheckFinding[] {
  const findings: CheckFinding[] = [];
  const colorCache = new Map<string, string>();
  const resolve = (value: string): string => {
    let resolved = colorCache.get(value);
    if (resolved === undefined) {
      resolved = resolveColor(doc, value);
      colorCache.set(value, resolved);
    }
    return resolved;
  };
  const baseLines: CountLines =
    lines ?? ((node, width) => wrapTextSpaced(textOfNode(node), width, node.fontSize, node.fontWeight, node.letterSpacing ?? 0).length);
  const lineCache = new Map<string, LineCount>();
  const countLines: CountLines = (node, width) => {
    const key = `${node.id}|${width}`;
    const text = textOfNode(node);
    const letterSpacing = node.letterSpacing ?? 0;
    const cached = lineCache.get(key);
    if (
      cached &&
      cached.text === text &&
      cached.fontSize === node.fontSize &&
      cached.fontWeight === node.fontWeight &&
      cached.letterSpacing === letterSpacing
    ) {
      return cached.count;
    }
    const count = baseLines(node, width);
    lineCache.set(key, { text, fontSize: node.fontSize, fontWeight: node.fontWeight, letterSpacing, count });
    return count;
  };
  const contrastCache = new Map<string, number | null>();
  const pairContrast = (a: string, b: string): number | null => {
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    let ratio = contrastCache.get(key);
    if (ratio === undefined) {
      ratio = contrastRatio(a, b);
      contrastCache.set(key, ratio);
    }
    return ratio;
  };
  const fits = (node: DesignNode): boolean => {
    const lineHeight = node.fontSize * (node.lineHeight ?? DEFAULT_LINE_HEIGHT);
    // Half a line of tolerance: the last line's descent may stick out unnoticed.
    return countLines(node, node.w) * lineHeight <= node.h + lineHeight / 2;
  };
  const add = (kind: CheckKind, severity: CheckFinding["severity"], message: string, nodeId?: string, fix?: CheckFix): void => {
    findings.push({ kind, severity, message, ...(nodeId ? { nodeId } : {}), ...(fix ? { fix } : {}) });
  };
  const readableColor = (backdrop: string, minimum: number): string => {
    const black = contrastRatio("#000000", backdrop) ?? 0;
    const white = contrastRatio("#FFFFFF", backdrop) ?? 0;
    const [first, second] = black >= white ? ["#000000", "#FFFFFF"] : ["#FFFFFF", "#000000"];
    return (contrastRatio(first, backdrop) ?? 0) >= minimum || first === second ? first : first;
  };

  for (const error of doc.library?.errors ?? []) add("Libraries", "warning", error);
  const tokens = allTokens(doc);
  for (const screen of doc.root) {
    if (!screen.visible) continue;
    const where = screen.type === "frame" ? `${screenIdOf(screen)}${screenStateOf(screen) === "default" ? "" : ` · ${screenStateOf(screen)}`}` : "Canvas";
    const visit = (node: DesignNode, parent: DesignNode | null, isLinked: boolean): void => {
      if (!node.visible) return;
      const entry = layout.get(node.id)!;
      const nameOf = (): string => `${where}: "${node.name}"`;
      const fill = node.fill;
      if (fill.charCodeAt(0) === 64 && tokens[fill.slice(1)] === undefined) add("Tokens", "error", `${nameOf()} uses the missing token ${fill}`, node.id);
      const textColor = node.textColor;
      if (textColor.charCodeAt(0) === 64 && tokens[textColor.slice(1)] === undefined)
        add("Tokens", "error", `${nameOf()} uses the missing token ${textColor}`, node.id);
      const borderColor = node.border?.color ?? "";
      if (borderColor && borderColor.charCodeAt(0) === 64 && tokens[borderColor.slice(1)] === undefined)
        add("Tokens", "error", `${nameOf()} uses the missing token ${borderColor}`, node.id);
      if (node.type === "text" && textOfNode(node).trim()) {
        const large = node.fontSize >= 24 || (node.fontSize >= 18.66 && node.fontWeight >= 700);
        const backdrop = backdropOf(layout, screen, node, resolve);
        const ratio = backdrop ? pairContrast(resolve(textColor), backdrop) : null;
        if (ratio !== null && ratio < (large ? MIN_CONTRAST_LARGE : MIN_CONTRAST)) {
          const needed = large ? MIN_CONTRAST_LARGE : MIN_CONTRAST;
          const color = readableColor(backdrop!, needed);
          add(
            "Contrast",
            ratio < 2 ? "error" : "warning",
            `${nameOf()} has a contrast of ${ratio.toFixed(2)}:1, needs ${needed}:1`,
            node.id,
            { kind: "text-color", label: `Use ${color} for readable text`, color },
          );
        }
        if (node.fontSize < MIN_FONT_SIZE)
          add("Text", "warning", `${nameOf()} is set in ${node.fontSize}px, hard to read below ${MIN_FONT_SIZE}px`, node.id, {
            kind: "font-size",
            label: `Set text to ${MIN_FONT_SIZE + 1}px`,
            size: MIN_FONT_SIZE + 1,
          });
        if (!fits(node)) {
          const lineHeight = node.fontSize * (node.lineHeight ?? DEFAULT_LINE_HEIGHT);
          const height = Math.ceil(countLines(node, node.w) * lineHeight);
          add("Text", "error", `${nameOf()} does not fit its box, the end is cut off`, node.id, {
            kind: "fit-height",
            label: `Fit the box height to ${height}px`,
            height,
          });
        }
      }
      if (node.type === "icon" && (isLinked || linkOf(node))) {
        const backdrop = backdropOf(layout, screen, node, resolve);
        const ratio = backdrop ? pairContrast(resolve(textColor), backdrop) : null;
        if (ratio !== null && ratio < MIN_CONTRAST_ICON) {
          const color = readableColor(backdrop!, MIN_CONTRAST_ICON);
          add(
            "Contrast",
            "warning",
            `${nameOf()} is an icon with a contrast of ${ratio.toFixed(2)}:1, needs ${MIN_CONTRAST_ICON}:1`,
            node.id,
            { kind: "text-color", label: `Use ${color} for a readable icon`, color },
          );
        }
      }
      if (linkOf(node) && (entry.w < MIN_TARGET || entry.h < MIN_TARGET)) {
        const width = Math.max(node.w, MIN_TARGET);
        const height = Math.max(node.h, MIN_TARGET);
        add(
          "Targets",
          "warning",
          `${nameOf()} is ${Math.round(entry.w)} × ${Math.round(entry.h)}, too small to tap (at least ${MIN_TARGET} × ${MIN_TARGET})`,
          node.id,
          { kind: "target-size", label: `Resize to ${width} × ${height}px`, width, height },
        );
      }
      if (parent?.type === "frame") {
        const box = layout.get(parent.id)!;
        const outside = entry.x >= box.x + box.w || entry.y >= box.y + box.h || entry.x + entry.w <= box.x || entry.y + entry.h <= box.y;
        const cut = entry.x < box.x - 1 || entry.y < box.y - 1 || entry.x + entry.w > box.x + box.w + 1 || entry.y + entry.h > box.y + box.h + 1;
        if (outside) add("Layout", "error", `${nameOf()} lies outside ${parent.name} and is not visible`, node.id);
        else if (cut) add("Layout", "warning", `${nameOf()} is cut off by ${parent.name}`, node.id);
      }
      for (const child of node.children) visit(child, node, isLinked || linkOf(node) !== null);
    };
    visit(screen, null, false);
    for (const { node, message } of barriersOn(screen, layout)) add("Accessibility", "warning", `${where}: "${node.name}" ${message}`, node.id);

    if (screen.type !== "frame") continue;
    const beforeFits = widthFits(screen);
    for (const viewport of viewports(devices())) {
      if (!viewport.size) continue;
      const broken = brokenLayers(screen, fitScreen(screen, viewport, countLines), beforeFits);
      if (broken.length > 0) add("Viewports", "warning", `${where} does not fit ${viewport.label.toLowerCase()}: ${broken.join(", ")}`, screen.id);
    }
  }

  const languages = targetLanguages(doc);
  const rows = languages.length > 0 ? textRows(doc) : [];
  for (const language of languages) {
    const missing = missingTexts(doc, language, rows);
    if (missing.length > 0)
      add(
        "Translations",
        "warning",
        `${missing.length} ${missing.length === 1 ? "text has" : "texts have"} no ${languageName(language)} translation, such as "${missing[0].source}"`,
        missing[0].nodeIds[0],
      );
    const messages = messagesIn(doc, language, rows);
    for (const row of rows) {
      const text = messages[row.key];
      if (!text) continue;
      for (const id of row.nodeIds) {
        const node = findNode(doc.root, id);
        if (!node?.visible || !fits(node) || fits({ ...node, text, runs: undefined })) continue;
        const translatedLines = countLines({ ...node, text, runs: undefined }, node.w);
        const height = Math.ceil(translatedLines * node.fontSize * (node.lineHeight ?? DEFAULT_LINE_HEIGHT));
        add(
          "Translations",
          "warning",
          `${row.screen}: "${node.name}" does not fit its box in ${languageName(language)}: "${text}"`,
          id,
          { kind: "fit-height", label: `Fit the box height to ${height}px`, height },
        );
      }
    }
  }

  for (const issue of readFlow(doc).issues) {
    const target = issue.nodeId ?? doc.root.find((frame) => frame.type === "frame" && screenIdOf(frame) === issue.screen)?.id;
    add("Flow", issue.severity, issue.message, target);
  }
  return findings.sort((a, b) => Number(b.severity === "error") - Number(a.severity === "error"));
}

/** Applies a one-click fix to the node it belongs to; false when the layer is gone or unchanged. */
export function applyCheckFix(doc: DesignDoc, nodeId: string, fix: CheckFix): boolean {
  const node = findNode(doc.root, nodeId);
  if (!node) return false;
  if (fix.kind === "font-size") {
    if (node.fontSize >= fix.size) return false;
    node.fontSize = fix.size;
    return true;
  }
  if (fix.kind === "fit-height") {
    if (node.h >= fix.height) return false;
    node.h = fix.height;
    return true;
  }
  if (fix.kind === "target-size") {
    const width = Math.max(node.w, fix.width);
    const height = Math.max(node.h, fix.height);
    if (width === node.w && height === node.h) return false;
    node.w = width;
    node.h = height;
    return true;
  }
  if (node.textColor === fix.color) return false;
  node.textColor = fix.color;
  return true;
}

export interface CheckSummary {
  errors: number;
  warnings: number;
}

export function summarizeChecks(findings: readonly CheckFinding[]): CheckSummary {
  let errors = 0;
  for (const finding of findings) if (finding.severity === "error") errors += 1;
  return { errors, warnings: findings.length - errors };
}

/** Readable text (or JSON) report of design checks, shared by the CLI and MCP. */
export function formatChecks(findings: readonly CheckFinding[], options: { json?: boolean; ids?: boolean } = {}): string {
  if (options.json) return JSON.stringify(findings, null, 2);
  const { errors, warnings } = summarizeChecks(findings);
  const lines = [`${errors} error${errors === 1 ? "" : "s"}, ${warnings} warning${warnings === 1 ? "" : "s"}`];
  if (findings.length === 0) lines.push("No problems found.");
  for (const finding of findings) {
    const label = finding.severity === "error" ? "ERROR" : "WARNING";
    const id = options.ids && finding.nodeId ? ` (${finding.nodeId})` : "";
    lines.push(`${label} [${finding.kind}] ${finding.message}${id}`);
  }
  return lines.join("\n");
}
