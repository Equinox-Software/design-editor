// Design checks: problems a reader or a user of the app would hit - low
// contrast, cut-off text, tiny targets, layouts that break on a phone. Each
// finding names the layer, so the panel can jump to it. Pure data, no DOM.

import { devices } from "../design/devices.ts";
import type { DesignDoc, DesignNode } from "../design/model.ts";
import { type CountLines, estimateLines } from "../design/text-metrics.ts";
import { allTokens } from "../design/tokens.ts";
import { readFlow } from "../flow/flow.ts";
import { DEFAULT_STATE, screenIdOf, screenStateOf } from "../flow/screens.ts";
import { computeLayout, type LayoutEntry } from "../geometry/layout.ts";
import { fitScreen, viewports } from "../geometry/viewport.ts";
import { brokenLayers, widthFits } from "../geometry/width-fits.ts";
import { barriersOn } from "./accessibility.ts";
import { addFinding, type CheckRun, startRun } from "./check-run.ts";
import { checkEmptyLayers } from "./empty-layer-checks.ts";
import type { CheckFinding } from "./findings.ts";
import { checkLayers } from "./layer-checks.ts";
import { ContrastCheck } from "./text-contrast.ts";
import { checkTranslations } from "./translation-checks.ts";
import { checkUnknownLines } from "./unknown-line-checks.ts";

/** Checks the design. With `screens`, what is checked on each screen by itself is left out for the others. */
export function designChecks(
  doc: DesignDoc,
  lines: CountLines = estimateLines,
  layout: ReadonlyMap<string, LayoutEntry> = computeLayout(doc),
  screens: readonly DesignNode[] = doc.root,
): CheckFinding[] {
  const run = startRun(doc, layout, lines);
  const contrast = new ContrastCheck(run);
  const tokens = allTokens(doc);
  for (const error of doc.library?.errors ?? []) addFinding(run, "Libraries", "warning", error);
  for (const screen of screens) {
    if (!screen.visible) continue;
    const where = nameOf(screen);
    checkLayers({ run, contrast, screen, where, tokens }, screen);
    checkAccessibility(run, screen, where);
    checkEmptyLayers(run, screen, where);
    if (screen.type === "frame") checkViewports(run, screen, where);
  }
  contrast.recommendTokens();
  checkTranslations(run, lines);
  checkFlow(run);
  checkUnknownLines(run);
  return run.findings.sort((a, b) => Number(b.severity === "error") - Number(a.severity === "error"));
}

function nameOf(screen: DesignNode): string {
  if (screen.type !== "frame") return "Canvas";
  const state = screenStateOf(screen);
  return `${screenIdOf(screen)}${state === DEFAULT_STATE ? "" : ` · ${state}`}`;
}

function checkAccessibility(run: CheckRun, screen: DesignNode, where: string): void {
  for (const { node, message, rule, name } of barriersOn(screen, run.layout))
    addFinding(run, "Accessibility", "warning", `${where}: "${node.name}" ${message}`, node.id, {
      rule,
      layer: node.name,
      screen: where,
      ...(name ? { fix: { kind: "rename", label: `Name it "${name}"`, name } } : {}),
    });
}

function checkViewports(run: CheckRun, screen: DesignNode, where: string): void {
  const fits = widthFits(screen);
  for (const viewport of viewports(devices())) {
    if (!viewport.size) continue;
    const broken = brokenLayers(screen, fitScreen(screen, viewport, run.countLines), fits);
    if (broken.length > 0) addFinding(run, "Viewports", "warning", `${where} does not fit ${viewport.label.toLowerCase()}: ${broken.join(", ")}`, screen.id);
  }
}

function checkFlow(run: CheckRun): void {
  const { root } = run.doc;
  for (const issue of readFlow(run.doc).issues) {
    const target = issue.nodeId ?? root.find((frame) => frame.type === "frame" && screenIdOf(frame) === issue.screen)?.id;
    addFinding(run, "Flow", issue.severity, issue.message, target);
  }
}
