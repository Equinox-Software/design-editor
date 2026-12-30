import { describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { icons } from "../../src/core/icons/icons.ts";
import { join } from "node:path";
import { Editor } from "../../src/core/editing/state.ts";
import { parseIconSet } from "../../src/core/icons/icon-set.ts";
import type { CheckFinding, CheckKind } from "../../src/core/checks/findings.ts";

// panels.ts builds real elements - give it a DOM without a browser.
function setupDom(): Document {
  const window = new Window();
  (globalThis as unknown as { document: Document; window: unknown }).document = window.document;
  (globalThis as unknown as { window: unknown }).window = window;
  // Code under test builds events with the global constructor; happy-dom only
  // dispatches its own Event class.
  (globalThis as unknown as { CustomEvent: unknown }).CustomEvent = window.CustomEvent;
  return window.document;
}
const doc = setupDom();
const materialIcons = parseIconSet(
  new TextDecoder().decode(Bun.gunzipSync(await Bun.file(join(import.meta.dir, "../..", "data", "icons-ic.json.gz")).bytes())),
);
icons.useSet(materialIcons);
const { renderChecks } = await import("../../src/features/checks/checks-panel.ts");
const { renderComments } = await import("../../src/features/comments/comments.ts");
const { renderInspector } = await import("../../src/features/inspector/inspector.ts");
const { renderLayers } = await import("../../src/features/layers/layers.ts");
const { renderOverview } = await import("../../src/features/overview/overview.ts");
const { renderScreens } = await import("../../src/features/screens/screens.ts");
const { renderTokens } = await import("../../src/features/tokens/tokens.ts");

function makeEditor(): Editor {
  const design = createDoc("panels");
  design.tokens = { ink: "#111111", paper: "#ffffff" };
  const frame = createNode("frame", { name: "Frame", w: 100, h: 100 });
  frame.children.push(createNode("text", { name: "Label", text: "a", w: 10, h: 10 }));
  design.root.push(frame);
  return new Editor(design);
}

const div = (): HTMLElement => doc.createElement("div");

describe("panel caching", () => {
  test("layers skips unchanged state and rebuilds after a document change", () => {
    const editor = makeEditor();
    const container = div();
    renderLayers(editor, container);
    const row = container.querySelector(".layer-row");

    renderLayers(editor, container);
    expect(container.querySelector(".layer-row")).toBe(row);

    editor.update((design) => {
      design.root[0].name = "Renamed";
    });
    renderLayers(editor, container);
    expect(container.querySelector(".layer-row")).not.toBe(row);
  });

  test("layers rebuilds when the selection changes", () => {
    const editor = makeEditor();
    const container = div();
    const frame = editor.doc.root[0];
    renderLayers(editor, container);
    expect(container.querySelector(`[data-id="${frame.id}"]`)?.classList.contains("selected")).toBe(false);

    editor.select([frame.id]);
    renderLayers(editor, container);
    expect(container.querySelector(`[data-id="${frame.id}"]`)?.classList.contains("selected")).toBe(true);
  });

  test("the inspector caches per selection and document revision", () => {
    const editor = makeEditor();
    const container = div();
    editor.select([editor.doc.root[0].children[0].id]);
    renderInspector(editor, container);
    const title = container.querySelector(".insp-title");

    renderInspector(editor, container);
    expect(container.querySelector(".insp-title")).toBe(title);

    editor.select([editor.doc.root[0].id]);
    renderInspector(editor, container);
    expect(container.querySelector(".insp-title")).not.toBe(title);
  });

  test("tokens rebuilds only after a token change", () => {
    const editor = makeEditor();
    const container = div();
    renderTokens(editor, container);
    const row = container.querySelector(".token-row");

    renderTokens(editor, container);
    expect(container.querySelector(".token-row")).toBe(row);

    editor.update((design) => {
      design.tokens.ink = "#222222";
    });
    renderTokens(editor, container);
    expect(container.querySelector(".token-row")).not.toBe(row);
  });

  test("a large layer tree renders only a window around the scroll position", () => {
    const design = createDoc("huge");
    const frame = createNode("frame", { name: "Frame", w: 100, h: 100 });
    for (let index = 0; index < 400; index += 1) frame.children.push(createNode("rect", { name: `Child ${index}`, w: 10, h: 10 }));
    design.root.push(frame);
    const editor = new Editor(design);
    const container = div();
    renderLayers(editor, container);
    const firstWindow = [...container.querySelectorAll<HTMLElement>(".layer-row")];
    expect(firstWindow.length).toBeGreaterThan(10);
    expect(firstWindow.length).toBeLessThan(80);
    expect(container.querySelector(".layer-spacer")).not.toBeNull();
    expect(firstWindow[0].dataset.id).toBe(frame.id);

    container.scrollTop = 27 * 300;
    renderLayers(editor, container);
    const secondWindow = [...container.querySelectorAll<HTMLElement>(".layer-row")];
    expect(secondWindow.length).toBeGreaterThan(10);
    expect(secondWindow.length).toBeLessThan(80);
    expect(secondWindow.some((row) => row.dataset.id === firstWindow.at(-1)!.dataset.id)).toBe(false);
    const spacers = [...container.querySelectorAll<HTMLElement>(".layer-spacer")];
    expect(spacers).toHaveLength(2);
    expect(Number.parseInt(spacers[0].style.height, 10)).toBeGreaterThan(0);
    expect(Number.parseInt(spacers[1].style.height, 10)).toBeGreaterThan(0);
  });

  test("overview reuses identical content across revisions and jumps from chips", () => {
    const design = createDoc("overview-cache");
    design.tokens = { ink: "#111111" };
    const frame = createNode("frame", { name: "Frame", w: 100, h: 100, fill: "@ink" });
    frame.children.push(createNode("text", { name: "Label", text: "a", w: 10, h: 10 }));
    design.root.push(frame);
    const editor = new Editor(design);
    const container = div();
    const jumps: string[] = [];
    renderOverview(editor, container, (id) => jumps.push(id));
    expect(container.querySelectorAll(".usage-chip").length).toBeGreaterThan(0);
    const columns = container.querySelector(".overview-columns");
    (container.querySelector(".usage-chip") as HTMLButtonElement).click();
    expect(jumps).toHaveLength(1);
    expect([frame.id, ...frame.children.map((child) => child.id)]).toContain(jumps[0]);

    editor.update((doc) => {
      doc.root[0].x += 10;
    });
    renderOverview(editor, container, (id) => jumps.push(id));
    expect(container.querySelector(".overview-columns")).toBe(columns);

    editor.update((doc) => {
      doc.root[0].fill = "#222222";
    });
    renderOverview(editor, container, (id) => jumps.push(id));
    expect(container.querySelector(".overview-columns")).not.toBe(columns);
    expect(container.textContent).toContain("#222222");
  });

  test("overview shows a large design in portions, and only the latest one", async () => {
    const editor = makeEditor();
    const addTexts = (fill: string): void =>
      editor.update((doc) => {
        doc.root[0].children = Array.from({ length: 800 }, () => createNode("text", { name: "Many", text: "a", textColor: fill }));
      });
    addTexts("#123456");
    const container = div();
    renderOverview(editor, container, () => {});
    const chips = (): number => container.querySelectorAll(".usage-chip").length;
    expect(chips()).toBeWithin(1, 181);

    addTexts("#654321");
    renderOverview(editor, container, () => {});
    for (let turn = 0; turn < 200 && chips() < 1602; turn += 1) await Bun.sleep(5);
    expect(container.textContent).toContain("#654321");
    expect(container.textContent).not.toContain("#123456");
    const [colors, , elements] = [...container.querySelectorAll(".overview-section")].map((section) => section.querySelectorAll(".usage-chip").length);
    expect(colors).toBeGreaterThanOrEqual(800);
    expect(elements).toBe(800);
  });

  test("comments reuse DOM when unrelated document edits bump the revision", () => {
    const editor = makeEditor();
    editor.comments.push({ id: "c1", x: 0, y: 0, author: "You", resolved: false, text: "note" });
    const container = div();
    renderComments(editor, container);
    const item = container.querySelector(".comment-item");
    editor.update((doc) => {
      doc.root[0].x += 1;
    });
    renderComments(editor, container);
    expect(container.querySelector(".comment-item")).toBe(item);
  });

  test("containers have their own cache", () => {
    const editor = makeEditor();
    const first = div();
    const second = div();
    renderLayers(editor, first);
    renderLayers(editor, second);
    expect(first.children.length).toBeGreaterThan(0);
    expect(second.children.length).toBeGreaterThan(0);
  });
});

describe("screens", () => {
  function flowEditor(): Editor {
    const design = createDoc("flow");
    const login = createNode("frame", { name: "Login", screen: { start: true } });
    login.children.push(createNode("rect", { name: "Go", link: { screen: "Home" } }));
    const home = createNode("frame", { name: "Home" });
    home.children.push(createNode("rect", { name: "Broken", link: { screen: "Nope" } }));
    design.root.push(login, home);
    return new Editor(design);
  }

  test("renders the flow graph, screen cards and issues", () => {
    const editor = flowEditor();
    const container = div();
    renderScreens(
      editor,
      container,
      () => {},
      () => {},
      () => {},
      () => {},
    );

    expect(container.querySelectorAll(".flow-map .map-screen")).toHaveLength(2);
    expect(container.querySelectorAll(".flow-map .map-missing")).toHaveLength(1);
    expect(container.querySelectorAll(".screen-card")).toHaveLength(2);
    const issue = container.querySelector(".flow-issue.error");
    expect(issue).not.toBeNull();
    expect(issue?.textContent).toContain("does not exist");
  });

  test("jumps to the frame or layer behind a click", () => {
    const editor = flowEditor();
    const container = div();
    const jumps: string[] = [];
    renderScreens(
      editor,
      container,
      (id) => jumps.push(id),
      () => {},
      () => {},
      () => {},
    );

    (container.querySelector(".screen-title") as HTMLButtonElement).click();
    expect(jumps).toEqual([editor.doc.root[0].id]);
    (container.querySelector(".screen-link") as HTMLButtonElement).click();
    expect(jumps).toHaveLength(2);
  });

  test("connections that lead the same way share one row", () => {
    const design = createDoc("flow");
    const list = createNode("frame", { name: "List", screen: { start: true } });
    for (let row = 0; row < 3; row += 1) list.children.push(createNode("rect", { name: "Open", link: { screen: "Item" } }));
    design.root.push(list, createNode("frame", { name: "Item" }));
    const container = div();
    const jumps: string[] = [];
    renderScreens(
      new Editor(design),
      container,
      (id) => jumps.push(id),
      () => {},
      () => {},
      () => {},
    );
    const rows = [...container.querySelectorAll<HTMLButtonElement>(".screen-link")];
    expect(rows.map((row) => row.textContent)).toEqual(["→ItemOpen ×3", "←ListOpen ×3"]);
    rows[0].click();
    expect(jumps).toEqual([list.children[0].id]);
  });

  test("points out the screen of the selected layer on the map, with what it is linked to", () => {
    const editor = flowEditor();
    const container = div();
    const draw = (): void =>
      renderScreens(
        editor,
        container,
        () => {},
        () => {},
        () => {},
        () => {},
      );
    const cards = (name: string): string[] => [...container.querySelectorAll(`.map-card.${name} title`)].map((title) => title.textContent);
    draw();
    expect([cards("current"), cards("far")]).toEqual([[], []]);
    editor.select([editor.doc.root[0].children[0].id]);
    draw();
    expect([cards("current"), cards("near"), cards("far")]).toEqual([["Login"], ["Login", "Home"], ["Nope"]]);
    expect([...container.querySelectorAll(".map-line.near")].map((line) => line.getAttribute("marker-end"))).toEqual([expect.stringMatching(/-near\)$/)]);
    editor.select([]);
    draw();
    expect([cards("current"), cards("far")]).toEqual([[], []]);
  });

  test("the inspector shows where a screen sits", () => {
    const editor = flowEditor();
    const container = div();
    editor.select([editor.doc.root[1].id]);
    renderInspector(editor, container);
    expect(container.querySelector(".screen-place .current title")?.textContent).toBe("Home");
    expect(container.querySelectorAll('.screen-place [role="button"]')).toHaveLength(1);
  });

  test("copies the exports through the hook", () => {
    const editor = flowEditor();
    const container = div();
    const copied: Array<{ text: string; label: string }> = [];
    renderScreens(
      editor,
      container,
      () => {},
      (text, label) => copied.push({ text, label }),
      () => {},
      () => {},
    );

    const buttons = [...container.querySelectorAll(".screens-actions button")] as HTMLButtonElement[];
    for (const button of buttons) button.click();
    expect(copied.map((entry) => entry.label)).toEqual(["Mermaid", "flow JSON"]);
    expect(copied[0].text).toStartWith("flowchart LR");
    expect(JSON.parse(copied[1].text).screens).toHaveLength(2);
  });

  test("caches on the document revision and flow content", () => {
    const editor = flowEditor();
    const container = div();
    renderScreens(
      editor,
      container,
      () => {},
      () => {},
      () => {},
      () => {},
    );
    const graph = container.querySelector(".flow-map svg");
    renderScreens(
      editor,
      container,
      () => {},
      () => {},
      () => {},
      () => {},
    );
    expect(container.querySelector(".flow-map svg")).toBe(graph);
    editor.update((design) => {
      design.root[0].x += 20;
    });
    renderScreens(
      editor,
      container,
      () => {},
      () => {},
      () => {},
      () => {},
    );
    expect(container.querySelector(".flow-map svg")).toBe(graph);
    editor.update((design) => {
      design.root[1].name = "Dashboard";
    });
    renderScreens(
      editor,
      container,
      () => {},
      () => {},
      () => {},
      () => {},
    );
    expect(container.querySelector(".flow-map svg")).not.toBe(graph);
  });

  test("the inspector shows the Screen section for root frames", () => {
    const editor = flowEditor();
    const container = div();
    editor.select([editor.doc.root[0].id]);
    renderInspector(editor, container);
    expect(container.textContent).toContain("Start screen");
    const checkbox = container.querySelector(".checkbox-field input") as HTMLInputElement;
    expect(checkbox.checked).toBe(true);
  });

  test("add state duplicates the frame and selects the variant", () => {
    const editor = flowEditor();
    const container = div();
    editor.select([editor.doc.root[0].id]);
    renderInspector(editor, container);
    const input = container.querySelector('input[aria-label="New state name"]') as HTMLInputElement;
    const add = [...container.querySelectorAll("button")].find((button) => button.getAttribute("aria-label") === "Add state") as HTMLButtonElement;
    input.value = "error";
    add.click();
    expect(editor.doc.root).toHaveLength(3);
    expect(editor.selectedIds()).toEqual([editor.doc.root[2].id]);
    expect(editor.doc.root[2].screen).toEqual({ id: "Login", state: "error" });
  });

  test("the inspector shows the Link section for layers", () => {
    const editor = flowEditor();
    const container = div();
    editor.select([editor.doc.root[0].children[0].id]);
    renderInspector(editor, container);
    expect(container.textContent).toContain("Link");
    expect(container.querySelector('button[aria-label="Pick target"]')).not.toBeNull();
  });
});

describe("icons", () => {
  function iconEditor(): Editor {
    const design = createDoc("icons");
    design.root.push(createNode("icon", { name: "Home", icon: { set: "ic", name: "baseline-home" } }));
    return new Editor(design);
  }

  test("the layers list marks icon layers", () => {
    const editor = iconEditor();
    const container = div();
    renderLayers(editor, container);
    const row = container.querySelector(".layer-row")!;
    expect(row.querySelector(".shape-icon")).not.toBeNull();
  });

  test("the inspector previews the icon and edits its theme", () => {
    const editor = iconEditor();
    const container = div();
    editor.select([editor.doc.root[0].id]);
    renderInspector(editor, container);

    expect(container.textContent).toContain("Home · MUI filled");
    expect(container.querySelector(".insp-icon-preview svg")?.innerHTML).toContain("<path");

    const select = container.querySelector(".insp-section select") as HTMLSelectElement;
    expect(select.value).toBe("filled");
    select.value = "outlined";
    select.dispatchEvent(new (globalThis as unknown as { window: Window }).window.Event("change"));
    expect(editor.doc.root[0].icon).toEqual({ set: "ic", name: "outline-home" });
  });

  test("the icon field takes MUI names and Iconify names", () => {
    const editor = iconEditor();
    const type = (value: string): void => {
      const container = div();
      editor.select([editor.doc.root[0].id]);
      renderInspector(editor, container);
      const input = container.querySelector('input[placeholder="Home or mdi:home"]') as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new (globalThis as unknown as { window: Window }).window.Event("change"));
    };
    editor.doc.root[0].icon = { set: "ic", name: "sharp-home" };
    type("PlayArrow");
    expect(editor.doc.root[0].icon).toEqual({ set: "ic", name: "sharp-play-arrow" });
    type("mdi:star");
    expect(editor.doc.root[0]).toMatchObject({ icon: { set: "mdi", name: "star" }, name: "mdi:star" });

    const container = div();
    renderInspector(editor, container);
    expect(container.querySelector(".insp-section select option[value=twoTone]")).toBeNull();
  });

  test("browse all icons announces the current reference", () => {
    const editor = iconEditor();
    const container = div();
    editor.select([editor.doc.root[0].id]);
    renderInspector(editor, container);
    let detail: unknown = null;
    const listener = (event: Event): void => {
      detail = (event as CustomEvent).detail;
    };
    (globalThis as unknown as { window: Window }).window.addEventListener("editor:open-icons", listener);
    const browse = [...container.querySelectorAll("button")].find((button) => button.getAttribute("aria-label") === "Browse all icons") as HTMLButtonElement;
    browse.click();
    expect(detail).toEqual({ ref: { set: "ic", name: "baseline-home" } });
  });
});

describe("comments panel", () => {
  test("shows an empty state", () => {
    const editor = makeEditor();
    const container = div();
    renderComments(editor, container);
    expect(container.textContent).toContain("No comments");
  });

  test("renders the Markdown body and mermaid diagrams", () => {
    const editor = makeEditor();
    editor.comments.push({
      id: "c1",
      x: 10,
      y: 20,
      author: "You",
      resolved: false,
      text: "Check **this**\n\n```mermaid\nflowchart TD\n  A --> B\n```",
    });
    const container = div();
    renderComments(editor, container);
    expect(container.querySelector(".comment-meta")?.textContent).toContain("#1 · You");
    expect(container.querySelector(".comment-body strong")?.textContent).toBe("this");
    expect(container.querySelector(".comment-body svg.mermaid-svg")).not.toBeNull();
    expect(container.querySelector(".comment-body")?.textContent).not.toContain("flowchart TD");
  });

  test("resolving, reopening and deleting go through the document history", () => {
    const editor = makeEditor();
    editor.comments.push({ id: "c1", x: 0, y: 0, author: "You", resolved: false, text: "note" });
    const container = div();

    renderComments(editor, container);
    (container.querySelector(".comment-resolve") as HTMLButtonElement).click();
    expect(editor.doc.comments?.[0].resolved).toBe(true);
    expect(editor.canUndo()).toBe(true);

    renderComments(editor, container);
    (container.querySelector(".comment-resolve") as HTMLButtonElement).click();
    expect(editor.doc.comments?.[0].resolved).toBe(false);

    renderComments(editor, container);
    (container.querySelector(".comment-delete") as HTMLButtonElement).click();
    expect(editor.doc.comments).toEqual([]);

    editor.undo();
    expect(editor.doc.comments).toHaveLength(1);
  });
});

describe("adding in the screens panel", () => {
  const submit = (container: HTMLElement, selector: string, value: string): HTMLInputElement => {
    const form = container.querySelector(selector) as HTMLFormElement;
    const input = form.querySelector("input") as HTMLInputElement;
    input.value = value;
    form.dispatchEvent(new (window as unknown as { Event: typeof Event }).Event("submit", { cancelable: true }));
    return input;
  };

  test("adds a screen from an empty document and then a state of it", () => {
    const editor = new Editor(createDoc("empty"));
    const container = div();
    const render = (): void =>
      renderScreens(
        editor,
        container,
        () => {},
        () => {},
        () => {},
        () => {},
      );
    editor.onChange(render);
    render();

    submit(container, ".add-screen", "Cart");
    submit(container, ".add-state", "error");
    expect(editor.doc.root.map((frame) => frame.name)).toEqual(["Cart", "Cart (error)"]);

    const input = submit(container, ".add-screen", "Cart");
    expect(input.validationMessage).toContain("already a screen");
    expect(editor.doc.root).toHaveLength(2);
  });
});

describe("checks panel", () => {
  test("a clean design shows an all-clear overview and checked areas", () => {
    const editor = makeEditor();
    const container = div();
    renderChecks(editor, container, () => []);
    const overview = container.querySelector<HTMLElement>(".checks-overview")!;
    expect(overview).toBeTruthy();
    expect(overview.dataset.status).toBe("ok");
    expect(overview.querySelector(".checks-overview-title")?.textContent).toBe("All clear");
    expect(overview.querySelector(".checks-overview-copy")).toBeNull();
    expect(container.querySelectorAll(".check-group")).toHaveLength(0);
    expect(container.querySelector(".checks-covered-title")?.textContent).toBe("Checked areas");
    expect([...container.querySelectorAll(".checks-covered-item strong")].map((item) => item.textContent)).toEqual([
      "Contrast",
      "Accessibility",
      "Translations",
      "Text",
      "Layout",
      "Targets",
      "Viewports",
      "Tokens",
      "Flow",
      "Libraries",
    ]);
  });

  test("findings are grouped by area with severity icons and layer jumps", () => {
    const editor = makeEditor();
    const container = div();
    const jumped: string[] = [];
    const findings: CheckFinding[] = [
      { kind: "Contrast", severity: "error", message: 'Home: "Buy" has a contrast of 1.50:1', nodeId: "n1" },
      { kind: "Contrast", severity: "warning", message: 'Home: "Hint" is low contrast', nodeId: "n2" },
      { kind: "Flow", severity: "warning", message: "No start screen - mark one with `start`" },
    ];
    renderChecks(editor, container, () => findings, { jump: (id) => jumped.push(id) });
    const overview = container.querySelector<HTMLElement>(".checks-overview")!;
    expect(overview.dataset.status).toBe("errors");
    expect(overview.querySelector(".checks-overview-title")?.textContent).toBe("Needs attention");
    expect(overview.querySelector(".checks-overview-copy")?.textContent).toBe("1 error, 2 warnings");

    const groups = [...container.querySelectorAll<HTMLElement>(".check-group")];
    expect(groups.map((group) => group.dataset.kind)).toEqual(["Contrast", "Flow"]);
    expect(groups[0].querySelector(".check-group-title")?.textContent).toBe("Contrast 2");
    expect(groups[0].querySelector(".check-group-count")?.getAttribute("aria-label")).toBe("2 findings");
    const rows = [...groups[0].querySelectorAll<HTMLElement>(".check-item")];
    expect(rows.map((row) => ["error", "warning"].filter((level) => row.classList.contains(level)))).toEqual([["error"], ["warning"]]);
    expect(rows.map((row) => row.querySelector(".check-severity svg")?.getAttribute("aria-label"))).toEqual(["Error", "Warning"]);
    expect(rows[0].querySelector(".check-message")?.textContent).toContain("contrast of 1.50:1");
    for (const row of rows) row.querySelector<HTMLButtonElement>(".check-layer")!.click();
    expect(jumped).toEqual(["n1", "n2"]);
    expect(groups[1].querySelector(".check-layer")).toBeNull();
    expect(container.querySelector(".checks-covered")).toBeNull();
  });

  test("warnings without errors use the review status", () => {
    const editor = makeEditor();
    const container = div();
    const findings: CheckFinding[] = [{ kind: "Targets", severity: "warning", message: 'Home: "Dot" is 12 x 12, too small to tap', nodeId: "dot" }];
    renderChecks(editor, container, () => findings);
    const overview = container.querySelector<HTMLElement>(".checks-overview")!;
    expect(overview.dataset.status).toBe("warnings");
    expect(overview.querySelector(".checks-overview-title")?.textContent).toBe("Worth a look");
    expect(overview.querySelector(".checks-overview-copy")?.textContent).toBe("1 warning");
    expect(container.querySelector(".check-group-title")?.textContent).toBe("Targets 1");
  });

  test("every check area has a title and an icon", () => {
    const kinds: CheckKind[] = ["Contrast", "Text", "Layout", "Targets", "Viewports", "Tokens", "Flow", "Libraries"];
    const editor = makeEditor();
    const container = div();
    const findings: CheckFinding[] = kinds.map((kind) => ({ kind, severity: "warning", message: `${kind} finding`, nodeId: "n1" }));
    renderChecks(editor, container, () => findings);
    const groups = [...container.querySelectorAll<HTMLElement>(".check-group")];
    expect(groups.map((group) => group.dataset.kind)).toEqual(kinds);
    for (const group of groups) {
      expect(group.querySelector(".check-group-icon svg")).toBeTruthy();
    }
  });
});
