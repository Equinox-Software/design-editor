import { describe, expect, test } from "bun:test";
import type { ProjectInfo } from "../../src/api/projects.ts";
import { EXAMPLE_PROJECT_NAME, EXAMPLE_TEMPLATE, loadExampleProject } from "../../src/features/projects/example.ts";

const project = (overrides: Partial<ProjectInfo> = {}): ProjectInfo => ({
  name: EXAMPLE_PROJECT_NAME,
  path: `/workspace/${EXAMPLE_PROJECT_NAME}`,
  files: [{ path: "moonbox.slate", name: "moonbox.slate", size: 12, modified: 1 }],
  codebase: null,
  liveUrl: null,
  framework: null,
  look: null,
  tracking: [],
  ...overrides,
});

function json(value: unknown, status = 200): Response {
  return Response.json(value, { status, headers: { "content-type": "application/json" } });
}

describe("example project for the introduction", () => {
  test("creates the example project when the workspace has none, then reads its design", async () => {
    const requests: Array<{ url: string; method: string; body?: string }> = [];
    const request = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      requests.push({ url, method, body: typeof init?.body === "string" ? init.body : undefined });
      if (url === "api/projects" && method === "GET") return json({ root: "/workspace", templates: [], projects: [] });
      if (url === "api/projects" && method === "POST") return json(project(), 201);
      if (url === "api/projects/example-project/file?path=moonbox.slate") return new Response('name "moonbox"', { headers: { "x-slate-version": "v1" } });
      return new Response("not found", { status: 404 });
    }) as typeof fetch;

    const found = await loadExampleProject(request);
    expect(found).toEqual({ project: EXAMPLE_PROJECT_NAME, path: "moonbox.slate", text: 'name "moonbox"', version: "v1" });
    expect(requests.filter((entry) => entry.method === "POST")).toHaveLength(1);
    expect(JSON.parse(requests.find((entry) => entry.method === "POST")!.body!)).toEqual({
      name: EXAMPLE_PROJECT_NAME,
      template: EXAMPLE_TEMPLATE,
    });
  });

  test("reuses an example project that already exists", async () => {
    let created = 0;
    const request = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "api/projects") {
        if ((init?.method ?? "GET") === "POST") created += 1;
        return json({
          root: "/workspace",
          templates: [],
          projects: [project({ files: [{ path: "cover.slate", name: "cover.slate", size: 8, modified: 1 }] })],
        });
      }
      if (url === "api/projects/example-project/file?path=cover.slate") return new Response('name "Cover"');
      return new Response("not found", { status: 404 });
    }) as typeof fetch;

    const found = await loadExampleProject(request);
    expect(created).toBe(0);
    expect(found).toMatchObject({ project: EXAMPLE_PROJECT_NAME, path: "cover.slate", text: 'name "Cover"', version: null });
  });

  test("returns null when the workspace is not reachable", async () => {
    const request = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    expect(await loadExampleProject(request)).toBeNull();
  });
});
