import { findNode, walkNodes } from "../../src/core/design/tree.ts";
import { beforeEach, describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import { describeLayers, layerPath, resolveMentions, tasksOf } from "../../src/core/flow/agent-tags.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { computeLayout } from "../../src/core/geometry/layout.ts";
import type { DesignDoc, DesignNode } from "../../src/core/design/model.ts";
import { Editor } from "../../src/core/editing/state.ts";
import { finishTask, listTasks } from "../../mcp/tasks.ts";

const SOURCE = `name "Shop"

frame "Home" 0 0 300 400 {
  source "app/HomePage.java"
  frame "Pay button" 20 40 200 40 {
    fill #4f6bf0
    link "Checkout"
    text "Pay" 0 10 200 20 {
      align center
    }
  }
}

frame "Checkout busy" 400 0 300 400 {
  screen "Checkout"
  state "busy"
}
`;

const named = (doc: DesignDoc, name: string): DesignNode => {
  let found: DesignNode | null = null;
  walkNodes(doc.root, (node) => void (node.name === name && (found ??= node)));
  if (!found) throw new Error(`no layer ${name}`);
  return found;
};

describe("mentions", () => {
  const doc = parseDesign(SOURCE);
  const button = named(doc, "Pay button").id;
  const checkout = named(doc, "Checkout busy").id;

  test("without one, an instruction is about every tagged layer", () => {
    expect(resolveMentions(doc, "radius 8", [button, checkout])).toMatchObject({ prompt: "radius 8", ids: [button, checkout], unknown: [] });
  });

  test("a mention narrows it down, colors stay", () => {
    expect(resolveMentions(doc, "fill @1 @accent", [button, checkout])).toMatchObject({ prompt: "fill @accent", ids: [button], unknown: [] });
  });

  test("a target is named by its screen and state", () => {
    expect(resolveMentions(doc, "link @1 to @2", [button, checkout])).toEqual({
      prompt: "link to Checkout state busy",
      named: 'link "Pay button" to "Checkout busy"',
      ids: [button],
      unknown: [],
    });
  });

  test("tells what is not tagged", () => {
    expect(resolveMentions(doc, "delete @3", [button]).unknown).toEqual(["@3"]);
  });
});

describe("tasks", () => {
  test("are saved with the design", () => {
    const doc = parseDesign(SOURCE);
    named(doc, "Pay button").task = 'Show a "busy" state\nand block the button';
    const again = parseDesign(serializeDesign(doc));
    expect(tasksOf(again)).toMatchObject([{ path: "Home › Pay button", text: 'Show a "busy" state\nand block the button' }]);
    expect(serializeDesign(again)).toBe(serializeDesign(doc));
  });

  test("on the main version stay out of its copies, on a part of a copy survive", () => {
    const editor = new Editor(
      parseDesign(`name "Parts"

frame "Card" 0 0 200 100 {
  master "Card"
  text "Title" 10 10 100 20 {
  }
}

frame "Copy" 300 0 200 100 {
  instance "Card"
}
`),
    );
    editor.update((doc) => {
      doc.root[0].children[0].task = "main";
    });
    expect(editor.doc.root[1].children[0].task).toBeUndefined();
    editor.update((doc) => {
      doc.root[1].children[0].task = "copy";
    });
    editor.update((doc) => {
      doc.root[0].children[0].fontSize = 30;
    });
    expect(editor.doc.root[1].children[0]).toMatchObject({ fontSize: 30, task: "copy" });
    expect(tasksOf(parseDesign(serializeDesign(editor.doc))).map((task) => task.text)).toEqual(["main", "copy"]);
  });

  test("describe the layer to an agent that cannot see it", () => {
    const doc = parseDesign(SOURCE);
    const { id } = named(doc, "Pay button");
    expect(layerPath(doc, id)).toBe("Home › Pay button");
    const text = describeLayers(doc, computeLayout(doc), [{ id, task: "Show a spinner" }], { file: "shop/home.slate" });
    for (const part of [
      "Design: Shop (shop/home.slate)",
      "## @1 Pay button",
      "Show a spinner",
      "200 × 40 at 20, 40 in the screen",
      "Component: button",
      "Leads to: Checkout",
      "Drawn from code: app/HomePage.java",
      'text "Pay" 0 10 200 20 {',
    ])
      expect(text).toContain(part);
    expect(text).not.toContain('name ""');
  });

  test("reach a coding agent over MCP", () => {
    const doc = parseDesign(SOURCE);
    const node = named(doc, "Pay button");
    expect(listTasks(doc)).toBe('No tasks in "Shop".');
    node.task = "Show a spinner";
    expect(listTasks(doc)).toContain(`@1 is #${node.id}`);
    expect(finishTask(doc, node.id)).toBe(`Removed the task from "Pay button" #${node.id}`);
    expect(node.task).toBeUndefined();
    expect(() => finishTask(doc, node.id)).toThrow(/has no task/);
  });
});

describe("the agent panel", () => {
  let editor: Editor;
  let panel: Document;
  let copied = "";
  let saves = (): boolean => true;
  const toasts: string[] = [];
  const $ = (id: string): HTMLElement => panel.getElementById(id) as HTMLElement;
  const send = (text: string, id = "send"): void => {
    ($("input") as HTMLTextAreaElement).value = text;
    if (id === "send") $("form").dispatchEvent(new (panel.defaultView as unknown as Window).Event("submit"));
    else $(id).click();
  };
  const press = (label: string): void =>
    ([...$("messages").querySelectorAll("button")].find((button) => button.textContent.startsWith(label)) as HTMLElement).click();

  beforeEach(async () => {
    const window = new Window();
    panel = window.document;
    (globalThis as unknown as { document: Document }).document = panel;
    panel.body.innerHTML = `<button id="toggle"></button><div id="panel" class="hidden"><select id="target"></select><button id="close"></button><div id="tasks"></div><div id="messages"></div><section id="history" class="hidden"></section>
      <form id="form"><div id="prompts"></div><div id="tags"></div><textarea id="input"></textarea><button id="pick" type="button"></button><span id="hint"></span><button id="task" type="button"></button></form></div>`;
    const { createAgentView } = await import("../../src/features/agent/agent-view.ts");
    editor = new Editor(parseDesign(SOURCE));
    toasts.length = 0;
    const get = <T extends HTMLElement>(id: string): T => $(id) as T;
    const view = createAgentView(
      editor,
      {
        panel: get("panel"),
        toggle: get("toggle"),
        target: get("target"),
        close: get("close"),
        tasks: get("tasks"),
        messages: get("messages"),
        history: get("history"),
        prompts: get("prompts"),
        form: get("form"),
        tags: get("tags"),
        input: get("input"),
        hint: get("hint"),
        pick: get("pick"),
        task: get("task"),
      },
      {
        toast: (message) => toasts.push(message),
        copy: (text) => (copied = text),
        jump: () => {},
        save: async () => saves(),
        refresh: async () => {},
        finished: () => {},
      },
    );
    editor.onChange(view.render);
    editor.select([named(editor.doc, "Pay button").id]);
    view.tagSelection();
  });

  test("tags the selection and acts on it, whatever is selected later", () => {
    expect($("tags").textContent).toContain("@1 Pay button");
    expect($("hint").textContent).toBe("Acts on the tagged layers");
    editor.select([named(editor.doc, "Checkout busy").id]);
    send("radius 9");
    expect(named(editor.doc, "Pay button").radius).not.toBe(9);
    press("Apply");
    expect(named(editor.doc, "Pay button").radius).toBe(9);
    expect(named(editor.doc, "Checkout busy").radius).not.toBe(9);
    expect(editor.tags).toEqual([]);
    expect($("messages").textContent).toContain("@1 Pay button");
  });

  test("discarded changes never reach the design", () => {
    const before = editor.docRevision;
    send("radius 9");
    press("Discard");
    expect($("messages").textContent).toContain("Discarded");
    expect(editor.docRevision).toBe(before);
  });

  test("hands an instruction to T3 Code once the design is saved", async () => {
    const requests: Array<{ path: string; body: Record<string, string> | null }> = [];
    const before = { fetch: globalThis.fetch, storage: globalThis.localStorage };
    const places = [{ place: "code", label: "shop-app", threads: [] }];
    Object.assign(globalThis, {
      localStorage: { getItem: () => null, setItem: () => {} },
      fetch: async (path: string, init?: RequestInit) => {
        requests.push({ path, body: init?.body ? JSON.parse(String(init.body)) : null });
        return Response.json(
          path === "api/agent"
            ? { t3: true }
            : init?.method === "POST"
              ? { id: "thread-one", title: "Pay", link: null, isWorking: true, isWaiting: false }
              : { places },
        );
      },
    });
    try {
      editor.file = { project: "shop", path: "home.slate", version: null, saved: null };
      editor.emit();
      await Bun.sleep(5);
      const target = $("target") as HTMLSelectElement;
      expect([...target.options].map((option) => option.value)).toEqual(["built-in", "new:code"]);
      target.value = "new:code";

      saves = () => false;
      send("Make @1 blue");
      await Bun.sleep(5);
      expect(requests.some(({ body }) => body)).toBe(false);
      expect(($("input") as HTMLTextAreaElement).value).toBe("Make @1 blue");

      saves = () => true;
      send("Make @1 blue");
      await Bun.sleep(5);
      const { body } = requests.at(-1)!;
      expect(body).toMatchObject({ project: "shop", path: "home.slate", place: "code", title: 'Make "Pay button" blue' });
      expect(body!.message).toContain("## @1 Pay button");
      expect(target.value).toBe("thread:thread-one");
      expect($("messages").textContent).toContain("Working on it in T3 Code");
      expect(named(editor.doc, "Pay button").fill).not.toBe("blue");
      expect(editor.tags).toEqual([]);
    } finally {
      Object.assign(globalThis, { fetch: before.fetch, localStorage: before.storage });
    }
  });

  test("leaves what it cannot do as a task", () => {
    send("Show a spinner while paying");
    expect(named(editor.doc, "Pay button").task).toBe("Show a spinner while paying");
    expect($("tasks").textContent).toContain("1 task for a coding agent");
    ($("tasks").querySelector(".btn-link") as HTMLElement).click();
    expect(copied).toContain("Show a spinner while paying");
    ([...$("tasks").querySelectorAll(".btn-link")].at(-1) as HTMLElement).click();
    expect(tasksOf(editor.doc)).toEqual([]);
    expect($("tasks").classList.contains("hidden")).toBe(true);
  });

  test("a task can be saved right away, also for something the agent knows", () => {
    send("delete", "task");
    expect(findNode(editor.doc.root, named(editor.doc, "Pay button").id)?.task).toBe("delete");
  });

  test("keeps the instruction when it mentions an unknown tag", () => {
    send("delete @4");
    expect(toasts).toEqual(["@4 is not tagged"]);
    expect(($("input") as HTMLTextAreaElement).value).toBe("delete @4");
  });

  test("a deleted layer loses its tag", () => {
    send("delete");
    press("Apply");
    editor.undo();
    editor.setTags([named(editor.doc, "Pay button").id]);
    editor.redo();
    expect(editor.tags).toEqual([]);
  });
});
