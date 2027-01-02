// Which findings came with a change of a design, and which it solved.

import type { DesignDoc, DesignNode } from "../design/model.ts";
import type { Comparison } from "../editing/compare.ts";
import { designChecks } from "./checks.ts";
import type { CheckFinding } from "./findings.ts";

/** The same for a finding when only ids, line numbers and measured values moved. */
function keyOf({ kind, severity, rule, message, screen, layer }: CheckFinding): string {
  const place = rule ? `${rule}|${screen ?? ""}|${layer ?? ""}` : message.replace(/, line \d+ /, " ");
  return `${severity}|${kind}|${place}`;
}

/** Findings of `list` that have no partner in `others`. */
function without(list: readonly CheckFinding[], others: readonly CheckFinding[]): CheckFinding[] {
  const partners = new Map<string, number>();
  for (const finding of others) partners.set(keyOf(finding), (partners.get(keyOf(finding)) ?? 0) + 1);
  return list.filter((finding) => {
    const left = partners.get(keyOf(finding)) ?? 0;
    partners.set(keyOf(finding), left - 1);
    return left <= 0;
  });
}

export interface FindingChanges {
  added: CheckFinding[];
  solved: CheckFinding[];
}

/** What a change of a design did to its findings. Screens that are the same in both are not checked again. */
export function findingChanges(before: DesignDoc, after: DesignDoc, { screens, tokens }: Comparison): FindingChanges {
  const touched = screens.filter(({ kind }) => kind !== "same");
  const isNode = (node: DesignNode | null): node is DesignNode => node !== null;
  const check = (doc: DesignDoc, own: Array<DesignNode | null>): CheckFinding[] =>
    designChecks(doc, undefined, undefined, tokens.length > 0 ? doc.root : own.filter(isNode));
  return compareFindings(
    check(
      before,
      touched.map((screen) => screen.before),
    ),
    check(
      after,
      touched.map((screen) => screen.after),
    ),
  );
}

export const compareFindings = (before: readonly CheckFinding[], after: readonly CheckFinding[]): FindingChanges => ({
  added: without(after, before),
  solved: without(before, after),
});
