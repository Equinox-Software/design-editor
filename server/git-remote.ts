// The repository elsewhere that the versions of a project go to.

import { projectFolder, projectsRoot } from "../workspace/paths.ts";
import { exchange, forgetRemote, remoteInfo, setRemote } from "../workspace/versions/remote.ts";
import { createRouter, onlyLocal } from "./router.ts";

interface RemoteContext {
  address: string | null;
  root: string;
}

const route = createRouter<RemoteContext>(
  {
    // { url, branch, autoPush }
    "PUT /api/projects/:project/remote": async ({ root, params, body }) => setRemote(await projectFolder(root, params.project), await body()),
    "DELETE /api/projects/:project/remote": async ({ root, params }) => forgetRemote(await projectFolder(root, params.project)),
    // Where it goes, and what is not there yet.
    "* /api/projects/:project/remote": async ({ root, params }) => remoteInfo(await projectFolder(root, params.project)),

    // Brings in what is new there, then pushes.
    "POST /api/projects/:project/remote/push": async ({ root, params }) => exchange(await projectFolder(root, params.project), true),
    // Only brings in what is new there.
    "POST /api/projects/:project/remote/pull": async ({ root, params }) => exchange(await projectFolder(root, params.project), false),
  },
  { refuse: onlyLocal("A repository can only be used") },
);

export const handleRemoteRequest = (
  request: Request,
  { address, root = projectsRoot() }: { address: string | null; root?: string },
): Promise<Response | null> => route(request, { address, root });
