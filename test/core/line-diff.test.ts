import { describe, expect, test } from "bun:test";
import { compareFindings } from "../../src/core/checks/compare-findings.ts";
import type { CheckFinding } from "../../src/core/checks/findings.ts";
import { changedLines } from "../../src/shared/line-diff.ts";

const show = (before: string, after: string): string[] => changedLines(before, after).map(({ sign, line, text }) => `${sign}${line} ${text}`);

describe("changedLines", () => {
  test("names removed lines before the ones that replace them", () => {
    expect(show("a\nb\nc", "a\nx\nc")).toEqual(["-2 b", "+2 x"]);
    expect(show("a\nb\nc\nd\ne", "a\nc\nd\ny\ne")).toEqual(["-2 b", "+4 y"]);
    expect(show("a", "a")).toEqual([]);
    expect(show("a\na\na", "a\na")).toEqual(["-3 a"]);
  });

  test("replaces a very large part as a whole", () => {
    const lines = (prefix: string): string => Array.from({ length: 2_500 }, (_, index) => `${prefix}${index}`).join("\n");
    const changes = changedLines(lines("a"), lines("b"));
    expect(changes).toHaveLength(5_000);
    expect(changes[2_500]).toEqual({ sign: "+", line: 1, text: "b0" });
  });
});

describe("compareFindings", () => {
  const small = (layer: string, more: Partial<CheckFinding> = {}): CheckFinding => ({
    kind: "Text",
    severity: "warning",
    rule: "text-small",
    message: `Home: "${layer}" is set in 9px`,
    screen: "Home",
    layer,
    ...more,
  });

  test("ignores moved ids, lines and measures, and counts equal ones", () => {
    const line = (at: number): CheckFinding => ({ kind: "Layout", severity: "warning", message: `"Card", line ${at} has no effect: "fil" is no property` });
    expect(compareFindings([small("A", { nodeId: "0" }), line(4)], [line(9), small("A", { nodeId: "3", message: "other" })])).toEqual({
      added: [],
      solved: [],
    });
    expect(compareFindings([small("A")], [small("A"), small("A"), small("B")]).added.map(({ layer }) => layer)).toEqual(["A", "B"]);
    expect(compareFindings([small("A"), small("B")], [small("B")]).solved.map(({ layer }) => layer)).toEqual(["A"]);
    expect(compareFindings([small("A")], [small("A", { severity: "error" })]).added).toHaveLength(1);
  });
});
