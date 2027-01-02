// What the project of a design tracks in Jira and Confluence.

import { isAbsolute, relative, resolve, sep } from "node:path";
import type { DesignDoc } from "../../src/core/design/model.ts";
import type { Tracked } from "../../src/core/flow/coverage-report.ts";
import { coverageOf, isReference } from "../../src/core/flow/tracking.ts";
import { errorMessage } from "../../src/shared/text.ts";
import { expandHome, projectsRoot } from "../paths.ts";
import { readProject } from "../projects/projects.ts";
import { AtlassianClient } from "./client.ts";
import { readSignIn, signInFile } from "./sign-in.ts";
import { readSources, SourceCache } from "./sources.ts";

const cache = new SourceCache();

/** The items of the project a design file belongs to and of what the design refers to, and why some may be missing. */
export async function trackedFor(doc: DesignDoc, path: string | undefined): Promise<Tracked> {
  const refs = [...coverageOf(doc).keys()].filter(isReference);
  const [name] = path ? relative(projectsRoot(), resolve(expandHome(path))).split(sep) : [];
  const isInProject = name !== undefined && name !== ".." && !isAbsolute(name);
  const sources = isInProject
    ? await readProject(projectsRoot(), name).then(
        ({ tracking }) => tracking,
        () => [],
      )
    : [];
  if (sources.length === 0 && refs.length === 0) return { items: [], notes: [] };
  const signIn = await readSignIn(signInFile());
  if (!signIn) return { items: [], notes: ["Slate is not connected to Jira and Confluence, so titles from there are missing."] };
  try {
    const { items, failed, cut } = await readSources(new AtlassianClient(signIn), cache, sources, refs);
    return {
      items,
      notes: [
        ...failed.map(({ source, reason }) => `${source} could not be read: ${reason}.`),
        ...cut.map((source) => `${source} has more items than are read.`),
      ],
    };
  } catch (error) {
    return { items: [], notes: [`Jira and Confluence could not be read: ${errorMessage(error)}.`] };
  }
}
