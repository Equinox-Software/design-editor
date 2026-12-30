// Design checks: problems a reader or a user of the app would hit - low
// contrast, cut-off text, tiny targets, layouts that break on a phone. Each
// finding names the layer, so the panel can jump to it. Pure data, no DOM.

import { allTokens, findNode, resolveColor, textOfNode, type DesignDoc, type DesignNode } from "../design/model.ts";
import { computeLayout, type LayoutEntry } from "../geometry/layout.ts";
import { barriersOn, type BarrierRule } from "./accessibility.ts";
import { languageName, messagesIn, missingTexts, targetLanguages, textRows } from "../texts/translations.ts";
import { linkOf, readFlow, screenIdOf, screenStateOf } from "../flow/flow.ts";
import { colorDistance, contrastRatio, readableColors, readableShade, readableToken, type ColorPair } from "./contrast.ts";
import { wrapTextSpaced } from "../design/text-metrics.ts";
import { devices } from "../design/devices.ts";
import { brokenLayers, fitScreen, viewports, widthFits, type CountLines } from "../geometry/viewport.ts";

export type CheckKind = "Contrast" | "Accessibility" | "Translations" | "Text" | "Layout" | "Targets" | "Viewports" | "Tokens" | "Flow" | "Libraries";

/** A one-click change that resolves a finding, described as plain data. */
export type CheckFix =
  | { kind: "font-size"; label: string; size: number }
  | { kind: "fit-height"; label: string; height: number }
  | { kind: "target-size"; label: string; width: number; height: number }
  | { kind: "text-color"; label: string; color: string }
  /** Changes the layer behind the text or icon. */
  | { kind: "backdrop-color"; label: string; layerId: string; color: string }
  /** Changes the token itself, and with it every layer that uses it. */
  | { kind: "token-color"; label: string; token: string; color: string; layers: number }
  | { kind: "rename"; label: string; name: string }
  | { kind: "move"; label: string; x: number; y: number };

/** What exactly is wrong; the panel explains it and says what to do. */
export type CheckRule =
  | "text-contrast"
  | "icon-contrast"
  | BarrierRule
  | "text-small"
  | "text-cut"
  | "text-cut-translated"
  | "target-small"
  | "layer-outside"
  | "layer-cut"
  | "token-missing";

export interface CheckFinding {
  kind: CheckKind;
  severity: "error" | "warning";
  message: string;
  nodeId?: string;
  /** The change to prefer; it stays within the layer. */
  fix?: CheckFix;
  /** Other changes that resolve it too. */
  alternatives?: CheckFix[];
  rule?: CheckRule;
  /** Name of the layer, and of the screen it is on. */
  layer?: string;
  screen?: string;
  /** What was found there, such as a size or the name of a token. */
  value?: string;
  /** Set when a color cannot be read: the two colors as the design writes them, and resolved. */
  contrast?: ColorPair & { ratio: number; shown: { color: string; backdrop: string } };
}

/** What a finding has beside its message. */
type Details = Pick<CheckFinding, "rule" | "layer" | "screen" | "value" | "fix" | "alternatives" | "contrast">;

/** WCAG 2.2 AA: contrast 4.5 (3 for large text) and targets of 24 by 24. */
const MIN_CONTRAST = 4.5;
const MIN_CONTRAST_LARGE = 3;
const MIN_CONTRAST_ICON = 3;
const MIN_TARGET = 24;
const MIN_FONT_SIZE = 11;
const DEFAULT_LINE_HEIGHT = 1.3;
/** White text on a color stays white: the color behind it changes instead, when that is so much less of a change. */
const MUCH_CLOSER = 0.3;

/** What is behind a layer: the last filled box drawn before it that covers its center. */
function backdropOf(layout: Map<string, LayoutEntry>, screen: DesignNode, target: DesignNode): DesignNode | null {
  const at = layout.get(target.id)!;
  const x = at.x + at.w / 2;
  const y = at.y + at.h / 2;
  let behind: DesignNode | null = null;
  let done = false;
  const visit = (node: DesignNode): void => {
    if (done || node === target) {
      done = true;
      return;
    }
    const entry = layout.get(node.id)!;
    const covers = x >= entry.x && x <= entry.x + entry.w && y >= entry.y && y <= entry.y + entry.h;
    if (!node.visible || (node.type === "frame" && !covers)) return;
    if (covers && node.type !== "text" && node.type !== "icon" && node.fill !== "none") behind = node;
    node.children.forEach(visit);
  };
  visit(screen);
  return behind;
}

/** Where a layer has to go to be seen whole; nothing when it is too large or its frame places it. */
function moveInside(node: DesignNode, entry: LayoutEntry, parent: DesignNode, box: LayoutEntry): CheckFix | undefined {
  if (parent.stack || entry.w > box.w || entry.h > box.h) return undefined;
  const x = Math.round(node.x + Math.min(Math.max(entry.x, box.x), box.x + box.w - entry.w) - entry.x);
  const y = Math.round(node.y + Math.min(Math.max(entry.y, box.y), box.y + box.h - entry.h) - entry.y);
  return { kind: "move", label: `Move it inside ${parent.name}`, x, y };
}

/** Where several layers share an unreadable token, changing the token resolves them together. */
function recommendTokens(
  doc: DesignDoc,
  pairs: readonly ColorPair[],
  unreadable: ReadonlyArray<{ finding: CheckFinding; pair: ColorPair }>,
  resolve: (value: string) => string,
): void {
  const isOwn = (value: string): boolean => value.startsWith("@") && Object.hasOwn(doc.tokens, value.slice(1));
  const tokenOf = ({ finding, pair }: (typeof unreadable)[number]): string => (finding.fix?.kind === "backdrop-color" ? pair.backdrop : pair.color);
  for (const reference of new Set(unreadable.map(tokenOf).filter(isOwn))) {
    const token = reference.slice(1);
    const better = readableToken(token, pairs, resolve);
    if (!better) continue;
    const { color, fixed } = better;
    const fix: CheckFix = { kind: "token-color", label: `Change the token @${token} to ${color}`, token, color, layers: fixed.size };
    for (const { finding } of unreadable.filter((entry) => tokenOf(entry) === reference && fixed.has(entry.pair)))
      finding.alternatives = [fix, ...(finding.alternatives ?? [])];
  }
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
  const lineCache = new Map<string, Map<number, number>>();
  const countLines: CountLines = (node, width) => {
    let byWidth = lineCache.get(node.id);
    if (!byWidth) {
      byWidth = new Map();
      lineCache.set(node.id, byWidth);
    }
    let count = byWidth.get(width);
    if (count === undefined) {
      count = baseLines(node, width);
      byWidth.set(width, count);
    }
    return count;
  };
  const fits = (node: DesignNode, count: CountLines = countLines): boolean => {
    const lineHeight = node.fontSize * (node.lineHeight ?? DEFAULT_LINE_HEIGHT);
    // Half a line of tolerance: the last line's descent may stick out unnoticed.
    return count(node, node.w) * lineHeight <= node.h + lineHeight / 2;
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
  const add = (kind: CheckKind, severity: CheckFinding["severity"], message: string, nodeId?: string, details: Details = {}): void => {
    findings.push({ kind, severity, message, ...(nodeId ? { nodeId } : {}), ...details });
  };
  /** Every text and linked icon with the color behind it, readable or not. */
  const pairs: ColorPair[] = [];
  const unreadable: Array<{ finding: CheckFinding; pair: ColorPair }> = [];

  for (const error of doc.library?.errors ?? []) add("Libraries", "warning", error);
  const tokens = allTokens(doc);
  const plainTokens = Object.fromEntries(Object.keys(tokens).map((name) => [name, resolve(`@${name}`)]));
  for (const screen of doc.root) {
    if (!screen.visible) continue;
    const screenState = screenStateOf(screen);
    const where = screen.type === "frame" ? `${screenIdOf(screen)}${screenState === "default" ? "" : ` · ${screenState}`}` : "Canvas";
    const checkContrast = (node: DesignNode, needed: number, rule: "text-contrast" | "icon-contrast"): void => {
      const behind = backdropOf(layout, screen, node);
      if (!behind) return;
      const backdrop = behind.fill;
      const pair: ColorPair = { color: node.textColor, backdrop, needed };
      const shown = { color: resolve(node.textColor), backdrop: resolve(backdrop) };
      const ratio = pairContrast(shown.color, shown.backdrop);
      if (ratio === null) return;
      pairs.push(pair);
      if (ratio >= needed) return;
      const colors = readableColors(shown.color, shown.backdrop, needed, plainTokens);
      const [fix, ...alternatives] = colors.map((color): CheckFix => ({
        kind: "text-color",
        label: `Use ${color} for ${rule === "icon-contrast" ? "a readable icon" : "readable text"}`,
        color,
      }));
      const shade = readableShade(shown.backdrop, shown.color, needed);
      const behindFix: CheckFix = { kind: "backdrop-color", label: `Change the color of ${behind.name} to ${shade}`, layerId: behind.id, color: shade };
      const isBehindBetter = colorDistance(shown.color, resolve(colors[0])) > colorDistance(shown.backdrop, shade) + MUCH_CLOSER;
      const fixes = isBehindBetter ? { fix: behindFix, alternatives: [fix, ...alternatives] } : { fix, alternatives };
      const what = rule === "icon-contrast" ? "is an icon with" : "has";
      add(
        "Contrast",
        rule === "text-contrast" && ratio < 2 ? "error" : "warning",
        `${where}: "${node.name}" ${what} a contrast of ${ratio.toFixed(2)}:1, needs ${needed}:1`,
        node.id,
        { rule, layer: node.name, screen: where, ...fixes, contrast: { ...pair, ratio, shown } },
      );
      unreadable.push({ finding: findings.at(-1)!, pair });
    };
    const visit = (node: DesignNode, parent: DesignNode | null, isLinked: boolean): void => {
      if (!node.visible) return;
      const entry = layout.get(node.id)!;
      const nameOf = (): string => `${where}: "${node.name}"`;
      const about = (rule: CheckRule, fix?: CheckFix, value?: string): Details => ({
        rule,
        layer: node.name,
        screen: where,
        ...(value ? { value } : {}),
        ...(fix ? { fix } : {}),
      });
      const fill = node.fill;
      if (fill.charCodeAt(0) === 64 && tokens[fill.slice(1)] === undefined)
        add("Tokens", "error", `${nameOf()} uses the missing token ${fill}`, node.id, about("token-missing", undefined, fill));
      const textColor = node.textColor;
      if (textColor.charCodeAt(0) === 64 && tokens[textColor.slice(1)] === undefined)
        add("Tokens", "error", `${nameOf()} uses the missing token ${textColor}`, node.id, about("token-missing", undefined, textColor));
      const borderColor = node.border?.color ?? "";
      if (borderColor && borderColor.charCodeAt(0) === 64 && tokens[borderColor.slice(1)] === undefined)
        add("Tokens", "error", `${nameOf()} uses the missing token ${borderColor}`, node.id, about("token-missing", undefined, borderColor));
      if (node.type === "text" && textOfNode(node).trim()) {
        const large = node.fontSize >= 24 || (node.fontSize >= 18.66 && node.fontWeight >= 700);
        checkContrast(node, large ? MIN_CONTRAST_LARGE : MIN_CONTRAST, "text-contrast");
        if (node.fontSize < MIN_FONT_SIZE)
          add(
            "Text",
            "warning",
            `${nameOf()} is set in ${node.fontSize}px, hard to read below ${MIN_FONT_SIZE}px`,
            node.id,
            about(
              "text-small",
              {
                kind: "font-size",
                label: `Set text to ${MIN_FONT_SIZE + 1}px`,
                size: MIN_FONT_SIZE + 1,
              },
              `${node.fontSize}px`,
            ),
          );
        if (!fits(node)) {
          const lineHeight = node.fontSize * (node.lineHeight ?? DEFAULT_LINE_HEIGHT);
          const height = Math.ceil(countLines(node, node.w) * lineHeight);
          add(
            "Text",
            "error",
            `${nameOf()} does not fit its box, the end is cut off`,
            node.id,
            about("text-cut", {
              kind: "fit-height",
              label: `Fit the box height to ${height}px`,
              height,
            }),
          );
        }
      }
      if (node.type === "icon" && (isLinked || linkOf(node))) checkContrast(node, MIN_CONTRAST_ICON, "icon-contrast");
      if (linkOf(node) && (entry.w < MIN_TARGET || entry.h < MIN_TARGET)) {
        const width = Math.max(node.w, MIN_TARGET);
        const height = Math.max(node.h, MIN_TARGET);
        add(
          "Targets",
          "warning",
          `${nameOf()} is ${Math.round(entry.w)} × ${Math.round(entry.h)}, too small to tap (at least ${MIN_TARGET} × ${MIN_TARGET})`,
          node.id,
          about(
            "target-small",
            { kind: "target-size", label: `Resize to ${width} × ${height}px`, width, height },
            `${Math.round(entry.w)} × ${Math.round(entry.h)}`,
          ),
        );
      }
      if (parent?.type === "frame") {
        const box = layout.get(parent.id)!;
        const outside = entry.x >= box.x + box.w || entry.y >= box.y + box.h || entry.x + entry.w <= box.x || entry.y + entry.h <= box.y;
        const cut = entry.x < box.x - 1 || entry.y < box.y - 1 || entry.x + entry.w > box.x + box.w + 1 || entry.y + entry.h > box.y + box.h + 1;
        if (outside)
          add(
            "Layout",
            "error",
            `${nameOf()} lies outside ${parent.name} and is not visible`,
            node.id,
            about("layer-outside", moveInside(node, entry, parent, box)),
          );
        else if (cut) add("Layout", "warning", `${nameOf()} is cut off by ${parent.name}`, node.id, about("layer-cut", moveInside(node, entry, parent, box)));
      }
      for (const child of node.children) visit(child, node, isLinked || linkOf(node) !== null);
    };
    visit(screen, null, false);
    for (const { node, message, rule, name } of barriersOn(screen, layout))
      add("Accessibility", "warning", `${where}: "${node.name}" ${message}`, node.id, {
        rule,
        layer: node.name,
        screen: where,
        ...(name ? { fix: { kind: "rename", label: `Name it "${name}"`, name } } : {}),
      });

    if (screen.type !== "frame") continue;
    const beforeFits = widthFits(screen);
    for (const viewport of viewports(devices())) {
      if (!viewport.size) continue;
      const broken = brokenLayers(screen, fitScreen(screen, viewport, countLines), beforeFits);
      if (broken.length > 0) add("Viewports", "warning", `${where} does not fit ${viewport.label.toLowerCase()}: ${broken.join(", ")}`, screen.id);
    }
  }

  recommendTokens(doc, pairs, unreadable, resolve);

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
        if (!node?.visible || !fits(node) || fits({ ...node, text, runs: undefined }, baseLines)) continue;
        const translatedLines = baseLines({ ...node, text, runs: undefined }, node.w);
        const height = Math.ceil(translatedLines * node.fontSize * (node.lineHeight ?? DEFAULT_LINE_HEIGHT));
        add("Translations", "warning", `${row.screen}: "${node.name}" does not fit its box in ${languageName(language)}: "${text}"`, id, {
          rule: "text-cut-translated",
          layer: node.name,
          screen: row.screen,
          fix: {
            kind: "fit-height",
            label: `Fit the box height to ${height}px`,
            height,
          },
        });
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
  if (fix.kind === "token-color") {
    if (!Object.hasOwn(doc.tokens, fix.token) || doc.tokens[fix.token] === fix.color) return false;
    doc.tokens[fix.token] = fix.color;
    return true;
  }
  const node = findNode(doc.root, fix.kind === "backdrop-color" ? fix.layerId : nodeId);
  if (!node) return false;
  if (fix.kind === "backdrop-color") {
    if (node.fill === fix.color) return false;
    node.fill = fix.color;
    return true;
  }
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
  if (fix.kind === "rename") {
    if (node.name === fix.name) return false;
    node.name = fix.name;
    return true;
  }
  if (fix.kind === "move") {
    if (node.x === fix.x && node.y === fix.y) return false;
    node.x = fix.x;
    node.y = fix.y;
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
    if (finding.fix) lines.push(`  Fix: ${finding.fix.label}`);
  }
  return lines.join("\n");
}
