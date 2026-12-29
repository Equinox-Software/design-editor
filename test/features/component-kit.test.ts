import { afterEach, beforeEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import type { ProjectInfo } from "../../src/api/projects.ts";
import type { ComponentId, Framework } from "../../src/core/components.ts";
import { createDoc, createNode } from "../../src/core/model.ts";
import { Editor } from "../../src/core/state.ts";

let window: Window;
beforeEach(() => {
  window = new Window({ url: "http://localhost/" });
  Object.assign(globalThis, { window, document: window.document, HTMLElement: window.HTMLElement, HTMLInputElement: window.HTMLInputElement });
});
afterEach(() => window.close());

const el = (): HTMLElement => document.createElement("div");

test("the kit follows the framework, finds by name and says what is not there", async () => {
  const { createComponentsView } = await import("../../src/features/components/component-view.ts");
  let framework: Framework = "mui";
  const added: ComponentId[] = [];
  const body = el();
  const draw = createComponentsView(new Editor(createDoc()), body, el(), {
    jump() {},
    insert() {},
    add: (id) => void added.push(id),
    framework: () => framework,
  });
  draw();
  const item = (id: string) => body.querySelector<HTMLElement>(`[data-component="${id}"]`);
  item("autocomplete")!.click();
  expect(added).toEqual(["autocomplete"]);
  expect(item("hero")).toBeNull();

  const search = body.querySelector<HTMLInputElement>(".kit-search")!;
  search.value = "stepper";
  search.dispatchEvent(new window.Event("input") as unknown as Event);
  expect([...body.querySelectorAll<HTMLElement>(".kit-item:not(.hidden)")].map((shown) => shown.dataset.component)).toEqual(["stepper"]);

  framework = "egui";
  draw();
  expect(item("autocomplete")).toBeNull();
  expect(item("window")).not.toBeNull();
  expect(body.querySelector(".kit-lacking")!.textContent).toContain("Stepper");
});

test("switching the framework warns about what the designs use and what the Library loses", async () => {
  const { confirmFrameworkChange } = await import("../../src/app/framework-switch.ts");
  Object.assign(window.HTMLDialogElement.prototype, {
    showModal() {},
    close(this: HTMLElement) {
      this.dispatchEvent(new window.Event("close") as unknown as Event);
    },
  });
  const editor = new Editor(createDoc());
  editor.doc.root.push(createNode("frame", { name: "Home", children: [createNode("frame", { name: "Steps to pay", component: "stepper" })] }));
  editor.file = { project: "shop", path: "a.slate", version: null, saved: null };
  const project = { name: "shop", framework: "mui", files: [{ path: "a.slate" }] } as unknown as ProjectInfo;

  const answer = confirmFrameworkChange(editor, project, "egui");
  await Bun.sleep(0);
  const dialog = document.querySelector("dialog")!;
  expect(dialog.querySelector(".framework-missing")!.textContent).toContain("Steps to pay");
  expect(dialog.querySelector(".framework-lost")!.textContent).toContain("Table");
  expect(dialog.querySelector(".framework-lost")!.textContent).not.toContain("Hero");
  dialog.querySelector<HTMLElement>(".primary-btn")!.click();
  expect(await answer).toBe(true);
});
