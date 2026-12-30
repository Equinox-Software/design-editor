// Settings of a project: its live address, framework, look and requirements.

import { type Framework, isFramework } from "../../src/core/components/components.ts";
import { isLook, LOOKS } from "../../src/core/components/looks.ts";
import { parseSource, sourceText } from "../../src/core/flow/tracking.ts";
import { readMeta, type WorkspaceMeta, writeMeta } from "../meta.ts";
import { projectFolder } from "../paths.ts";
import { type ProjectInfo, readProject } from "./projects.ts";

export function webAddress(raw: string): string {
  const text = raw.trim();
  const url = URL.parse(/^[a-z]+:\/\//i.test(text) ? text : `http://${text}`);
  if (!url || !/^https?:$/.test(url.protocol)) throw new Error(`"${raw}" is not a web address`);
  return url.href;
}

async function changeMeta(root: string, name: string, change: (meta: WorkspaceMeta) => WorkspaceMeta): Promise<ProjectInfo> {
  const dir = await projectFolder(root, name);
  await writeMeta(dir, change(await readMeta(dir)));
  return readProject(root, name);
}

/** Remembers where the web app of a workspace runs; an empty address forgets it. */
export const setLiveUrl = (root: string, name: string, address: string): Promise<ProjectInfo> =>
  changeMeta(root, name, ({ liveUrl: _old, ...meta }) => (address.trim() ? { ...meta, liveUrl: webAddress(address) } : meta));

/** Remembers the component framework chosen in the project settings. */
export const setProjectFramework = (root: string, name: string, framework: Framework): Promise<ProjectInfo> =>
  changeMeta(root, name, (meta) => {
    if (!isFramework(framework)) throw new Error(`unknown framework "${String(framework)}"`);
    return { ...meta, framework };
  });

/** Remembers the look the designs of a workspace are shown in; null forgets it. */
export const setLook = (root: string, name: string, look: unknown): Promise<ProjectInfo> =>
  changeMeta(root, name, ({ look: _old, ...meta }) => {
    if (look !== null && !isLook(look)) throw new Error(`"${String(look)}" is not a look - expected ${LOOKS.map(({ id }) => id).join(", ")}`);
    return look === null ? meta : { ...meta, look };
  });

/** Remembers what the designs of a workspace are tracked against: keys, links and queries. */
export const setTracking = (root: string, name: string, sources: unknown): Promise<ProjectInfo> =>
  changeMeta(root, name, ({ tracking: _old, ...meta }) => {
    if (!Array.isArray(sources)) throw new Error("expected a list of sources");
    const tracking = new Set<string>();
    for (const entry of sources) {
      const source = parseSource(String(entry));
      if (!source) throw new Error(`"${entry}" is no epic, project, page or JQL query`);
      tracking.add(sourceText(source));
    }
    return tracking.size === 0 ? meta : { ...meta, tracking: [...tracking] };
  });
