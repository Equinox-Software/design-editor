import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { Editor } from "../../src/core/state.ts";
import { createDoc, createNode } from "../../src/core/model.ts";
import { fingerprint, createFileSession, storedFile } from "../../src/features/projects/file-session.ts";

const window = new Window({ url: "http://localhost:3000/" });
const doc = window.document as unknown as Document;
(globalThis as unknown as { document: Document }).document = doc;
(globalThis as unknown as { window: unknown }).window = window;
(globalThis as unknown as { Event: unknown }).Event = window.Event;

// happy-dom's dialog has no modal methods; the editor only needs open/close.
const Dialog = (window as unknown as { HTMLDialogElement?: { prototype: Record<string, unknown> } }).HTMLDialogElement;
if (Dialog) {
  Dialog.prototype.showModal = function (this: HTMLElement) {
    this.setAttribute("open", "");
  };
  Dialog.prototype.close = function (this: HTMLElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new window.Event("close"));
  };
}

const originalFetch = globalThis.fetch;
const storage = window.localStorage as unknown as Storage;
(globalThis as unknown as { localStorage: Storage }).localStorage = storage;

interface MockFile {
  text: string;
  version: string;
}

function mockServer(initial: Record<string, MockFile> = {}) {
  const files = new Map<string, MockFile>(Object.entries(initial));
  let next = 2;
  const requests: Array<{ method: string; key: string; base: string | null }> = [];
  const fetchImpl = (async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(String(input), "http://localhost:3000/");
    const match = /^\/api\/projects\/([^/]+)\/file$/.exec(url.pathname);
    if (!match) return new Response("Not found", { status: 404 });
    const project = decodeURIComponent(match[1]);
    const path = url.searchParams.get("path") ?? "";
    const key = `${project}/${path}`;
    const method = (init.method ?? "GET").toUpperCase();
    const headers = new Headers(init.headers);
    requests.push({ method, key, base: headers.get("x-slate-base") });
    if (method === "GET") {
      const entry = files.get(key);
      if (!entry) return new Response("not found", { status: 404 });
      return new Response(entry.text, { headers: { "content-type": "text/plain; charset=utf-8", "x-slate-version": entry.version } });
    }
    if (method === "PUT") {
      const base = headers.get("x-slate-base");
      const existing = files.get(key);
      if (base === "none" && existing) return Response.json({ error: "a file with that name exists" }, { status: 409 });
      if (base !== null && base !== "none" && existing?.version !== base) {
        return Response.json({ error: "the file changed", version: existing?.version ?? null }, { status: 409 });
      }
      const text = String(init.body ?? "");
      const version = `v${next++}`;
      files.set(key, { text, version });
      return Response.json({
        saved: true,
        project,
        path,
        version: { hash: version, short: version, subject: "Save", author: "tester", date: "2026-12-28" },
        content: version,
      });
    }
    return new Response("Not found", { status: 404 });
  }) as typeof fetch;
  return { files, requests, fetchImpl };
}

function editorWith(frame = true): Editor {
  const design = createDoc("Doc");
  if (frame) design.root.push(createNode("frame", { name: "Home", w: 100, h: 100 }));
  return new Editor(design);
}

function sessionFor(editor: Editor, fetchImpl: typeof fetch) {
  const toasts: string[] = [];
  const compares: Array<{ title: string; before: string; after: string }> = [];
  let changed = 0;
  globalThis.fetch = fetchImpl;
  const session = createFileSession(editor, {
    toast: (message) => toasts.push(message),
    changed: () => {
      changed += 1;
    },
    saved: () => {},
    compare: (title, before, after) => compares.push({ title, before: before.doc.name, after: after.doc.name }),
  });
  return { session, toasts, compares, changed: () => changed };
}

async function answerDialog(label: string): Promise<void> {
  for (let tries = 0; tries < 50; tries += 1) {
    const dialogs = [...doc.querySelectorAll("dialog.ask")];
    const dialog = dialogs.at(-1);
    if (dialog) {
      const button = [...dialog.querySelectorAll("button")].find((entry) => (entry.textContent || entry.getAttribute("aria-label")) === label);
      if (!button) throw new Error(`dialog has no button ${label}`);
      button.click();
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  throw new Error(`no dialog to answer with ${label}`);
}

beforeAll(() => {
  storage.clear();
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  storage.clear();
  for (const dialog of doc.querySelectorAll("dialog.ask")) dialog.remove();
});

afterAll(() => {
  globalThis.fetch = originalFetch;
});

describe("file session helpers", () => {
  test("fingerprint notices any text change and stays deterministic", () => {
    const a = fingerprint('name "A"');
    expect(fingerprint('name "A"')).toBe(a);
    expect(fingerprint('name "B"')).not.toBe(a);
    expect(fingerprint('name "A" ')).not.toBe(a);
    expect(fingerprint("")).toMatch(/^0-/);
  });

  test("storedFile reads valid entries and rejects junk", () => {
    storage.setItem("slate.project", JSON.stringify({ project: "shop", path: "home.slate", version: "v1", saved: "abc" }));
    expect(storedFile(storage)).toEqual({ project: "shop", path: "home.slate", version: "v1", saved: "abc" });
    storage.setItem("slate.project", JSON.stringify({ project: "shop" }));
    expect(storedFile(storage)).toBeNull();
    storage.setItem("slate.project", "{broken");
    expect(storedFile(storage)).toBeNull();
    expect(storedFile({ getItem: () => null })).toBeNull();
  });
});

describe("opening and saving project files", () => {
  test("opening parses the file, remembers it and is clean", async () => {
    const server = mockServer({ "shop/home.slate": { text: 'name "Home"\n\nframe "Screen" 0 0 100 100 {\n}\n', version: "v1" } });
    const editor = editorWith();
    const { session, toasts } = sessionFor(editor, server.fetchImpl);
    await session.opened("shop", "home.slate", server.files.get("shop/home.slate")!.text, "v1");
    expect(editor.doc.name).toBe("Home");
    expect(editor.file).toMatchObject({ project: "shop", path: "home.slate", version: "v1" });
    expect(JSON.parse(storage.getItem("slate.project")!).project).toBe("shop");
    expect(session.isDirty()).toBe(false);
    expect(toasts).toEqual([]);
  });

  test("opening resolves `use` libraries from the project", async () => {
    const lib = 'name "Design system"\n\ntoken brand #ff0000\n';
    const server = mockServer({
      "shop/tokens.slate": { text: lib, version: "v1" },
      "shop/home.slate": { text: 'name "Home"\n\nuse "tokens.slate"\n\nframe "Screen" 0 0 100 100 {\n  fill @brand\n}\n', version: "v1" },
    });
    const editor = editorWith();
    const { session } = sessionFor(editor, server.fetchImpl);
    await session.opened("shop", "home.slate", server.files.get("shop/home.slate")!.text, "v1");
    expect(editor.doc.library?.tokens.brand).toBe("#ff0000");
    expect(server.requests.some((entry) => entry.key === "shop/tokens.slate")).toBe(true);
  });

  test("a renamed file is followed, also by undo, and a removed one is let go", async () => {
    const server = mockServer({ "demo/a.slate": { text: 'name "A"\n', version: "v1" } });
    globalThis.fetch = server.fetchImpl;
    const editor = new Editor(createDoc("start"));
    const session = createFileSession(editor, { toast: () => {}, changed: () => {}, saved: () => {}, compare: () => {} });
    await session.opened("demo", "a.slate", 'name "A"\n', "v1");
    editor.update((design) => (design.name = "changed"));

    session.moved({ project: "other" }, { project: "wrong" });
    session.moved({ project: "demo", path: "a.slate" }, { project: "demo", path: "b.slate" });
    session.moved({ project: "demo" }, { project: "shop" });
    expect(editor.file).toMatchObject({ project: "shop", path: "b.slate", version: "v1" });
    expect(storedFile(storage)).toMatchObject({ project: "shop", path: "b.slate" });
    expect(session.isDirty()).toBe(true);
    editor.undo();
    expect(editor.file).toMatchObject({ project: "shop", path: "b.slate" });

    session.moved({ project: "shop" }, null);
    expect([editor.file, storedFile(storage), session.isDirty()]).toEqual([null, null, false]);
  });

  test("edits make the session dirty and notify the UI", async () => {
    const server = mockServer({ "shop/home.slate": { text: 'name "Home"\n', version: "v1" } });
    const editor = editorWith();
    const { session, changed } = sessionFor(editor, server.fetchImpl);
    await session.opened("shop", "home.slate", 'name "Home"\n', "v1");
    const before = changed();
    editor.doc.name = "Changed";
    session.check();
    expect(session.isDirty()).toBe(true);
    expect(changed()).toBeGreaterThan(before);
    editor.doc.name = "Home";
    session.check();
    expect(session.isDirty()).toBe(false);
  });

  test("saving writes the serialized design with its base version and clears dirty", async () => {
    const server = mockServer({ "shop/home.slate": { text: 'name "Home"\n', version: "v1" } });
    const editor = editorWith();
    const { session, toasts } = sessionFor(editor, server.fetchImpl);
    await session.opened("shop", "home.slate", 'name "Home"\n', "v1");
    editor.doc.name = "Renamed";
    session.check();
    expect(session.isDirty()).toBe(true);
    await expect(session.save()).resolves.toBe(true);
    const put = server.requests.find((entry) => entry.method === "PUT");
    expect(put).toMatchObject({ key: "shop/home.slate", base: "v1" });
    expect(server.files.get("shop/home.slate")!.text).toContain('name "Renamed"');
    expect(editor.file?.version).toBe("v2");
    expect(session.isDirty()).toBe(false);
    expect(toasts.at(-1)).toContain("Saved shop/home.slate");
  });

  test("saving without a project file is a no-op", async () => {
    const server = mockServer();
    const editor = editorWith();
    const { session } = sessionFor(editor, server.fetchImpl);
    await expect(session.save()).resolves.toBe(false);
    expect(server.requests).toEqual([]);
  });

  test("a failed save reports the server error and keeps the design dirty", async () => {
    const server = mockServer({ "shop/home.slate": { text: 'name "Home"\n', version: "v1" } });
    const failing = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
      if ((init.method ?? "GET").toUpperCase() === "PUT") return Response.json({ error: "disk is full" }, { status: 500 });
      return server.fetchImpl(input, init);
    }) as typeof fetch;
    const editor = editorWith();
    const { session, toasts } = sessionFor(editor, failing);
    await session.opened("shop", "home.slate", 'name "Home"\n', "v1");
    editor.doc.name = "Changed";
    session.check();
    await expect(session.save()).resolves.toBe(false);
    expect(session.isDirty()).toBe(true);
    expect(toasts.at(-1)).toContain("Could not save: disk is full");
  });

  test("a save made while another file opened does not steal the open file", async () => {
    const server = mockServer({
      "shop/a.slate": { text: 'name "A"\n', version: "v1" },
      "shop/b.slate": { text: 'name "B"\n', version: "v1" },
    });
    const editor = editorWith();
    const { session } = sessionFor(editor, server.fetchImpl);
    await session.opened("shop", "a.slate", 'name "A"\n', "v1");
    editor.doc.name = "A edited";
    session.check();
    const saving = session.save();
    await session.opened("shop", "b.slate", 'name "B"\n', "v1");
    await expect(saving).resolves.toBe(true);
    expect(editor.file?.path).toBe("b.slate");
    expect(editor.file?.project).toBe("shop");
  });
});

describe("conflicts and newer versions", () => {
  test("a conflict offers Compare and shows both versions", async () => {
    const server = mockServer({ "shop/home.slate": { text: 'name "Home"\n', version: "v1" } });
    const editor = editorWith();
    const { session, compares } = sessionFor(editor, server.fetchImpl);
    await session.opened("shop", "home.slate", 'name "Home"\n', "v1");
    editor.doc.name = "Mine";
    session.check();
    server.files.set("shop/home.slate", { text: 'name "Theirs"\n', version: "v2" });
    const saving = session.save();
    await answerDialog("Compare");
    await expect(saving).resolves.toBe(false);
    expect(compares).toEqual([{ title: "Your design and the newer file", before: "Theirs", after: "Mine" }]);
    expect(editor.doc.name).toBe("Mine");
    expect(server.files.get("shop/home.slate")!.text).toBe('name "Theirs"\n');
  });

  test("a conflict can open the newer version and brings it in as one undoable step", async () => {
    const server = mockServer({ "shop/home.slate": { text: 'name "Home"\n', version: "v1" } });
    const editor = editorWith();
    const { session, toasts } = sessionFor(editor, server.fetchImpl);
    await session.opened("shop", "home.slate", 'name "Home"\n', "v1");
    editor.doc.name = "Mine";
    session.check();
    server.files.set("shop/home.slate", { text: 'name "Theirs"\n', version: "v2" });
    const saving = session.save();
    await answerDialog("Open the newer one");
    await expect(saving).resolves.toBe(false);
    expect(editor.doc.name).toBe("Theirs");
    expect(editor.file?.version).toBe("v2");
    expect(session.isDirty()).toBe(false);
    expect(toasts.at(-1)).toContain("Opened the newer version");
    editor.undo();
    expect(editor.doc.name).toBe("Mine");
  });

  test("a conflict can overwrite the newer version with mine", async () => {
    const server = mockServer({ "shop/home.slate": { text: 'name "Home"\n', version: "v1" } });
    const editor = editorWith();
    const { session } = sessionFor(editor, server.fetchImpl);
    await session.opened("shop", "home.slate", 'name "Home"\n', "v1");
    editor.doc.name = "Mine";
    session.check();
    server.files.set("shop/home.slate", { text: 'name "Theirs"\n', version: "v2" });
    const saving = session.save();
    await answerDialog("Overwrite with mine");
    await expect(saving).resolves.toBe(true);
    expect(server.files.get("shop/home.slate")!.text).toContain('name "Mine"');
    const put = server.requests.filter((entry) => entry.method === "PUT").at(-1);
    expect(put?.base).toBeNull();
    expect(session.isDirty()).toBe(false);
  });

  test("cancelling a conflict keeps the local design and remembers the declined version", async () => {
    const server = mockServer({ "shop/home.slate": { text: 'name "Home"\n', version: "v1" } });
    const editor = editorWith();
    const { session } = sessionFor(editor, server.fetchImpl);
    await session.opened("shop", "home.slate", 'name "Home"\n', "v1");
    editor.doc.name = "Mine";
    session.check();
    server.files.set("shop/home.slate", { text: 'name "Theirs"\n', version: "v2" });
    const saving = session.save();
    await answerDialog("Close");
    await expect(saving).resolves.toBe(false);
    expect(editor.doc.name).toBe("Mine");
    expect(session.isDirty()).toBe(true);
    const calls = server.requests.length;
    await session.refresh();
    expect(server.requests.length).toBe(calls + 1);
    expect(doc.querySelector("dialog.ask")).toBeNull();
    expect(editor.doc.name).toBe("Mine");
  });

  test("refresh opens a newer file when there are no local edits", async () => {
    const server = mockServer({ "shop/home.slate": { text: 'name "Home"\n', version: "v1" } });
    const editor = editorWith();
    const { session, toasts } = sessionFor(editor, server.fetchImpl);
    await session.opened("shop", "home.slate", 'name "Home"\n', "v1");
    server.files.set("shop/home.slate", { text: 'name "Updated"\n', version: "v2" });
    await session.refresh();
    expect(editor.doc.name).toBe("Updated");
    expect(editor.file?.version).toBe("v2");
    expect(toasts.at(-1)).toContain("was changed - opened the newer version");
  });

  test("refresh leaves edits alone, asks once and ignores missing or failing files", async () => {
    const server = mockServer({ "shop/home.slate": { text: 'name "Home"\n', version: "v1" } });
    const editor = editorWith();
    const { session } = sessionFor(editor, server.fetchImpl);
    await session.opened("shop", "home.slate", 'name "Home"\n', "v1");
    editor.doc.name = "Mine";
    session.check();
    server.files.set("shop/home.slate", { text: 'name "Theirs"\n', version: "v2" });
    const refresh = session.refresh();
    await answerDialog("Close");
    await refresh;
    expect(editor.doc.name).toBe("Mine");
    // The declined version is not asked about again.
    await session.refresh();
    expect(editor.doc.name).toBe("Mine");

    // Server errors are ignored rather than thrown.
    globalThis.fetch = (async () => new Response("offline", { status: 503 })) as typeof fetch;
    await expect(session.refresh()).resolves.toBeUndefined();
  });

  test("refresh does nothing when the version has not changed", async () => {
    const server = mockServer({ "shop/home.slate": { text: 'name "Home"\n', version: "v1" } });
    const editor = editorWith();
    const { session } = sessionFor(editor, server.fetchImpl);
    await session.opened("shop", "home.slate", 'name "Home"\n', "v1");
    const before = server.requests.length;
    await session.refresh();
    expect(server.requests.length).toBe(before + 1);
    expect(editor.doc.name).toBe("Home");
    expect(doc.querySelector("dialog.ask")).toBeNull();
  });
});
