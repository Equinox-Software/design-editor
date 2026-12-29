// The example project the introduction opens: a small Moonbox design in the
// workspace, created on first use and reused afterwards.

import { createProject, listProjects, readProjectFile, type ProjectInfo } from "../../api/projects.ts";

export const EXAMPLE_PROJECT_NAME = "example-project";
export const EXAMPLE_TEMPLATE = "moonbox";
export const EXAMPLE_FILE_NAME = "moonbox.slate";

export interface ExampleProjectDesign {
  project: string;
  path: string;
  text: string;
  version: string | null;
}

function exampleFile(project: ProjectInfo): ProjectInfo["files"][number] | undefined {
  return (
    project.files.find((file) => file.path === EXAMPLE_FILE_NAME) ??
    project.files.find((file) => file.path.toLowerCase().endsWith(".slate")) ??
    project.files[0]
  );
}

async function readExample(project: ProjectInfo, request: typeof fetch): Promise<ExampleProjectDesign | null> {
  const file = exampleFile(project);
  if (!file) return null;
  const { text, version } = await readProjectFile(project.name, file.path, request);
  return { project: project.name, path: file.path, text, version };
}

/** Finds or creates the example project and reads its design; null when the workspace is not reachable. */
export async function loadExampleProject(request: typeof fetch = fetch): Promise<ExampleProjectDesign | null> {
  try {
    const listed = await listProjects(request);
    if (!listed || !Array.isArray(listed.projects)) return null;
    let project = listed.projects.find((entry) => entry.name === EXAMPLE_PROJECT_NAME);
    if (!project) {
      try {
        project = await createProject(EXAMPLE_PROJECT_NAME, EXAMPLE_TEMPLATE, request);
      } catch (error) {
        const refreshed = await listProjects(request).catch(() => null);
        const existing = refreshed?.projects?.find((entry) => entry.name === EXAMPLE_PROJECT_NAME);
        if (!existing) throw error;
        project = existing;
      }
    }
    return project ? await readExample(project, request) : null;
  } catch {
    return null;
  }
}
