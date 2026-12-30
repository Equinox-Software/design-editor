import { beforeEach, describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { Editor } from "../../src/core/editing/state.ts";
import { findNode } from "../../src/core/design/tree.ts";

const window = new Window({ url: "http://localhost:3000/" });
const doc = window.document;
Object.assign(globalThis, {
  window,
  document: doc,
  Event: window.Event,
  CustomEvent: window.CustomEvent,
  KeyboardEvent: window.KeyboardEvent,
  localStorage: window.localStorage,
});

const { createAgentView } = await import("../../src/features/agent/agent-view.ts");

function setup() {
  doc.body.innerHTML = `<button id="toggle"></button><div id="panel" class="hidden"><select id="target"></select><button id="close"></button><div id="tasks"></div><div id="messages"></div>
    <section id="history" class="hidden"></section>
    <form id="form"><div id="prompts"></div><div id="tags"></div><textarea id="input"></textarea><button id="pick" type="button"></button><span id="hint"></span><button id="task" type="button"></button></form></div>`;
  const byId = <T extends HTMLElement>(id: string): T => doc.getElementById(id) as T;
  const design = createDoc("Assist");
  const frame = createNode("frame", {
    id: "home",
    name: "Home",
    screen: { id: "Home" },
    w: 320,
    h: 480,
    fill: "#FFFFFF",
    children: [
      createNode("text", { id: "title", name: "Text", x: 20, y: 20, w: 160, h: 28, text: "Low contrast", fontSize: 16, textColor: "#DDDDDD" }),
      createNode("rect", { id: "box", name: "Rectangle 1", x: 20, y: 80, w: 80, h: 40 }),
    ],
  });
  design.root.push(frame);
  const editor = new Editor(design);
  const jumps: string[] = [];
  const toasts: string[] = [];
  const view = createAgentView(
    editor,
    {
      panel: byId("panel"),
      toggle: byId("toggle"),
      target: byId("target"),
      close: byId("close"),
      tasks: byId("tasks"),
      messages: byId("messages"),
      form: byId("form"),
      tags: byId("tags"),
      input: byId("input"),
      hint: byId("hint"),
      pick: byId("pick"),
      task: byId("task"),
      history: byId("history"),
      prompts: byId("prompts"),
    },
    {
      toast: (message) => toasts.push(message),
      copy: () => {},
      jump: (id) => jumps.push(id),
      save: async () => true,
      refresh: async () => {},
      finished: () => {},
    },
  );
  editor.onChange(view.render);
  view.open();
  return { editor, view, doc, jumps, toasts, byId };
}

beforeEach(() => {
  window.localStorage.clear();
});

describe("agent starter prompts, per-change choices and task history", () => {
  test("a starter prompt previews changes with accept/reject controls and records history", () => {
    const { editor, byId, jumps, toasts } = setup();
    const prompts = [...byId("prompts").querySelectorAll<HTMLButtonElement>(".starter-prompt")];
    expect(prompts.map((button) => button.textContent)).toEqual([
      "Make this screen responsive",
      "Fix contrast issues",
      "Rename layers meaningfully",
      "Create a matching empty state",
    ]);
    prompts[2].click();
    const messages = byId("messages");
    expect(messages.textContent).toContain("rename layers meaningfully");
    const rows = [...messages.querySelectorAll<HTMLElement>(".diff-row")];
    expect(rows).toHaveLength(2);
    expect(rows[0].querySelectorAll(".diff-choice")).toHaveLength(2);
    rows[0].querySelector<HTMLButtonElement>(".diff-choice.reject")!.click();
    const updatedRows = [...messages.querySelectorAll<HTMLElement>(".diff-row")];
    expect(updatedRows[0].classList.contains("rejected")).toBe(true);
    expect(updatedRows[1].classList.contains("accepted")).toBe(true);
    const apply = [...messages.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.startsWith("Apply"))!;
    expect(apply.textContent).toBe("Apply 1 of 2");
    apply.click();
    expect(findNode(editor.doc.root, "title")!.name).toBe("Text");
    expect(findNode(editor.doc.root, "box")!.name).toBe("Box");

    const history = byId("history");
    expect(history.classList.contains("hidden")).toBe(false);
    const item = history.querySelector<HTMLElement>(".agent-history-item")!;
    expect(item.querySelector(".agent-history-title")?.textContent).toBe("rename layers meaningfully");
    expect(item.querySelector(".agent-history-summary")?.textContent).toContain("Box");
    item.querySelector<HTMLButtonElement>(".agent-history-actions .btn-outline")!.click();
    expect(editor.selectedIds()).toEqual(["box"]);
    expect(jumps).toEqual(["box"]);

    const undo = [...item.querySelectorAll<HTMLButtonElement>(".agent-history-actions .btn-outline")].find(
      (button) => button.getAttribute("aria-label") === "Undo",
    )!;
    undo.click();
    expect(findNode(editor.doc.root, "box")!.name).toBe("Rectangle 1");
    expect(history.querySelector(".agent-history-item")?.classList.contains("reverted")).toBe(true);
    expect(toasts.join(" ")).toContain("Undid");
  });

  test("saved tasks appear in the task history and can be undone", () => {
    const { editor, byId } = setup();
    editor.select(["box"]);
    byId<HTMLTextAreaElement>("input").value = "Make this box interactive";
    byId("task").click();
    const item = byId("history").querySelector<HTMLElement>(".agent-history-item")!;
    expect(item.querySelector(".agent-history-title")?.textContent).toBe("Make this box interactive");
    expect(item.querySelector(".agent-history-meta")?.textContent).toContain("Task saved");
    expect(findNode(editor.doc.root, "box")!.task).toBe("Make this box interactive");
    const undo = [...item.querySelectorAll<HTMLButtonElement>(".agent-history-actions .btn-outline")].find(
      (button) => button.getAttribute("aria-label") === "Undo",
    )!;
    undo.click();
    expect(findNode(editor.doc.root, "box")!.task).toBeUndefined();
  });
});
