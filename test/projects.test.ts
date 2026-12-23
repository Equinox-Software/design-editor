import { beforeEach, describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import type { ProjectInfo } from "../src/projects.ts";

function setupDom(): void {
  const window = new Window();
  (globalThis as unknown as { document: Document }).document = window.document as unknown as Document;
  (globalThis as unknown as { window: unknown }).window = window;
  (globalThis as unknown as { Event: unknown }).Event = window.Event;
}
setupDom();
const { createProjectsView, formatSize, saveProjectFile } = await import("../src/projects.ts");

const PROJECT: ProjectInfo = {
  name: "demo",
  path: "/workspace/demo",
  files: [{ path: "screens/home.slate", name: "home.slate", size: 2048, modified: 0 }],
};

interface Call {
  url: string;
  method: string;
  body: string;
}

function fakeFetch(calls: Call[], overrides: Record<string, () => Response> = {}): typeof fetch {
  const payload = { root: "/workspace", templates: [{ id: "blank", label: "Blank design" }], projects: [PROJECT] };
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const body = typeof init?.body === "string" ? init.body : "";
    calls.push({ url, method, body });
    const override = overrides[`${method} ${url.split("?")[0]}`];
    if (override) return override();
    if (url === "api/projects" && method === "GET") return Response.json(payload);
    if (url === "api/projects" && method === "POST") return Response.json({ name: "fresh", path: "/workspace/fresh", files: [{ path: "fresh.slate", name: "fresh.slate", size: 10, modified: 0 }] }, { status: 201 });
    if (url.startsWith("api/projects/import")) return Response.json({ name: "imported", path: "/workspace/imported", files: [] }, { status: 201 });
    if (url.startsWith("api/projects/demo/file")) return new Response('name "Home"');
    if (url.startsWith("api/projects/fresh/file")) return new Response('name "Fresh"');
    if (url.startsWith("api/fs/browse")) return Response.json({ path: "/home/user", parent: "/home", dirs: [{ name: "designs", path: "/home/user/designs" }] });
    return new Response("not found", { status: 404 });
  }) as typeof fetch;
}

const flush = async (): Promise<void> => {
  for (let index = 0; index < 5; index++) await new Promise((resolve) => setTimeout(resolve, 0));
};

interface Harness {
  container: HTMLElement;
  calls: Call[];
  opened: Array<{ project: string; path: string; text: string }>;
  toasts: string[];
  view: ReturnType<typeof createProjectsView>;
  wizard: () => HTMLElement | null;
}

async function setup(overrides: Record<string, () => Response> = {}): Promise<Harness> {
  const container = document.createElement("div") as unknown as HTMLElement;
  const calls: Call[] = [];
  const opened: Harness["opened"] = [];
  const toasts: string[] = [];
  const view = createProjectsView(
    container,
    {
      openFile: (project, path, text) => opened.push({ project, path, text }),
      active: () => (opened.length > 0 ? { project: opened[opened.length - 1].project, path: opened[opened.length - 1].path } : null),
      toast: (message) => toasts.push(message),
    },
    { request: fakeFetch(calls, overrides) },
  );
  await view.reload();
  return { container, calls, opened, toasts, view, wizard: () => document.querySelector(".wizard-backdrop") as HTMLElement | null };
}

const click = (element: Element | null | undefined): void => {
  if (!element) throw new Error("nothing to click");
  (element as HTMLElement).click();
};

describe("projects view", () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  test("lists projects and opens a design file", async () => {
    const h = await setup();
    expect(h.container.textContent).toContain("demo");
    expect(h.container.textContent).toContain("screens/home.slate");

    click([...h.container.querySelectorAll(".project-file")][0]);
    await flush();
    expect(h.opened).toEqual([{ project: "demo", path: "screens/home.slate", text: 'name "Home"' }]);
  });

  test("the new project wizard creates and opens one", async () => {
    const h = await setup();
    click([...h.container.querySelectorAll("button")].find((button) => button.textContent === "New project"));
    const dialog = h.wizard()?.querySelector(".wizard") as HTMLElement;
    expect(dialog).toBeTruthy();

    (dialog.querySelector("#wizard-new-name") as HTMLInputElement).value = "fresh";
    dialog.dispatchEvent(new (globalThis as unknown as { window: Window }).window.Event("submit"));
    await flush();

    expect(h.calls.some((call) => call.method === "POST" && call.url === "api/projects" && call.body.includes('"name":"fresh"'))).toBe(true);
    expect(h.opened[0]?.project).toBe("fresh");
    expect(h.wizard()).toBeNull();
  });

  test("the git import wizard clones a repository", async () => {
    const h = await setup();
    h.view.openWizard("git");
    const dialog = h.wizard()?.querySelector(".wizard") as HTMLElement;
    (dialog.querySelector("#wizard-git-url") as HTMLInputElement).value = "https://github.com/owner/repo.git";
    dialog.dispatchEvent(new (globalThis as unknown as { window: Window }).window.Event("submit"));
    await flush();

    const importCall = h.calls.find((call) => call.url === "api/projects/import" && call.method === "POST");
    expect(importCall).toBeTruthy();
    expect(JSON.parse(importCall!.body)).toMatchObject({ kind: "git", url: "https://github.com/owner/repo.git" });
  });

  test("the folder wizard browses and imports the picked folder", async () => {
    const h = await setup();
    h.view.openWizard("folder");
    await flush();
    const dialog = h.wizard()?.querySelector(".wizard") as HTMLElement;
    expect((dialog.querySelector(".folder-path") as HTMLInputElement).value).toBe("/home/user");

    click(dialog.querySelector(".folder-row"));
    await flush();
    expect(h.calls.filter((call) => call.url.startsWith("api/fs/browse")).length).toBe(2);

    dialog.dispatchEvent(new (globalThis as unknown as { window: Window }).window.Event("submit"));
    await flush();
    const importCall = h.calls.find((call) => call.url === "api/projects/import" && call.method === "POST");
    expect(JSON.parse(importCall!.body)).toMatchObject({ kind: "folder", path: "/home/user" });
  });

  test("errors are shown, not thrown", async () => {
    const h = await setup({ "POST api/projects": () => Response.json({ error: "already exists" }, { status: 400 }) });
    h.view.openWizard("new");
    const dialog = h.wizard()?.querySelector(".wizard") as HTMLElement;
    (dialog.querySelector("#wizard-new-name") as HTMLInputElement).value = "demo";
    dialog.dispatchEvent(new (globalThis as unknown as { window: Window }).window.Event("submit"));
    await flush();
    expect(dialog.querySelector(".wizard-status")?.textContent).toBe("already exists");
    expect(dialog.querySelector(".wizard-status")?.classList.contains("error")).toBe(true);
    expect(h.wizard()).not.toBeNull();
  });
});

describe("project helpers", () => {
  test("sizes are human readable", () => {
    expect(formatSize(512)).toBe("512 B");
    expect(formatSize(2048)).toBe("2.0 KB");
    expect(formatSize(5 * 1024 * 1024)).toBe("5.0 MB");
  });

  test("saving writes the file back to its project", async () => {
    const calls: Call[] = [];
    const request = fakeFetch(calls);
    // The fake answers reads; a save just needs the request to go out.
    await saveProjectFile("demo", "screens/home.slate", 'name "Home"', request);
    const put = calls.find((call) => call.method === "PUT");
    expect(put?.url).toBe("api/projects/demo/file?path=screens%2Fhome.slate");
    expect(put?.body).toBe('name "Home"');
  });
});
