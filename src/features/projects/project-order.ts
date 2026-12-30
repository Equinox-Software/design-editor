// Which projects the list shows, in which order.

import type { ProjectInfo } from "../../api/projects.ts";

export const lastChange = ({ files }: ProjectInfo): number => Math.max(0, ...files.map(({ modified }) => modified));

/** The open project first, then the ones changed last. */
export function inOrder(projects: ProjectInfo[], active: string | undefined): ProjectInfo[] {
  const isActive = ({ name }: ProjectInfo): number => Number(name === active);
  return [...projects].sort((a, b) => isActive(b) - isActive(a) || lastChange(b) - lastChange(a) || a.name.localeCompare(b.name));
}

/** The designs of a project that fit a search; all of them when its name does, null when nothing does. */
export function matching(project: ProjectInfo, query: string): ProjectInfo | null {
  const wanted = query.trim().toLowerCase();
  if (!wanted || project.name.toLowerCase().includes(wanted)) return project;
  const files = project.files.filter(({ path }) => path.toLowerCase().includes(wanted));
  return files.length > 0 ? { ...project, files } : null;
}
