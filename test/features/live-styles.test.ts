import { beforeEach, describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import type { StylePanel, StylePanelElements } from "../../src/features/live/live-styles.ts";
import type { LiveElementInfo, LiveOverride } from "../../src/shared/live-protocol.ts";

const window = new Window();
Object.assign(globalThis, { window, document: window.document });
const { createStylePanel } = await import("../../src/features/live/live-styles.ts");

const BUTTON: LiveElementInfo = { tag: "button", id: "buy", classes: ["primary"], text: "Buy", selector: "#buy", rect: { x: 0, y: 0, w: 99.6, h: 40 } };
const RED: LiveOverride = { selector: "#buy", prop: "color", value: "#ff0000" };
const ELSEWHERE: LiveOverride = { selector: "body", prop: "width", value: "10px" };

let elements: StylePanelElements;
let sent: string[];
let panel: StylePanel;

beforeEach(() => {
  const [selection, controls, overrides] = [0, 1, 2].map(() => document.body.appendChild(document.createElement("div")));
  elements = { selection, controls, overrides, copyCss: document.createElement("button"), resetAll: document.createElement("button") };
  sent = [];
  panel = createStylePanel(elements, {
    apply: (prop, value) => void sent.push(`${prop}: ${value}`),
    clear: (prop, selector) => void sent.push(`clear ${prop} of ${selector}`),
  });
});

const row = (prop: string): HTMLElement => elements.controls.querySelector<HTMLElement>(`[data-prop="${prop}"]`)!;
const field = (prop: string): HTMLInputElement => row(prop).querySelector<HTMLInputElement>("input[type=text]")!;
const swatch = (prop: string): HTMLInputElement => row(prop).querySelector<HTMLInputElement>("input[type=color]")!;
const clearOf = (prop: string): HTMLButtonElement => row(prop).querySelector<HTMLButtonElement>(".live-clear")!;
function type(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new window.Event("input"));
}

describe("styles of a picked element", () => {
  test("a field shows what the page uses, and holds only what was changed", () => {
    panel.select(BUTTON, { color: "rgb(0, 128, 0)", width: "99.6px" }, []);
    expect(elements.selection.textContent).toContain("<button#buy.primary>");
    expect(elements.selection.textContent).toContain("100 × 40");
    expect([field("width").placeholder, field("width").value]).toEqual(["99.6px", ""]);
    expect(swatch("color").value).toBe("#008000");
  });

  test("typing and picking a color are sent to the page", () => {
    panel.select(BUTTON, {}, []);
    type(field("width"), "50%");
    type(swatch("color"), "#123456");
    expect(sent).toEqual(["width: 50%", "color: #123456"]);
    expect(field("color").value).toBe("#123456");
  });

  test("any other property can be set, but not one without a name", () => {
    panel.select(BUTTON, {}, []);
    const form = elements.controls.querySelector("form")!;
    const [prop, value] = form.querySelectorAll("input");
    const submit = (): void => void form.dispatchEvent(new window.Event("submit", { cancelable: true }));
    submit();
    prop.value = " outline ";
    value.value = "1px solid";
    submit();
    expect(sent).toEqual(["outline: 1px solid"]);
    expect([prop.value, value.value]).toEqual(["", ""]);
  });

  test("only a change of this element can be cleared at its field", () => {
    panel.select(BUTTON, {}, [RED, ELSEWHERE]);
    expect([field("color").value, field("width").value]).toEqual(["#ff0000", ""]);
    expect([clearOf("color"), clearOf("width")].map((clear) => clear.classList.contains("hidden"))).toEqual([false, true]);
    clearOf("color").click();
    expect(sent).toEqual(["clear color of #buy"]);
    panel.update([ELSEWHERE]);
    expect([field("color").value, clearOf("color").classList.contains("hidden")]).toEqual(["", true]);
  });

  test("a field that is being typed in is not overwritten by the answer of the page", () => {
    panel.select(BUTTON, {}, []);
    field("width").focus();
    type(field("width"), "50");
    panel.update([{ selector: "#buy", prop: "width", value: "5" }]);
    expect(field("width").value).toBe("50");
  });
});

describe("list of all changes", () => {
  const isLocked = (): boolean[] => [elements.copyCss.disabled, elements.resetAll.disabled];

  test("stands by element, each with its own way back", () => {
    panel.select(null, {}, [RED, ELSEWHERE, { ...RED, prop: "width", value: "1px" }]);
    const groups = [...elements.overrides.querySelectorAll(".live-override-group")];
    expect(groups.map((group) => group.querySelector("code")!.textContent)).toEqual(["#buy", "body"]);
    expect([...groups[0].querySelectorAll(".live-override span")].map((line) => line.textContent)).toEqual(["color: #ff0000", "width: 1px"]);
    groups[1].querySelector("button")!.click();
    expect(sent).toEqual(["clear width of body"]);
    expect(isLocked()).toEqual([false, false]);
  });

  test("offers nothing to copy or to reset without changes", () => {
    panel.select(BUTTON, {}, []);
    expect(isLocked()).toEqual([true, true]);
    panel.update([RED]);
    expect(isLocked()).toEqual([false, false]);
    panel.clear();
    expect(isLocked()).toEqual([true, true]);
    expect(panel.overrides).toEqual([]);
    expect(elements.controls.children).toHaveLength(0);
  });
});
