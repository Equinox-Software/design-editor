import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { createDoc, createNode, findNode } from "../../src/core/model.ts";
import { Editor } from "../../src/core/state.ts";
import { designChecks } from "../../src/core/checks.ts";

const window = new Window({ url: "http://localhost:3000/" });
const doc = window.document as unknown as Document;
Object.assign(globalThis, {
  window,
  document: doc,
  Event: window.Event,
  CustomEvent: window.CustomEvent,
  MouseEvent: window.MouseEvent,
  KeyboardEvent: window.KeyboardEvent,
  localStorage: window.localStorage,
});
Object.defineProperty(globalThis, "location", { value: window.location, configurable: true });
Object.defineProperty(globalThis, "navigator", { value: window.navigator, configurable: true });
Object.assign(globalThis, {
  getComputedStyle: window.getComputedStyle.bind(window),
  ResizeObserver: class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  },
});
const toastHost = doc.createElement("div");
toastHost.id = "toast";
doc.body.appendChild(toastHost);

const { renderChecks } = await import("../../src/features/checks/checks-panel.ts");
const { renderLayers } = await import("../../src/features/layers/layers.ts");
const { renderComments } = await import("../../src/features/comments/comments.ts");
const { colorField, rememberColor, recentColors, documentColors } = await import("../../src/ui/fields.ts");
const { createSelectionToolbar } = await import("../../src/app/selection-toolbar.ts");
const { createOnboardingChecklist, dismissOnboarding, loadOnboarding } = await import("../../src/ui/onboarding.ts");
const { createSaveStatus } = await import("../../src/app/save-status.ts");
const { shareDoc } = await import("../../src/app/share-link.ts");
const { createPreview } = await import("../../src/canvas/preview.ts");

const div = (): HTMLElement => doc.createElement("div");
const memory = () => {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
};
const byId = (id: string): HTMLElement => {
  doc.querySelector(`#${id}`)?.remove();
  const element = doc.createElement("div");
  element.id = id;
  doc.body.appendChild(element);
  return element;
};

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  for (const dialog of [...doc.querySelectorAll("dialog")]) dialog.remove();
});

describe("checks fix buttons", () => {
  test("a finding with a fix gets a Fix button that reports the finding", () => {
    const design = createDoc();
    const text = createNode("text", { name: "Tiny", x: 20, y: 20, w: 100, h: 20, text: "Hi", fontSize: 9 });
    design.root.push(createNode("frame", { name: "Home", w: 320, h: 480, children: [text] }));
    const editor = new Editor(design);
    const findings = designChecks(editor.doc);
    const container = div();
    const fixed: string[] = [];
    renderChecks(
      editor,
      container,
      div(),
      () => findings,
      () => {},
      (finding) => fixed.push(finding.fix?.label ?? ""),
    );
    const button = container.querySelector<HTMLButtonElement>(".check-fix");
    expect(button).not.toBeNull();
    expect(button?.title).toContain("12px");
    button?.click();
    expect(fixed[0]).toContain("12px");
  });
});

describe("layer lock button", () => {
  test("toggles locked state from the layers panel", () => {
    const design = createDoc();
    const frame = createNode("frame", { name: "Frame", w: 100, h: 100 });
    const child = createNode("rect", { name: "Child", w: 20, h: 20 });
    frame.children.push(child);
    design.root.push(frame);
    const editor = new Editor(design);
    const container = div();
    renderLayers(editor, container);
    const row = container.querySelector<HTMLElement>(`[data-id="${child.id}"]`)!;
    const lock = row.querySelector<HTMLButtonElement>(".layer-lock")!;
    expect(lock.getAttribute("aria-label")).toBe("Lock layer");
    lock.click();
    expect(findNode(editor.doc.root, child.id)?.locked).toBe(true);
    renderLayers(editor, container);
    const lockedRow = container.querySelector<HTMLElement>(`[data-id="${child.id}"]`)!;
    expect(lockedRow.classList.contains("locked-node")).toBe(true);
    expect(lockedRow.querySelector(".layer-lock")?.getAttribute("aria-label")).toBe("Unlock layer");
  });
});

describe("color picker", () => {
  test("shows tokens, recent and used colors with a contrast hint, and picks them", () => {
    const design = createDoc();
    design.tokens = { accent: "#FF0000" };
    design.root.push(createNode("frame", { name: "Frame", fill: "#123456" }));
    const editor = new Editor(design);
    rememberColor("#ABCDEF", window.localStorage as unknown as Storage);
    expect(recentColors(window.localStorage as unknown as Storage)[0]).toBe("#ABCDEF");
    expect(documentColors(editor)).toEqual(["#123456"]);
    const picked: string[] = [];
    const field = colorField(editor, "#123456", (value) => picked.push(value));
    doc.body.appendChild(field);
    const toggle = field.querySelector<HTMLButtonElement>(".color-toggle")!;
    toggle.click();
    const popover = field.querySelector<HTMLElement>(".color-popover")!;
    expect(popover.classList.contains("hidden")).toBe(false);
    expect(popover.querySelector(".color-contrast")?.textContent).toContain("Contrast:");
    expect([...popover.querySelectorAll<HTMLElement>(".color-chip")].map((chip) => chip.dataset.color)).toEqual(
      expect.arrayContaining(["@accent", "#123456", "#ABCDEF"]),
    );
    const token = popover.querySelector<HTMLButtonElement>('.color-chip[data-color="@accent"]')!;
    token.click();
    expect(picked).toEqual(["@accent"]);
    expect(field.querySelector<HTMLInputElement>('input[type="text"]')?.value).toBe("@accent");
  });
});

describe("quick selection toolbar", () => {
  test("aligns and distributes selected layers", () => {
    const design = createDoc();
    const a = createNode("rect", { name: "A", x: 0, y: 0, w: 50, h: 40 });
    const b = createNode("rect", { name: "B", x: 80, y: 20, w: 50, h: 40 });
    const c = createNode("rect", { name: "C", x: 250, y: 40, w: 50, h: 40 });
    design.root.push(a, b, c);
    const editor = new Editor(design);
    const viewport = div();
    const toolbar = createSelectionToolbar(editor, viewport);
    editor.select([a.id, b.id]);
    toolbar.render();
    const bar = viewport.querySelector<HTMLElement>(".selection-toolbar")!;
    expect(bar.classList.contains("hidden")).toBe(false);
    const distribute = bar.querySelector<HTMLButtonElement>('button[aria-label="Distribute horizontally"]')!;
    expect(distribute.hidden).toBe(true);
    bar.querySelector<HTMLButtonElement>('button[aria-label="Align left"]')!.click();
    expect([a.x, b.x]).toEqual([0, 0]);

    editor.select([a.id, b.id, c.id]);
    toolbar.render();
    expect(distribute.hidden).toBe(false);
    bar.querySelector<HTMLButtonElement>('button[aria-label="Distribute horizontally"]')!.click();
    const xs = [a, b, c].map((node) => findNode(editor.doc.root, node.id)!.x);
    expect(xs).toEqual([0, 125, 250]);
  });
});

describe("onboarding checklist", () => {
  test("renders steps, completes one and dismisses", () => {
    const editor = new Editor(createDoc());
    const storage = memory();
    const section = createOnboardingChecklist(editor, storage)!;
    doc.body.appendChild(section);
    expect(section.querySelectorAll(".onboarding-item")).toHaveLength(5);
    expect(section.querySelector(".onboarding-count")?.textContent).toBe("0 of 5");
    const actions: string[] = [];
    const listener = (event: Event): void => {
      actions.push((event as CustomEvent<{ step: string }>).detail.step);
    };
    window.addEventListener("editor:onboarding-action", listener);
    section.querySelector<HTMLButtonElement>('.onboarding-step[data-step="preview"]')!.click();
    expect(actions).toEqual(["preview"]);
    expect(loadOnboarding(storage).completed).toContain("preview");
    expect(section.querySelector(".onboarding-count")?.textContent).toBe("1 of 5");
    window.removeEventListener("editor:onboarding-action", listener);
    section.querySelector<HTMLButtonElement>(".onboarding-dismiss")!.click();
    expect(loadOnboarding(storage).dismissed).toBe(true);
    expect(section.isConnected).toBe(false);
    dismissOnboarding(storage);
  });
});

describe("save status", () => {
  test("shows local, pending, warning and project states", async () => {
    const button = doc.createElement("button");
    button.id = "save-status";
    const historyOpen = doc.createElement("button");
    historyOpen.id = "history-open";
    const historyPanel = doc.createElement("div");
    historyPanel.id = "history-panel";
    historyPanel.classList.add("hidden");
    doc.body.append(button, historyOpen, historyPanel);
    const editor = new Editor(createDoc());
    let dirty = false;
    let listener: (() => void) | null = null;
    let saves = 0;
    const session = {
      isDirty: () => dirty,
      watch: (fn: () => void) => {
        listener = fn;
        return () => {};
      },
      save: async () => {
        saves += 1;
        dirty = false;
        listener?.();
        return true;
      },
    };
    let status = { keptInBrowser: true, pending: false, lastKeptAt: 1000, lastSnapshotAt: null as number | null, autoSaveOn: false };
    const view = createSaveStatus(editor, session as never, () => status);
    expect(button.textContent).toBe("Saved locally");
    expect(button.dataset.tone).toBe("ok");
    status = { ...status, pending: true };
    view.render();
    expect(button.textContent).toBe("Saving locally…");
    status = { ...status, keptInBrowser: false };
    view.render();
    expect(button.textContent).toBe("Not saved locally");
    expect(button.dataset.tone).toBe("warning");
    status = { ...status, keptInBrowser: true, pending: false };
    editor.file = { project: "demo", path: "home.slate", version: "1", saved: null };
    dirty = true;
    listener?.();
    expect(button.textContent).toBe("Unsaved changes");
    expect(button.dataset.tone).toBe("warning");
    button.click();
    await Promise.resolve();
    expect(saves).toBe(1);
    historyOpen.remove();
    historyPanel.remove();
  });
});

describe("share options", () => {
  test("shareDoc drops comments and moves the start screen without mutating the document", () => {
    const design = createDoc("Share");
    const first = createNode("frame", { name: "First", screen: { id: "First", start: true } });
    const second = createNode("frame", { name: "Second", screen: { id: "Second" } });
    design.root.push(first, second);
    design.comments = [{ id: "c1", x: 1, y: 2, text: "Note", author: "You", resolved: false }];
    const shared = shareDoc(design, { includeComments: false, startFrameId: second.id });
    expect(shared.comments).toBeUndefined();
    expect(shared.root[0].screen?.start).toBeUndefined();
    expect(shared.root[1].screen).toMatchObject({ id: "Second", start: true });
    expect(design.comments).toHaveLength(1);
    expect(design.root[0].screen?.start).toBe(true);
  });
});

describe("comment threads", () => {
  test("renders replies, adds a reply and filters open and resolved comments", () => {
    const editor = new Editor(createDoc());
    editor.comments.push({
      id: "c1",
      x: 10,
      y: 20,
      author: "Ada",
      resolved: false,
      text: "Main note",
      replies: [{ id: "r1", author: "Bob", text: "Already here" }],
    });
    const container = div();
    renderComments(editor, container);
    expect(container.querySelector(".comment-reply")?.textContent).toContain("Already here");
    const form = container.querySelector<HTMLFormElement>(".comment-reply-form")!;
    const input = form.querySelector<HTMLTextAreaElement>("textarea")!;
    input.value = "New reply";
    form.dispatchEvent(new window.Event("submit", { cancelable: true }));
    expect(editor.comments[0].replies?.map((reply) => reply.text)).toEqual(["Already here", "New reply"]);
    expect(editor.canUndo()).toBe(true);

    renderComments(editor, container);
    const resolved = container.querySelector<HTMLButtonElement>('.comment-filter[data-filter="resolved"]')!;
    resolved.click();
    expect(container.querySelector(".empty-note")?.textContent).toBe("No resolved comments yet.");
    container.querySelector<HTMLButtonElement>('.comment-filter[data-filter="open"]')!.click();
    expect(container.querySelector(".comment-item")).not.toBeNull();
  });
});

describe("preview play mode", () => {
  test("switches language, dark mode and keeps the page theme untouched", () => {
    const design = createDoc("Preview");
    design.i18n = { language: "en", texts: { de: {} } };
    design.root.push(createNode("frame", { name: "Home", screen: { id: "Home", start: true }, w: 200, h: 200 }));
    const root = div();
    root.classList.add("hidden");
    const stage = div();
    const controls = div();
    const themeControls = div();
    const info = div();
    const back = doc.createElement("button") as HTMLButtonElement;
    const restart = doc.createElement("button") as HTMLButtonElement;
    const close = doc.createElement("button") as HTMLButtonElement;
    const story = div();
    const preview = createPreview(
      { root, stage, controls, themeControls, info, back, restart, close, story },
      {
        doc: () => design,
        revision: () => 1,
        look: () => "design",
        toast: () => {},
        update: () => {},
        toggled: () => {},
      },
    );
    preview.open();
    expect(root.classList.contains("hidden")).toBe(false);
    expect(controls.querySelector<HTMLSelectElement>(".preview-language")?.textContent).toContain("German");
    const dark = [...controls.querySelectorAll<HTMLButtonElement>(".preview-theme-switch button")].find((entry) => entry.textContent === "Dark")!;
    dark.click();
    expect(root.classList.contains("preview-dark")).toBe(true);
    preview.close();
    expect(root.classList.contains("preview-dark")).toBe(false);
    expect(doc.documentElement.dataset.theme).toBeUndefined();
  });
});
