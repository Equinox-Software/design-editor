import { beforeEach, describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import type { HistoryEntry, ProjectInfo } from "../../src/api/projects.ts";
import type { ProjectHooks } from "../../src/features/projects/context.ts";

function setupDom(): void {
  const window = new Window();
  (globalThis as unknown as { document: Document }).document = window.document as unknown as Document;
  (globalThis as unknown as { window: unknown }).window = window;
  (globalThis as unknown as { Event: unknown }).Event = window.Event;
}
setupDom();
const { createProjectsView } = await import("../../src/features/projects/projects.ts");
const { saveProjectFile } = await import("../../src/api/projects.ts");
const { formatRelativeDate, formatSize } = await import("../../src/ui/readable.ts");

const PROJECT: ProjectInfo = {
  name: "demo",
  path: "/workspace/demo",
  files: [{ path: "screens/home.slate", name: "home.slate", size: 2048, modified: 0 }],
  codebase: null,
};

const LINKED: ProjectInfo = {
  name: "linked",
  path: "/workspace/linked",
  files: [],
  codebase: { path: "/code/app", name: "app", connectedAt: "2026-01-01T00:00:00.000Z", exists: true },
};

const HISTORY: HistoryEntry[] = [
  { hash: "aaa1111222233334444555", short: "aaa1111", subject: "Save home.slate", author: "Test", date: new Date().toISOString() },
  { hash: "bbb1111222233334444555", short: "bbb1111", subject: "Create workspace", author: "Test", date: new Date(Date.now() - 3_600_000).toISOString() },
];

const PATCH = 'diff --git a/screens/home.slate b/screens/home.slate\n+name "Home"';

interface Call {
  url: string;
  method: string;
  body: string;
}

function fakeFetch(calls: Call[], overrides: Record<string, () => Response> = {}): typeof fetch {
  const templates = [
    { id: "blank", label: "Blank design", description: "An empty Home screen." },
    { id: "egui-app", label: "Rust egui app", description: "A desktop window with a sidebar." },
  ];
  const payload = { root: "/workspace", templates, projects: [PROJECT, LINKED] };
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const body = typeof init?.body === "string" ? init.body : "";
    calls.push({ url, method, body });
    const override = overrides[`${method} ${url.split("?")[0]}`];
    if (override) return override();
    if (url === "api/projects" && method === "GET") return Response.json(payload);
    if (url === "api/projects" && method === "POST")
      return Response.json(
        { name: "fresh", path: "/workspace/fresh", files: [{ path: "fresh.slate", name: "fresh.slate", size: 10, modified: 0 }] },
        { status: 201 },
      );
    if (url.startsWith("api/projects/import")) return Response.json({ name: "imported", path: "/workspace/imported", files: [] }, { status: 201 });
    if (url === "api/projects/demo/framework" && method === "PUT") return Response.json({ ...PROJECT, framework: JSON.parse(body).framework });
    if (url === "api/projects/demo/history" && method === "GET") return Response.json({ entries: HISTORY });
    if (url.startsWith("api/projects/demo/history/") && method === "GET") return Response.json({ entry: HISTORY[0], files: [], patch: PATCH });
    if (url.endsWith("/restore") && method === "POST") return Response.json({ restored: HISTORY[1] });
    if (url === "api/projects/demo/codebase" && method === "POST")
      return Response.json({ ...PROJECT, codebase: { path: "/home/user", name: "user", connectedAt: "", exists: true } });
    if (url === "api/projects/linked/codebase" && method === "DELETE") return Response.json({ ...LINKED, codebase: null });
    if (url.startsWith("api/projects/demo/file") && method === "PUT")
      return Response.json({ saved: true, project: "demo", path: "screens/home.slate", version: HISTORY[0] });
    if (url.startsWith("api/projects/demo/file")) return new Response('name "Home"');
    if (url.startsWith("api/projects/fresh/file")) return new Response('name "Fresh"');
    if (url.startsWith("api/fs/browse"))
      return Response.json({ path: "/home/user", parent: "/home", dirs: [{ name: "designs", path: "/home/user/designs" }], designs: 1 });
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

async function setup(overrides: Record<string, () => Response> = {}, extraHooks: Partial<ProjectHooks> = {}): Promise<Harness> {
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
      ...extraHooks,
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

const button = (scope: ParentNode, label: string): HTMLButtonElement | undefined =>
  [...scope.querySelectorAll("button")].find((candidate) => candidate.textContent === label || candidate.getAttribute("aria-label") === label) as
    HTMLButtonElement | undefined;

describe("projects view", () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  test("lists projects and opens a design file", async () => {
    const h = await setup();
    expect(h.container.textContent).toContain("demo");
    expect(h.container.textContent).toContain("2 projects");
    expect(h.container.textContent).toContain("screens/home");

    click([...h.container.querySelectorAll(".project-file")][0]);
    await flush();
    expect(h.opened).toEqual([{ project: "demo", path: "screens/home.slate", text: 'name "Home"' }]);
  });

  test("the new project wizard creates and opens one", async () => {
    const h = await setup();
    click(button(h.container, "New project"));
    const dialog = h.wizard()?.querySelector(".wizard") as HTMLElement;
    expect(dialog).toBeTruthy();

    (dialog.querySelector("#wizard-new-name") as HTMLInputElement).value = "fresh";
    dialog.dispatchEvent(new (globalThis as unknown as { window: Window }).window.Event("submit"));
    await flush();

    expect(h.calls.some((call) => call.method === "POST" && call.url === "api/projects" && call.body.includes('"name":"fresh"'))).toBe(true);
    expect(h.opened[0]?.project).toBe("fresh");
    expect(h.wizard()).toBeNull();
  });

  test("the template cards pick the starter, blank by default", async () => {
    const h = await setup();
    click(button(h.container, "New project"));
    const dialog = h.wizard()?.querySelector(".wizard") as HTMLElement;
    const cards = [...dialog.querySelectorAll<HTMLElement>(".template-card")];
    expect(cards.map((card) => card.textContent)).toEqual(["Blank designAn empty Home screen.", "Rust egui appA desktop window with a sidebar."]);
    expect(cards[0].getAttribute("aria-checked")).toBe("true");

    click(cards[1]);
    expect(cards[1].getAttribute("aria-checked")).toBe("true");
    expect(cards[0].getAttribute("aria-checked")).toBe("false");

    (dialog.querySelector("#wizard-new-name") as HTMLInputElement).value = "fresh";
    dialog.dispatchEvent(new (globalThis as unknown as { window: Window }).window.Event("submit"));
    await flush();
    expect(JSON.parse(h.calls.find((call) => call.method === "POST" && call.url === "api/projects")!.body)).toMatchObject({ template: "egui-app" });
  });

  test("the template gallery groups by use case and filters by search", async () => {
    document.body.replaceChildren();
    const templates = [
      { id: "shop-flow", label: "Shop flow", description: "Linked screens", category: "mobile" },
      { id: "dashboard", label: "Operations dashboard", description: "Cards and chart", category: "dashboard" },
      { id: "search-form", label: "Search form", description: "MUI controls", category: "form" },
      { id: "custom:brand", label: "Brand kit", description: "Your own template", category: "custom" },
    ];
    const request = (async (input: RequestInfo | URL) => {
      if (String(input) === "api/projects") return Response.json({ root: "/workspace", templates, projects: [] });
      return new Response("not found", { status: 404 });
    }) as typeof fetch;
    const container = document.createElement("div");
    const view = createProjectsView(container, { openFile: () => {}, active: () => null, toast: () => {} }, { request });
    await view.reload();
    view.openWizard("new");
    const dialog = document.querySelector(".wizard") as HTMLElement;
    expect([...dialog.querySelectorAll(".template-group-title")].map((entry) => entry.textContent)).toEqual([
      "Mobile app",
      "Dashboard",
      "Form flow",
      "Your templates",
    ]);
    expect(dialog.querySelector(".template-count")?.textContent).toBe("4 templates");
    const visible = () =>
      [...dialog.querySelectorAll<HTMLElement>(".template-card")].filter((card) => !card.classList.contains("hidden")).map((card) => card.dataset.template);
    expect(visible()).toEqual(["shop-flow", "dashboard", "search-form", "custom:brand"]);
    const search = dialog.querySelector(".template-search") as HTMLInputElement;
    search.value = "chart";
    search.dispatchEvent(new (globalThis as unknown as { window: Window }).window.Event("input"));
    expect(visible()).toEqual(["dashboard"]);
    expect(dialog.querySelector(".template-count")?.textContent).toBe("1 of 4");
    search.value = "nothing matches";
    search.dispatchEvent(new (globalThis as unknown as { window: Window }).window.Event("input"));
    expect(visible()).toEqual([]);
    expect(dialog.querySelector(".template-empty")?.classList.contains("hidden")).toBe(false);
  });

  test("the git import wizard clones a repository", async () => {
    const h = await setup();
    h.view.openWizard("git");
    const dialog = h.wizard()?.querySelector(".wizard") as HTMLElement;
    (dialog.querySelector("#wizard-git-url") as HTMLInputElement).value = "https://github.com/owner/repo.git";
    const starter = dialog.querySelector("#wizard-import-template") as HTMLSelectElement;
    expect(starter.value).toBe("");
    starter.value = "egui-app";
    starter.dispatchEvent(new (globalThis as unknown as { window: Window }).window.Event("change"));
    dialog.dispatchEvent(new (globalThis as unknown as { window: Window }).window.Event("submit"));
    await flush();

    const importCall = h.calls.find((call) => call.url === "api/projects/import" && call.method === "POST");
    expect(importCall).toBeTruthy();
    expect(JSON.parse(importCall!.body)).toMatchObject({ kind: "git", url: "https://github.com/owner/repo.git", template: "egui-app" });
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
    expect(dialog.querySelector(".wizard-status")?.textContent).toContain("already exists");
    expect(dialog.querySelector(".wizard-status")?.classList.contains("alert-error")).toBe(true);
    expect(h.wizard()).not.toBeNull();
  });

  test("a workspace's history unfolds, shows a diff and restores a version", async () => {
    const h = await setup();
    click(button(h.container, "History"));
    await flush();

    expect(h.calls.some((call) => call.url === "api/projects/demo/history")).toBe(true);
    expect(h.container.textContent).toContain("Save home.slate");
    expect(h.container.textContent).toContain("Create workspace");

    click(button(h.container, "Diff"));
    await flush();
    expect(h.calls.some((call) => call.url === `api/projects/demo/history/${HISTORY[0].hash}`)).toBe(true);
    expect(h.container.querySelector(".history-diff")?.textContent).toContain("diff --git");

    const restore = button(h.container, `Restore version ${HISTORY[0].short}`);
    click(restore);
    expect(restore?.textContent).toBe("Confirm");
    click(restore);
    await flush();
    expect(h.calls.some((call) => call.method === "POST" && call.url === `api/projects/demo/history/${HISTORY[0].hash}/restore`)).toBe(true);
    expect(h.toasts.some((toast) => toast.includes("Restored aaa1111"))).toBe(true);
  });

  test("shows shimmering layout boxes while projects load", async () => {
    const container = document.createElement("div") as unknown as HTMLElement;
    let finish: ((response: Response) => void) | null = null;
    const request = (async () => new Promise<Response>((resolve) => (finish = resolve))) as unknown as typeof fetch;
    const view = createProjectsView(container, { openFile: () => {}, active: () => null, toast: () => {} }, { request });
    const loading = view.reload();
    expect(container.querySelector(".skeleton-projects")).toBeTruthy();
    expect(container.querySelectorAll(".skeleton-card").length).toBe(3);
    expect(container.querySelectorAll(".skeleton-avatar").length).toBe(3);
    expect(container.querySelectorAll(".skeleton-files").length).toBe(3);
    finish!(Response.json({ root: "/workspace", templates: [], projects: [PROJECT] }));
    await loading;
    expect(container.querySelector(".skeleton-projects")).toBeNull();
    expect(container.textContent).toContain("demo");
  });

  test("the project framework is chosen in the project settings", async () => {
    const asked: Array<{ project: string; framework: string }> = [];
    const h = await setup(
      {},
      {
        confirmFrameworkChange: async (project, framework) => {
          asked.push({ project: project.name, framework });
          return true;
        },
      },
    );
    const card = [...h.container.querySelectorAll(".project-card")].find((item) => item.textContent?.includes("demo")) as HTMLElement;
    const select = card.querySelector(".project-framework") as HTMLSelectElement;
    expect(select.value).toBe("mui");
    select.value = "egui";
    select.dispatchEvent(new (globalThis as unknown as { window: Window }).window.Event("change"));
    await flush();

    expect(asked).toEqual([{ project: "demo", framework: "egui" }]);
    const put = h.calls.find((call) => call.method === "PUT" && call.url === "api/projects/demo/framework");
    expect(put && JSON.parse(put.body)).toEqual({ framework: "egui" });
    expect(h.toasts.some((toast) => toast.includes("egui"))).toBe(true);
  });

  test("cancelling the framework warning keeps the old framework", async () => {
    const h = await setup({}, { confirmFrameworkChange: async () => false });
    const card = [...h.container.querySelectorAll(".project-card")].find((item) => item.textContent?.includes("demo")) as HTMLElement;
    const select = card.querySelector(".project-framework") as HTMLSelectElement;
    select.value = "daisyui";
    select.dispatchEvent(new (globalThis as unknown as { window: Window }).window.Event("change"));
    await flush();

    expect(h.calls.some((call) => call.method === "PUT" && call.url === "api/projects/demo/framework")).toBe(false);
    expect(select.value).toBe("mui");
  });

  test("a codebase is connected through the folder picker", async () => {
    const h = await setup();
    click(button(h.container, "Connect codebase"));
    await flush();

    const picker = document.querySelector(".codebase-picker") as HTMLElement;
    expect(picker).toBeTruthy();
    expect(picker.querySelector(".folder-path")).toBeTruthy();
    click(button(picker, "Connect"));
    await flush();

    const post = h.calls.find((call) => call.method === "POST" && call.url === "api/projects/demo/codebase");
    expect(post && JSON.parse(post.body)).toEqual({ path: "/home/user" });
    expect(document.querySelector(".codebase-picker")).toBeNull();
  });

  test("a connected codebase can be disconnected", async () => {
    const h = await setup();
    const linked = [...h.container.querySelectorAll(".project-card")].find((card) => card.textContent?.includes("linked")) as HTMLElement;
    expect(linked.textContent).toContain("/code/app");
    click(button(linked, "Disconnect"));
    await flush();
    expect(h.calls.some((call) => call.method === "DELETE" && call.url === "api/projects/linked/codebase")).toBe(true);
    expect(h.toasts.some((toast) => toast.includes("Disconnected"))).toBe(true);
  });

  test("the overview summarises the workspace and marks the open design", async () => {
    const h = await setup({}, { active: () => ({ project: "demo", path: "screens/home.slate" }) });
    const summary = h.container.querySelector(".projects-summary")!;
    expect(summary.querySelector(".projects-count")?.textContent).toBe("2 projects");
    expect(summary.querySelector(".projects-design-count")?.textContent).toBe("1 design");
    expect(summary.querySelector(".projects-root")?.textContent).toBe("/workspace");
    expect(h.container.querySelector(".projects-refresh")?.getAttribute("aria-label")).toBe("Refresh projects");

    const cards = [...h.container.querySelectorAll<HTMLElement>(".project-card")];
    expect(cards).toHaveLength(2);
    const demo = cards[0];
    expect(demo.classList.contains("active")).toBe(true);
    expect(demo.querySelector(".project-avatar")?.textContent).toBe("D");
    expect(demo.querySelector(".project-meta")?.textContent).toBe("1 design");
    expect(demo.querySelector(".project-open-chip")?.textContent).toBe("Open");
    const file = demo.querySelector<HTMLButtonElement>(".project-file")!;
    expect(file.classList.contains("active")).toBe(true);
    expect(file.getAttribute("aria-current")).toBe("true");
    expect(file.querySelector(".project-file-icon")).toBeTruthy();
    expect(file.textContent).toBe("screens/home");
    expect(file.title).toBe("/workspace/demo/screens/home.slate · 2.0 KB");
    expect(demo.querySelector(".project-details .project-settings")).toBeTruthy();

    const linked = cards[1];
    expect(linked.classList.contains("active")).toBe(false);
    expect(linked.querySelector(".project-avatar")?.textContent).toBe("L");
    expect(linked.querySelector(".project-empty")?.textContent).toBe("No designs yet. Drop files here or start a new one.");
    expect(linked.querySelector(".project-codebase .codebase-label")?.textContent).toBe("Codebase");
    expect(linked.querySelector(".project-codebase .codebase-path")?.textContent).toBe("/code/app");
    expect([...linked.querySelectorAll(".project-row-actions button")].map((entry) => entry.getAttribute("aria-label"))).toEqual(["Change", "Disconnect"]);
  });

  test("an empty workspace shows a friendly first-run state", async () => {
    const h = await setup({ "GET api/projects": () => Response.json({ root: "/workspace", templates: [], projects: [] }) });
    expect(h.container.querySelector(".projects-count")?.textContent).toBe("0 projects");
    expect(h.container.querySelector(".projects-design-count")?.textContent).toBe("0 designs");
    expect(h.container.querySelector(".projects-list")).toBeNull();
    expect(h.container.querySelector(".projects-empty-title")?.textContent).toBe("No projects yet");
    expect(h.container.querySelector(".projects-empty-copy")?.textContent).toContain("drop design files here");
    expect(h.container.querySelector(".projects-empty-mark")?.getAttribute("src")).toBe("./favicon.svg");
  });

  test("a single-file page explains that projects need the server", async () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, "location");
    Object.defineProperty(globalThis, "location", { value: { protocol: "file:" }, configurable: true, writable: true });
    try {
      const h = await setup({ "GET api/projects": () => Response.json({ error: "offline" }, { status: 503 }) });
      expect(h.container.querySelector(".projects-offline-title")?.textContent).toBe("Projects need the local server");
      expect(h.container.querySelector(".projects-offline-command")?.textContent).toBe("bun run dev");
      expect(h.container.querySelector(".projects-offline-text")?.textContent).toContain("Workspace projects, versions and codebases need the Slate server");
      expect(h.container.querySelector(".projects-error")).toBeNull();
      expect(h.container.querySelector(".projects-actions")).toBeNull();
      expect(h.calls).toEqual([]);
    } finally {
      if (descriptor) Object.defineProperty(globalThis, "location", descriptor);
      else delete (globalThis as unknown as { location?: unknown }).location;
    }
  });

  test("a load error offers a retry that reloads the workspace", async () => {
    let attempts = 0;
    const payload = { root: "/workspace", templates: [], projects: [PROJECT] };
    const request = (async () => {
      attempts += 1;
      return attempts === 1 ? Response.json({ error: "server offline" }, { status: 503 }) : Response.json(payload);
    }) as unknown as typeof fetch;
    const container = document.createElement("div") as unknown as HTMLElement;
    const view = createProjectsView(container, { openFile: () => {}, active: () => null, toast: () => {} }, { request });
    await view.reload();
    expect(container.querySelector(".alert-error")?.textContent).toContain("Could not load projects: server offline");
    click(button(container, "Try again"));
    await flush();
    expect(attempts).toBe(2);
    expect(container.querySelector(".projects-error")).toBeNull();
    expect(container.textContent).toContain("demo");
  });

  test("a live app address can be opened, edited and cancelled", async () => {
    const opened: string[] = [];
    const live = { ...PROJECT, liveUrl: "http://localhost:3000" };
    const h = await setup(
      { "GET api/projects": () => Response.json({ root: "/workspace", templates: [], projects: [live, LINKED] }) },
      { openLive: (url) => opened.push(url) },
    );
    const card = h.container.querySelector<HTMLElement>(".project-card")!;
    const row = card.querySelector(".project-live")!;
    expect(row.querySelector(".codebase-label")?.textContent).toBe("Live app");
    expect(row.querySelector(".project-live-url")?.textContent).toBe("http://localhost:3000");
    click(button(row, "Open live app"));
    expect(opened).toEqual(["http://localhost:3000"]);

    click(row.querySelector(`[aria-label="Change the address"]`));
    const form = card.querySelector<HTMLFormElement>(".project-live-form")!;
    expect(form.querySelector("input")?.value).toBe("http://localhost:3000");
    click(button(form, "Cancel"));
    expect(card.querySelector(".project-live-form")).toBeNull();
    expect(button(row, "Open live app")).toBeTruthy();

    click(row.querySelector(`[aria-label="Change the address"]`));
    const edit = card.querySelector<HTMLFormElement>(".project-live-form")!;
    edit.querySelector("input")!.value = "http://localhost:4000";
    edit.dispatchEvent(new (globalThis as unknown as { window: Window }).window.Event("submit"));
    await flush();
    const put = h.calls.find((call) => call.method === "PUT" && call.url === "api/projects/demo/live");
    expect(put && JSON.parse(put.body)).toEqual({ url: "http://localhost:4000" });
  });

  test("history separates commit details from its actions", async () => {
    const h = await setup();
    click(button(h.container, "History"));
    await flush();
    const entry = h.container.querySelector<HTMLElement>(".history-entry")!;
    expect(entry.querySelector(".history-main .history-hash")?.textContent).toBe("aaa1111");
    expect(entry.querySelector(".history-main .history-subject")?.textContent).toBe("Save home.slate");
    expect(entry.querySelector(".history-main .history-date")?.textContent).toBe("just now");
    expect([...entry.querySelectorAll(".history-actions button")].map((item) => item.getAttribute("aria-label"))).toEqual(["Diff", "Restore version aaa1111"]);
    expect(h.container.querySelector(".projects-summary .projects-count")?.textContent).toBe("2 projects");
  });
});

describe("managing projects", () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  const menuItem = (label: string): HTMLButtonElement | undefined =>
    [...document.querySelectorAll<HTMLButtonElement>(".menu button")].find((entry) => entry.querySelector("span")?.textContent === label);
  const openDialog = (): HTMLElement => document.querySelector("dialog.ask") as HTMLElement;
  const answerName = async (name: string): Promise<void> => {
    openDialog().querySelector("input")!.value = name;
    openDialog()
      .querySelector("form")!
      .dispatchEvent(new (globalThis as unknown as { window: Window }).window.Event("submit") as unknown as Event);
    await flush();
  };
  const pick = async (h: Harness, more: string, label: string): Promise<void> => {
    click(h.container.querySelector(`[aria-label="More for ${more}"]`));
    click(menuItem(label));
    await flush();
  };

  test("a design is renamed, and the open one follows", async () => {
    const moves: unknown[] = [];
    const h = await setup(
      { "PUT api/projects/demo/file/name": () => Response.json({ path: "screens/start.slate" }) },
      { moved: (from, to) => moves.push([from, to]) },
    );
    await pick(h, "screens/home", "Rename…");
    expect(openDialog().querySelector("input")!.value).toBe("screens/home");
    await answerName("screens/start");
    const put = h.calls.find((call) => call.method === "PUT")!;
    expect([put.url, JSON.parse(put.body)]).toEqual(["api/projects/demo/file/name?path=screens%2Fhome.slate", { path: "screens/start" }]);
    expect(moves).toEqual([
      [
        { project: "demo", path: "screens/home.slate" },
        { project: "demo", path: "screens/start.slate" },
      ],
    ]);
  });

  test("a project cannot take the name of another one", async () => {
    const h = await setup();
    await pick(h, "demo", "Rename…");
    await answerName("Linked");
    expect(openDialog().querySelector("input")!.validationMessage).toContain("already a project");
    expect(h.calls.some((call) => call.method === "PUT")).toBe(false);
  });

  test("removing a project asks first and says where it went", async () => {
    const moves: unknown[] = [];
    const h = await setup(
      { "DELETE api/projects/linked": () => Response.json({ trash: "/workspace/.trash/linked" }) },
      { moved: (from, to) => moves.push([from, to]) },
    );
    await pick(h, "linked", "Remove…");
    expect(openDialog().textContent).toContain("The connected code stays as it is.");
    expect(h.calls.some((call) => call.method === "DELETE")).toBe(false);
    click(button(openDialog(), "Remove"));
    await flush();
    expect(moves).toEqual([[{ project: "linked" }, null]]);
    expect(h.toasts).toContain("Removed linked. It is kept in /workspace/.trash/linked");
  });

  test("the open design can be added only while it belongs to no project", async () => {
    const h = await setup(
      { "POST api/projects/demo/files": () => Response.json({ paths: ["Sketch.slate"] }) },
      { looseDesign: () => ({ name: "Sketch", text: 'name "Sketch"' }) },
    );
    await pick(h, "demo", "Add the open design");
    const post = h.calls.find((call) => call.url === "api/projects/demo/files")!;
    expect(JSON.parse(post.body)).toEqual({ designs: [{ path: "Sketch", text: 'name "Sketch"' }] });
    expect(h.opened[0]?.path).toBe("Sketch.slate");

    const other = await setup({}, { looseDesign: () => null });
    click(other.container.querySelector('[aria-label="More for demo"]'));
    expect([...document.querySelectorAll(".menu:not(.hidden) button span")].map((entry) => entry.textContent)).not.toContain("Add the open design");
  });

  test("many projects are searched by their name and by their designs", async () => {
    const projects = ["alpha", "beta", "gamma", "delta"].map((name, index) => ({
      ...PROJECT,
      name,
      files: [1, 2].map((part) => ({ path: `${name}-${part}.slate`, name: `${name}-${part}.slate`, size: 1, modified: index * 1000 + 1 })),
    }));
    const h = await setup(
      { "GET api/projects": () => Response.json({ root: "/workspace", templates: [], projects }) },
      { active: () => ({ project: "beta", path: "x" }) },
    );
    const names = (): Array<string | null> => [...h.container.querySelectorAll(".project-name")].map((entry) => entry.textContent);
    expect(names()).toEqual(["beta", "delta", "gamma", "alpha"]);
    const search = h.container.querySelector<HTMLInputElement>(".projects-search")!;
    const find = (query: string): void => {
      search.value = query;
      search.dispatchEvent(new (globalThis as unknown as { window: Window }).window.Event("input") as unknown as Event);
    };
    find("gamma-2");
    expect([names(), h.container.querySelectorAll(".project-file").length]).toEqual([["gamma"], 1]);
    find("nothing");
    expect(h.container.querySelector(".projects-list")?.textContent).toBe("No project or design has that in its name.");
  });

  test("a long list of designs is cut until somebody asks for the rest", async () => {
    const files = Array.from({ length: 12 }, (_, index) => ({ path: `s${index}.slate`, name: `s${index}.slate`, size: 1, modified: 1 }));
    const h = await setup(
      { "GET api/projects": () => Response.json({ root: "/workspace", templates: [], projects: [{ ...PROJECT, files }] }) },
      { active: () => ({ project: "demo", path: "s9.slate" }) },
    );
    expect(h.container.querySelectorAll(".project-file")).toHaveLength(7);
    click(button(h.container, "Show all 12"));
    expect(h.container.querySelectorAll(".project-file")).toHaveLength(12);
  });

  test("dropped files become a project named after the first one", async () => {
    const h = await setup();
    const form = JSON.stringify({ type: "VerticalLayout", elements: [{ type: "Label", text: "Hi" }] });
    h.view.openWizard("files", [new File([form], "order.ui.json"), new File(['name "B"\n'], "b.slate"), new File(["x"], "photo.txt.exe")]);
    await flush();
    const dialog = h.wizard()!.querySelector(".wizard") as HTMLElement;
    expect([...dialog.querySelectorAll(".picked-file > span")].map((entry) => entry.textContent)).toEqual(["order.slate", "b.slate"]);
    expect(dialog.querySelector(".picked-problems")?.textContent).toContain("photo.txt.exe is neither");
    expect(dialog.querySelector<HTMLInputElement>("#wizard-files-name")!.value).toBe("order");
    dialog.dispatchEvent(new (globalThis as unknown as { window: Window }).window.Event("submit") as unknown as Event);
    await flush();
    const body = JSON.parse(h.calls.find((call) => call.url === "api/projects/import")!.body) as {
      kind: string;
      name: string;
      designs: Array<{ path: string; text: string }>;
    };
    expect([body.kind, body.name, body.designs.map(({ path }) => path)]).toEqual(["files", "order", ["order.slate", "b.slate"]]);
    expect(body.designs[0].text).toContain('name "order"');
  });

  test("a suggested name follows its source, a typed one stays", async () => {
    const h = await setup();
    h.view.openWizard("git");
    const dialog = h.wizard()!.querySelector(".wizard") as HTMLElement;
    const type = (id: string, value: string): void => {
      const input = dialog.querySelector<HTMLInputElement>(id)!;
      input.value = value;
      input.dispatchEvent(new (globalThis as unknown as { window: Window }).window.Event("input") as unknown as Event);
    };
    type("#wizard-git-url", "https://example.com/team/demo.git");
    expect(dialog.querySelector<HTMLInputElement>("#wizard-git-name")!.value).toBe("demo");
    expect(dialog.querySelector(".wizard-status")?.textContent).toContain("already a project");
    click(dialog.querySelector("[data-mode=files]"));
    expect(dialog.querySelector<HTMLInputElement>("#wizard-files-name")!.value).toBe("");
    type("#wizard-files-name", "mine");
    click(dialog.querySelector("[data-mode=git]"));
    type("#wizard-git-url", "https://example.com/team/other.git");
    expect(dialog.querySelector<HTMLInputElement>("#wizard-git-name")!.value).toBe("mine");
  });
});

describe("project helpers", () => {
  test("sizes are human readable", () => {
    expect(formatSize(512)).toBe("512 B");
    expect(formatSize(2048)).toBe("2.0 KB");
    expect(formatSize(5 * 1024 * 1024)).toBe("5.0 MB");
  });

  test("dates are relative", () => {
    const now = Date.parse("2026-06-01T12:00:00Z");
    expect(formatRelativeDate("2026-06-01T11:59:30Z", now)).toBe("just now");
    expect(formatRelativeDate("2026-06-01T11:55:00Z", now)).toBe("5 min ago");
    expect(formatRelativeDate("2026-06-01T10:00:00Z", now)).toBe("2 h ago");
    expect(formatRelativeDate("2026-05-29T12:00:00Z", now)).toBe("3 d ago");
    expect(formatRelativeDate("not a date", now)).toBe("");
  });

  test("saving writes the file back to its project", async () => {
    const calls: Call[] = [];
    const request = fakeFetch(calls);
    const result = await saveProjectFile("demo", "screens/home.slate", 'name "Home"', undefined, "Larger text", request);
    const put = calls.find((call) => call.method === "PUT");
    expect(put?.url).toBe("api/projects/demo/file?path=screens%2Fhome.slate&note=Larger%20text");
    expect(put?.body).toBe('name "Home"');
    expect(result.version?.short).toBe("aaa1111");
  });
});
