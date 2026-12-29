import { describe, expect, test } from "bun:test";
import { checkBudgets, DEFAULT_BUDGETS } from "../../scripts/perf-smoke.ts";

describe("real-browser performance budgets", () => {
  test("passes within budget and reports every exceeded metric", () => {
    const ok = { loadMs: 500, dragMedianMs: 16, dragMaxMs: 40, panelMedianMs: 25, panelMaxMs: 60 };
    expect(checkBudgets(ok, DEFAULT_BUDGETS)).toEqual([]);
    const failures = checkBudgets({ ...ok, loadMs: 9000, dragMaxMs: 400, panelMedianMs: 300 }, DEFAULT_BUDGETS);
    expect(failures.map((failure) => failure.metric)).toEqual(["loadMs", "dragMaxMs", "panelMedianMs"]);
  });
});
