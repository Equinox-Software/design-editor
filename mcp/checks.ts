// The tool that runs the design checks.

import { designChecks } from "../src/core/checks/checks.ts";
import { type CheckFinding, countText, findingLines, formatChecks, summarizeChecks } from "../src/core/checks/findings.ts";
import type { DesignDoc } from "../src/core/design/model.ts";
import { screenIdOf } from "../src/core/flow/screens.ts";
import { isShort, thatFit } from "./answer-size.ts";
import { loadDesign } from "./design-source.ts";
import { isIn, layersIn, type Scope, SCOPE_INPUT, scopeOf } from "./scope.ts";
import { DESIGN_INPUT, type Tool } from "./tool.ts";

const KINDS = ["Contrast", "Accessibility", "Translations", "Text", "Layout", "Targets", "Viewports", "Tokens", "Flow", "Libraries"];
const HINT = "Ask for less with `screen`, `under` or `kind`.";
const MOST_SCREENS = 100;

interface ScreenCount {
  screen: string;
  errors: number;
  warnings: number;
}

function findingsIn(doc: DesignDoc, scope: Scope): CheckFinding[] {
  const layers = scope.screen || scope.under ? layersIn(doc, scope) : null;
  return designChecks(doc).filter(
    ({ kind, nodeId }) => (!scope.kind || kind === scope.kind) && (!layers || (nodeId !== undefined && layers.some(({ id }) => isIn(nodeId, id)))),
  );
}

/** The findings of each screen, most errors first. */
function countByScreen(doc: DesignDoc, findings: readonly CheckFinding[]): ScreenCount[] {
  const names = new Map(doc.root.map((root) => [root.id, root.type === "frame" ? screenIdOf(root) : "Canvas"]));
  const byScreen = new Map<string, CheckFinding[]>();
  for (const finding of findings) {
    const screen = names.get(finding.nodeId?.split(".")[0] ?? "") ?? "Whole design";
    byScreen.set(screen, [...(byScreen.get(screen) ?? []), finding]);
  }
  return [...byScreen].map(([screen, own]) => ({ screen, ...summarizeChecks(own) })).sort((a, b) => b.errors - a.errors || b.warnings - a.warnings);
}

function reportChecks(doc: DesignDoc, scope: Scope, isJson: boolean): string {
  const findings = findingsIn(doc, scope);
  const whole = formatChecks(findings, { json: isJson, ids: true });
  // Lines of JSON say little about how much there is to read.
  if (isShort(isJson ? [whole] : whole.split("\n"))) return whole;
  const counts = countByScreen(doc, findings);
  const screens = counts.slice(0, MOST_SCREENS);
  if (isJson) {
    const around = { ...summarizeChecks(findings), screens, hint: HINT };
    const shown = thatFit(findings, (finding) => JSON.stringify(finding), [JSON.stringify(around)]);
    return JSON.stringify({ ...around, findings: shown });
  }
  const head = [
    countText(findings),
    "By screen:",
    ...screens.map(({ screen, errors, warnings }) => `- ${screen}: ${errors} errors, ${warnings} warnings`),
    ...(counts.length > screens.length ? [`- … ${counts.length - screens.length} more screens`] : []),
  ];
  const write = (finding: CheckFinding): string => findingLines(finding, true).join("\n");
  const shown = thatFit(findings, write, [...head, "", `The first ${findings.length} of ${findings.length}, errors first. ${HINT}`]);
  return [...head, "", `The first ${shown.length} of ${findings.length}, errors first. ${HINT}`, ...shown.map(write)].join("\n");
}

export const checksRun: Tool = {
  name: "checks_run",
  description:
    "Run the design checks: contrast, accessibility, cut-off text, small targets, layouts on other devices, missing tokens and translations, flow, libraries.",
  inputSchema: {
    type: "object",
    properties: {
      ...DESIGN_INPUT,
      ...SCOPE_INPUT,
      kind: { type: "string", enum: KINDS },
      format: { type: "string", enum: ["text", "json"] },
    },
  },
  run: async (args) => reportChecks(await loadDesign(args), scopeOf(args), args.format === "json"),
};
