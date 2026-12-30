// What the design checks find, and how it reads as text.

import type { BarrierRule } from "./accessibility.ts";
import type { CheckFix } from "./check-fix.ts";
import type { ColorPair } from "./contrast.ts";

export type CheckKind = "Contrast" | "Accessibility" | "Translations" | "Text" | "Layout" | "Targets" | "Viewports" | "Tokens" | "Flow" | "Libraries";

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
