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

const counted = (count: number, what: string): string => `${count} ${what}${count === 1 ? "" : "s"}`;

export function countText(findings: readonly CheckFinding[]): string {
  const { errors, warnings } = summarizeChecks(findings);
  return `${counted(errors, "error")}, ${counted(warnings, "warning")}`;
}

/** A finding and how to fix it, as lines of text. */
export function findingLines({ severity, kind, message, nodeId, fix }: CheckFinding, withId = false): string[] {
  const line = `${severity.toUpperCase()} [${kind}] ${message}${withId && nodeId ? ` (${nodeId})` : ""}`;
  return fix ? [line, `  Fix: ${fix.label}`] : [line];
}

/** Readable text (or JSON) report of design checks, shared by the CLI and MCP. */
export function formatChecks(findings: readonly CheckFinding[], options: { json?: boolean; ids?: boolean } = {}): string {
  if (options.json) return JSON.stringify(findings, null, 2);
  const lines = findings.length === 0 ? ["No problems found."] : findings.flatMap((finding) => findingLines(finding, options.ids));
  return [countText(findings), ...lines].join("\n");
}
