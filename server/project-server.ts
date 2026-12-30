// Serves the workspace to the editor: one line of the table below per request.
// What the requests do is in workspace/, which also keeps every path a request
// can name inside the workspace or inside one project folder.

import { resolve } from "node:path";
import type { Framework } from "../src/core/components/components.ts";
import { codebaseScreens, connectCodebase, disconnectCodebase, drawCodebaseScreens, languageOf } from "../workspace/projects/codebase.ts";
import { projectsRoot } from "../workspace/paths.ts";
import { createProject } from "../workspace/projects/create.ts";
import { addBlankDesign, addDesigns, copyDesign, designsFrom, removeDesign, renameDesign } from "../workspace/projects/designs.ts";
import { browseFolder } from "../workspace/projects/folders.ts";
import { importProject } from "../workspace/projects/import.ts";
import { removeProject, renameProject } from "../workspace/projects/manage.ts";
import { listProjects, readProjectFile } from "../workspace/projects/projects.ts";
import { listTemplates } from "../workspace/projects/templates.ts";
import { ConflictError, contentVersion, writeProjectFile } from "../workspace/versions/save.ts";
import { setLiveUrl, setLook, setProjectFramework, setTracking } from "../workspace/projects/settings.ts";
import { projectCommit, projectFileAt, projectHistory, restoreCommit } from "../workspace/versions/history.ts";

import { createRouter, onlyOwnWrites } from "./router.ts";

const TEXT = { "content-type": "text/plain; charset=utf-8" };
const textOf = (value: unknown): string => String(value ?? "");

/** `base` names the version the file was read as, "none" when it must not exist yet. */
async function saveFile(root: string, project: string, path: string, text: string, base: string | null, note: string): Promise<object> {
  const version = await writeProjectFile(root, project, path, text, base === null ? undefined : base === "none" ? null : base, note);
  return { saved: true, project, path, version, content: contentVersion(text) };
}

const route = createRouter<{ root: string }>(
  {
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
    "GET /api/projects/:project/file": async ({ root, params, query }) => {
      const text = await readProjectFile(root, params.project, textOf(query.get("path")));
      return new Response(text, { headers: { ...TEXT, "x-slate-version": contentVersion(text), "cache-control": "no-store" } });
    },
    "PUT /api/projects/:project/file": async ({ root, params, query, request }) =>
      saveFile(root, params.project, textOf(query.get("path")), await request.text(), request.headers.get("x-slate-base"), textOf(query.get("note"))),
    // Goes to the versions of the project, from where it can be restored.
    "DELETE /api/projects/:project/file": async ({ root, params, query }) => {
      await removeDesign(root, params.project, textOf(query.get("path")));
      return { removed: true };
    },
    "PUT /api/projects/:project/file/name": async ({ root, params, query, body }) => ({
      path: await renameDesign(root, params.project, textOf(query.get("path")), textOf((await body()).path)),
    }),
    "POST /api/projects/:project/file/copy": async ({ root, params, query }) => ({ path: await copyDesign(root, params.project, textOf(query.get("path"))) }),
    // Adds the `designs` of the body, or a blank one called `name`. Never replaces a file.
    "POST /api/projects/:project/files": async ({ root, params, body }) => {
      const { name, designs } = await body();
      return {
        paths: designs === undefined ? await addBlankDesign(root, params.project, textOf(name)) : await addDesigns(root, params.project, designsFrom(designs)),
      };
    },

    "PUT /api/projects/:project/name": async ({ root, params, body }) => renameProject(root, params.project, textOf((await body()).name)),
    "DELETE /api/projects/:project": async ({ root, params }) => ({ trash: await removeProject(root, params.project) }),

    "POST /api/projects/:project/codebase": async ({ root, params, body }) => connectCodebase(root, params.project, textOf((await body()).path)),
    "DELETE /api/projects/:project/codebase": ({ root, params }) => disconnectCodebase(root, params.project),
    "GET /api/projects/:project/screens": ({ root, params, query }) =>
      codebaseScreens(root, params.project, languageOf(query.get("lang")), query.get("fresh") === "1"),
    "POST /api/projects/:project/screens": async ({ root, params, body }) => drawCodebaseScreens(root, params.project, await body()),

    "PUT /api/projects/:project/live": async ({ root, params, body }) => setLiveUrl(root, params.project, textOf((await body()).url)),
    "PUT /api/projects/:project/framework": async ({ root, params, body }) => setProjectFramework(root, params.project, (await body()).framework as Framework),
    "PUT /api/projects/:project/look": async ({ root, params, body }) => setLook(root, params.project, (await body()).look ?? null),
    "PUT /api/projects/:project/tracking": async ({ root, params, body }) => setTracking(root, params.project, (await body()).sources),

    "GET /api/projects/:project/history": async ({ root, params, query }) => ({ entries: await projectHistory(root, params.project, query.get("path")) }),
    "GET /api/projects/:project/history/:hash": ({ root, params }) => projectCommit(root, params.project, params.hash),
    "GET /api/projects/:project/history/:hash/file": async ({ root, params, query }) =>
      new Response(await projectFileAt(root, params.project, params.hash, textOf(query.get("path"))), { headers: TEXT }),
    "POST /api/projects/:project/history/:hash/restore": async ({ root, params }) => ({ restored: await restoreCommit(root, params.project, params.hash) }),
  },
  {
    owns: /^\/api\/projects/,
    refuse: onlyOwnWrites,
    explain: (error) => (error instanceof ConflictError ? { status: 409, details: { version: error.version } } : null),
    isSlashAllowed: true,
  },
);

export const handleProjectsRequest = (request: Request, root: string = projectsRoot()): Promise<Response | null> => route(request, { root });
