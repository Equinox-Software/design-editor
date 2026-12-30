import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { parseDesign } from "../../src/core/format/parse.ts";
import { Editor } from "../../src/core/state.ts";

const DESIGN = `name "Shop"
requirement "R-1" title "Pay by card" under "Checkout"
requirement "R-2" title "Leave a review"
frame "Cart" 0 0 320 480 {
  tracks "R-1"
}
`;

let window: Window;
let editor: Editor;
beforeEach(() => {
  window = new Window({ url: "http://localhost/" });
  const names = ["HTMLElement", "HTMLInputElement", "HTMLTextAreaElement", "Option", "Event"] as const;
  Object.assign(globalThis, { window, document: window.document, ...Object.fromEntries(names.map((name) => [name, window[name]])) });
  editor = new Editor(parseDesign(DESIGN));
});
afterEach(() => window.close());

const send = (target: Element, event: InstanceType<typeof window.Event>): void => void target.dispatchEvent(event as unknown as Event);
const type = (field: HTMLInputElement, value: string): void => {
  field.value = value;
  send(field, new window.Event("input"));
};
const press = (field: Element, key: string): void => send(field, new window.KeyboardEvent("keydown", { key, bubbles: true }));

describe("the search for requirements in the inspector", () => {
  const field = async (): Promise<{ box: HTMLElement; input: HTMLInputElement; options: () => string[] }> => {
    const { trackingField } = await import("../../src/features/inspector/tracking-field.ts");
    const box = trackingField(editor, [editor.doc.root[0].id]);
    document.body.append(box);
    return { box, input: box.querySelector("input")!, options: () => [...box.querySelectorAll('[role="option"]')].map((option) => option.textContent!) };
  };

  test("offers what is not linked yet and links with the keyboard", async () => {
    const { box, input, options } = await field();
    input.click();
    expect(options()).toEqual(["R-2Leave a review"]);
    press(input, "Enter");
    expect(editor.doc.root[0].tracks).toEqual(["R-1", "R-2"]);
    expect([...box.querySelectorAll(".agent-tag-name")].map((chip) => chip.textContent)).toEqual(["R-1 Pay by card", "R-2 Leave a review"]);
  });

  test("typed text becomes a new requirement, and a key of Jira a link", async () => {
    const { input, options } = await field();
    type(input, "Pay later");
    expect(options()).toEqual(["NewPay later"]);
    press(input, "Enter");
    expect(editor.doc.requirements!.at(-1)).toEqual({ id: "R-3", title: "Pay later" });
    type(input, "SHOP-12");
    expect(options()).toEqual(["SHOP-12Link this key"]);
    press(input, "Enter");
    expect(editor.doc.root[0].tracks).toEqual(["R-1", "R-3", "SHOP-12"]);
  });
});

test("the tab writes, changes and links requirements without Jira", async () => {
  const { createTrackingView } = await import("../../src/features/tracking/tracking-view.ts");
  const container = document.createElement("div");
  document.body.append(container);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (() => Promise.reject(new Error("No server"))) as unknown as typeof fetch;
  try {
    const linked: string[] = [];
    const none = (): void => {};
    const view = createTrackingView(editor, container, {
      toast: none,
      jump: none,
      play: none,
      record: none,
      connectionChanged: none,
      linkOnCanvas: (ref) => void linked.push(ref),
    });
    view.show();
    await Bun.sleep(0);
    expect([...container.querySelectorAll(".track-count")].map((count) => count.textContent)).toEqual(["1 / 1", "0 / 1"]);

    const line = container.querySelector<HTMLInputElement>(".track-compose input")!;
    line.value = "Pay later";
    send(container.querySelector("form.track-compose")!, new window.Event("submit", { cancelable: true }));
    expect(editor.doc.requirements!.at(-1)!.title).toBe("Pay later");
    expect(line.value).toBe("");
    expect(container.contains(line)).toBe(true);

    const title = container.querySelector<HTMLInputElement>('[aria-label="Title of R-2"]')!;
    title.value = "Rate a product";
    send(title, new window.Event("change"));
    expect(editor.doc.requirements![1].title).toBe("Rate a product");
    [...container.querySelectorAll<HTMLElement>(".track-item")]
      .find((row) => row.contains(title))!
      .querySelector<HTMLElement>(".btn-link")!
      .click();
    expect(linked).toEqual(["R-2"]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
