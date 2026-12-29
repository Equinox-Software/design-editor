import { describe, expect, test } from "bun:test";
import { TextHistory } from "../../src/features/code/text-history.ts";

const at = (text: string) => ({ text, start: text.length, end: text.length });

describe("the history of a code field", () => {
  test("undoes letters typed in one go together", () => {
    const history = new TextHistory("");
    for (const text of ["a", "ab", "abc"]) history.remember(at(text), true);
    expect(history.undo()?.text).toBe("");
    expect(history.undo()).toBeNull();
    expect(history.redo()?.text).toBe("abc");
  });

  test("keeps an edit apart from the typing around it", () => {
    const history = new TextHistory("");
    history.remember(at("a"), true);
    history.remember(at("a()"), false);
    history.remember(at("a()b"), true);
    expect([history.undo()?.text, history.undo()?.text, history.undo()?.text]).toEqual(["a()", "a", ""]);
  });

  test("puts the caret back and forgets what was undone after a new edit", () => {
    const history = new TextHistory("one");
    history.moveCaret({ start: 1, end: 2 });
    history.remember(at("two"), false);
    expect(history.undo()).toEqual({ text: "one", start: 1, end: 2 });
    history.remember(at("three"), false);
    expect(history.canRedo).toBe(false);
  });

  test("drops the oldest steps", () => {
    const history = new TextHistory("0");
    for (let step = 1; step <= 400; step += 1) history.remember(at(String(step)), false);
    let oldest = "";
    while (history.canUndo) oldest = history.undo()!.text;
    expect(oldest).toBe("100");
  });
});
