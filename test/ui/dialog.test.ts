import { beforeEach, describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { ask, askName, createDialog } from "../../src/ui/dialog.ts";

const window = new Window();
Object.assign(globalThis, { document: window.document, window, Event: window.Event });
const page = window.document as unknown as Document;

beforeEach(() => page.body.replaceChildren());

const open = (): HTMLDialogElement => page.querySelector("dialog")!;
const cross = (): HTMLButtonElement => open().querySelector(".dialog-close")!;
const send = (target: Element, type: string): void =>
  void target.dispatchEvent(new window.Event(type, { bubbles: true, cancelable: true }) as unknown as Event);
const clickBeside = (): void => {
  send(open(), "pointerdown");
  send(open(), "click");
};

describe("the frame of dialogs", () => {
  test("has its title and the X in the head, and only actions in the footer", () => {
    void ask("Delete it?", "It is gone then.", [{ id: "delete", label: "Delete", kind: "danger" }]);
    expect(page.getElementById(open().getAttribute("aria-labelledby")!)!.textContent).toBe("Delete it?");
    expect(cross().closest("header")).not.toBeNull();
    expect(cross().getAttribute("aria-label")).toBe("Close");
    expect([...open().querySelectorAll("footer button")].map((entry) => entry.textContent)).toEqual(["Delete"]);
  });

  test("the X, Escape and a click beside it close it without an answer, once", async () => {
    for (const leave of [() => cross().click(), () => send(open(), "cancel"), clickBeside]) {
      let answers = 0;
      const answer = ask("Go?", "", [{ id: "go", label: "Go", kind: "primary" }]).finally(() => (answers += 1));
      leave();
      expect(await answer).toBeNull();
      expect(answers).toBe(1);
      expect(open()).toBeNull();
    }
  });

  test("a click beside it does not throw away what was typed", () => {
    void askName("Rename", "Name", "old", "Rename");
    send(open().querySelector("input")!, "input");
    clickBeside();
    expect(open()).not.toBeNull();
    expect(cross().classList.contains("nudge")).toBe(true);
    cross().click();
    expect(open()).toBeNull();
  });

  test("a text selection that ends beside it does not close it", () => {
    void askName("Rename", "Name", "old", "Rename");
    send(open().querySelector("input")!, "pointerdown");
    send(open(), "click");
    expect(open()).not.toBeNull();
  });

  test("the file picker inside of it can be cancelled", () => {
    const dialog = createDialog({ title: "Import" });
    const input = page.createElement("input");
    dialog.body.append(input);
    dialog.open();
    send(input, "cancel");
    expect(open()).not.toBeNull();
  });

  test("stays open while it is locked", () => {
    const dialog = createDialog({ title: "Create" });
    dialog.open();
    dialog.setLocked(true);
    clickBeside();
    send(open(), "cancel");
    expect(cross().disabled).toBe(true);
    expect(open()).not.toBeNull();
    dialog.close();
    expect(open()).toBeNull();
  });

  test("the focus starts on a field, else on the main action, and never on a dangerous one", () => {
    void askName("Rename", "Name", "old", "Rename");
    expect(page.activeElement?.tagName).toBe("INPUT");
    cross().click();
    void ask("Save?", "", [{ id: "save", label: "Save", kind: "primary" }]);
    expect(page.activeElement?.textContent).toBe("Save");
    cross().click();
    void ask("Delete?", "", [{ id: "delete", label: "Delete", kind: "danger" }]);
    expect(page.activeElement).toBe(cross());
  });

  test("can be opened again after it was closed", () => {
    let closed = 0;
    const dialog = createDialog({ title: "Compare", onClose: () => (closed += 1) });
    dialog.open();
    dialog.close();
    dialog.open();
    expect(open()).not.toBeNull();
    dialog.close();
    expect(closed).toBe(2);
  });

  test("asking for a name says what is wrong with it", async () => {
    const answer = askName("Rename", "Name", "", "Rename", (name) => (name === "taken" ? "That name is taken" : null));
    const input = open().querySelector("input")!;
    const submit = (): void => send(open().querySelector("form")!, "submit");
    submit();
    expect(input.validationMessage).toBe("Name is missing");
    input.value = "taken";
    submit();
    expect(input.validationMessage).toBe("That name is taken");
    input.value = " fresh ";
    submit();
    expect(await answer).toBe("fresh");
  });
});
