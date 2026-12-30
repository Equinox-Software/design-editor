// Serves the workspace to the editor: one line of the table below per request.
// What the requests do is in workspace/, which also keeps every path a request
// can name inside the workspace or inside one project folder.

import { resolve } from "node:path";
import type { Framework } from "../src/core/components/components.ts";
import { codebaseScreens, connectCodebase, disconnectCodebase, drawCodebaseScreens, languageOf } from "../workspace/codebase.ts";
import { browseFolder, createProject, importCodebaseProject, importFolderProject, importGitProject } from "../workspace/create.ts";
import { listProjects, listTemplates, type ProjectInfo, projectsRoot, readProjectFile } from "../workspace/files.ts";
import {
  addBlankDesign,
  addDesigns,
  copyDesign,
  importDesigns,
  type NewDesign,
  removeDesign,
  removeProject,
  renameDesign,
  renameProject,
} from "../workspace/manage.ts";
import { ConflictError, contentVersion, writeProjectFile } from "../workspace/save.ts";
import { setLiveUrl, setLook, setProjectFramework, setTracking } from "../workspace/settings.ts";
import { projectCommit, projectFileAt, projectHistory, restoreCommit } from "../workspace/versions.ts";
import { jsonBody, sameOrigin } from "./http.ts";

type Body = Record<string, unknown>;

interface Call {
  root: string;
  /** What the `:words` of the route stand for. */
  project: string;
  hash: string;
  query: URLSearchParams;
  request: Request;
  body: () => Promise<Body>;
}

/** Answers with JSON, unless it makes the response itself. */
type Handler = (call: Call) => Promise<unknown>;

const TEXT = { "content-type": "text/plain; charset=utf-8" };
const textOf = (value: unknown): string => String(value ?? "");
const optional = (value: unknown): string | undefined => (typeof value === "string" && value.trim() ? value : undefined);

function designsOf(value: unknown): NewDesign[] {
  if (!Array.isArray(value)) throw new Error("designs must be a list");
  return (value as Array<Partial<NewDesign> | null>).map((design) => {
    if (typeof design?.path !== "string" || typeof design.text !== "string") throw new Error("a design needs a path and a text");
    return { path: design.path, text: design.text };
  });
}

async function importProject(root: string, body: Body): Promise<ProjectInfo> {
  const name = optional(body.name);
  const template = optional(body.template);
  const path = textOf(body.path);
  switch (body.kind) {
    case "git":
      return importGitProject(root, { url: textOf(body.url), name, template });
    case "folder":
      return importFolderProject(root, { path, name, template });
    case "codebase":
      return importCodebaseProject(root, { path, name, liveUrl: optional(body.liveUrl) });
    case "files":
      return importDesigns(root, { name: textOf(body.name), designs: designsOf(body.designs) });
    default:
      throw new Error('import kind must be "git", "folder", "codebase" or "files"');
  }
}

async function readFile({ root, project, query }: Call): Promise<Response> {
  const text = await readProjectFile(root, project, textOf(query.get("path")));
  return new Response(text, { headers: { ...TEXT, "x-slate-version": contentVersion(text), "cache-control": "no-store" } });
}

/** `x-slate-base` names the version the file was read as, "none" when it must not exist yet. */
async function writeFile({ root, project, query, request }: Call): Promise<unknown> {
  const path = textOf(query.get("path"));
  const text = await request.text();
  const base = request.headers.get("x-slate-base");
  const version = await writeProjectFile(root, project, path, text, base === null ? undefined : base === "none" ? null : base, textOf(query.get("note")));
  return { saved: true, project, path, version, content: contentVersion(text) };
}

const ROUTES: Record<string, Handler> = {
  // Folders for the folder picker (?path=).
  "GET /api/fs/browse": ({ query }) => browseFolder(textOf(query.get("path"))),

  "GET /api/projects": async ({ root }) => ({
    root: resolve(root),
    templates: (await listTemplates(root)).map(({ id, label, description, category }) => ({ id, label, description, category })),
    projects: await listProjects(root),
  }),
  "POST /api/projects": async ({ root, body }) => {
    const { name, template } = await body();
    return Response.json(await createProject(root, { name: textOf(name), template: template === undefined ? undefined : String(template) }), { status: 201 });
  },
  // Clones a git repository, copies a folder, links a codebase or takes the designs sent along.
  "POST /api/projects/import": async ({ root, body }) => Response.json(await importProject(root, await body()), { status: 201 }),

  // One file (?path=relative); &note= says what changed. Answers 409 when somebody else saved it.
  "GET /api/projects/:project/file": readFile,
  "PUT /api/projects/:project/file": writeFile,
  // Goes to the versions of the project, from where it can be restored.
  "DELETE /api/projects/:project/file": async ({ root, project, query }) => {
    await removeDesign(root, project, textOf(query.get("path")));
    return { removed: true };
  },
  "PUT /api/projects/:project/file/name": async ({ root, project, query, body }) => ({
    path: await renameDesign(root, project, textOf(query.get("path")), textOf((await body()).path)),
  }),
  "POST /api/projects/:project/file/copy": async ({ root, project, query }) => ({ path: await copyDesign(root, project, textOf(query.get("path"))) }),
  // Adds the `designs` of the body, or a blank one called `name`. Never replaces a file.
  "POST /api/projects/:project/files": async ({ root, project, body }) => {
    const { name, designs } = await body();
    return { paths: designs === undefined ? await addBlankDesign(root, project, textOf(name)) : await addDesigns(root, project, designsOf(designs)) };
  },

  "PUT /api/projects/:project/name": async ({ root, project, body }) => renameProject(root, project, textOf((await body()).name)),
  "DELETE /api/projects/:project": async ({ root, project }) => ({ trash: await removeProject(root, project) }),

  "POST /api/projects/:project/codebase": async ({ root, project, body }) => connectCodebase(root, project, textOf((await body()).path)),
  "DELETE /api/projects/:project/codebase": ({ root, project }) => disconnectCodebase(root, project),
  "GET /api/projects/:project/screens": ({ root, project, query }) => codebaseScreens(root, project, languageOf(query.get("lang")), query.get("fresh") === "1"),
  "POST /api/projects/:project/screens": async ({ root, project, body }) => drawCodebaseScreens(root, project, await body()),

  "PUT /api/projects/:project/live": async ({ root, project, body }) => setLiveUrl(root, project, textOf((await body()).url)),
  "PUT /api/projects/:project/framework": async ({ root, project, body }) => setProjectFramework(root, project, (await body()).framework as Framework),
  "PUT /api/projects/:project/look": async ({ root, project, body }) => setLook(root, project, (await body()).look ?? null),
  "PUT /api/projects/:project/tracking": async ({ root, project, body }) => setTracking(root, project, (await body()).sources),

  "GET /api/projects/:project/history": async ({ root, project, query }) => ({ entries: await projectHistory(root, project, query.get("path")) }),
  "GET /api/projects/:project/history/:hash": ({ root, project, hash }) => projectCommit(root, project, hash),
  "GET /api/projects/:project/history/:hash/file": async ({ root, project, hash, query }) =>
    new Response(await projectFileAt(root, project, hash, textOf(query.get("path"))), { headers: TEXT }),
  "POST /api/projects/:project/history/:hash/restore": async ({ root, project, hash }) => ({ restored: await restoreCommit(root, project, hash) }),
};

const PATTERNS = Object.entries(ROUTES).map(([route, handler]) => {
  const [method, path] = route.split(" ");
  return { method, handler, pattern: new RegExp(`^${path.replace(/:(\w+)/g, "(?<$1>[^/]+)")}/?$`) };
});

/** Handles the project routes; returns null when the path is not one of them. */
export async function handleProjectsRequest(request: Request, root: string = projectsRoot()): Promise<Response | null> {
  const { pathname, searchParams: query } = new URL(request.url);
  if (!pathname.startsWith("/api/projects") && pathname !== "/api/fs/browse") return null;

  try {
    if (!["GET", "HEAD"].includes(request.method) && !sameOrigin(request)) {
      return Response.json({ error: "cross-origin writes are not allowed" }, { status: 403 });
    }
    for (const { method, pattern, handler } of PATTERNS) {
      const match = method === request.method ? pattern.exec(pathname) : null;
      if (!match) continue;
      const { project = "", hash = "" } = match.groups ?? {};
      const answer = await handler({
        root,
        project: decodeURIComponent(project),
        hash: decodeURIComponent(hash),
        query,
        request,
        body: () => jsonBody(request),
      });
      return answer instanceof Response ? answer : Response.json(answer);
    }
    return new Response("Not found", { status: 404 });
  } catch (error) {
    if (error instanceof ConflictError) return Response.json({ error: error.message, version: error.version }, { status: 409 });
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}
