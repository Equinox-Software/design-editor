import { describe, expect, test } from "bun:test";
import { UndoHistory } from "../../src/core/editing/undo-history.ts";

const at = (doc: string) => ({ doc, file: null });

/** A history that went from "a" over "b" to "c". */
function twoSteps(): UndoHistory {
  const history = new UndoHistory();
  history.remember(at("a"), "to b");
  history.remember(at("b"), "to c");
  return history;
}

describe("UndoHistory", () => {
  test("goes back and forth between the states", () => {
    const history = twoSteps();
    expect(history.goTo(0, at("c"))).toEqual(at("a"));
    expect([history.undoLabel, history.redoLabel]).toEqual([null, "to b"]);
    expect(history.goTo(2, at("a"))).toEqual(at("c"));
    expect([history.undoLabel, history.redoLabel]).toEqual(["to c", null]);
  });

  test("stays at the ends", () => {
    const history = twoSteps();
    expect(history.goTo(9, at("c"))).toEqual(at("c"));
    expect(history.goTo(-4, at("c"))).toEqual(at("a"));
    expect(history.index).toBe(0);
  });

  test("forgets what was undone when something else is done", () => {
    const history = twoSteps();
    history.goTo(1, at("c"));
    history.remember(at("b"), "to d");
    expect(history.items("Start").map(({ label, current }) => [label, current])).toEqual([
      ["Start", false],
      ["to b", false],
      ["to d", true],
    ]);
  });

  test("keeps a limited number of steps", () => {
    const history = new UndoHistory();
    for (let step = 0; step < 100; step += 1) history.remember(at(String(step)), `step ${step}`);
    expect(history).toHaveLength(80);
    expect(history.goTo(0, at("100"))).toEqual(at("20"));
  });
});
