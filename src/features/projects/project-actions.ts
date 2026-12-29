// What the menus of a project and of its designs do.

import {
  addBlankDesign,
  addDesigns,
  copyDesign,
  type NewDesign,
  type ProjectFile,
  type ProjectInfo,
  removeDesign,
  removeProject,
  renameDesign,
  renameProject,
} from "../../api/projects.ts";
import { errorMessage } from "../../shared/text.ts";
import { whileBusy } from "../../ui/busy.ts";
import { ask, askName } from "../../ui/dialog.ts";
import type { MenuItem } from "../../ui/menu.ts";
import type { ProjectsContext } from "./context.ts";
import { chooseFiles, readDesigns } from "./design-files.ts";

/** The name people see for a design: its path without the ending. */
export const designLabel = (path: string): string => path.replace(/\.slate$/i, "");

export interface ProjectActions {
  newDesign(project: ProjectInfo): Promise<void>;
  addFiles(project: ProjectInfo, files: File[]): Promise<void>;
  projectItems(project: ProjectInfo): MenuItem[];
  designItems(project: ProjectInfo, file: ProjectFile): MenuItem[];
}

export function createProjectActions({ request, hooks, reload, openFile, isTaken }: ProjectsContext): ProjectActions {
  /** Does something to the workspace, shows how it is afterwards, and says when it did not work. */
  const change = async (work: () => Promise<void>): Promise<void> => {
    try {
      await whileBusy(work());
    } catch (cause) {
      hooks.toast(errorMessage(cause), "error");
    }
    await reload();
  };

  const add = (project: ProjectInfo, designs: NewDesign[]): Promise<void> =>
    change(async () => {
      const paths = await addDesigns(project.name, designs, request);
      hooks.toast(`Added ${paths.length === 1 ? designLabel(paths[0]) : `${paths.length} designs`} to ${project.name}`, "success");
      if (paths.length === 1) await openFile(project.name, paths[0]);
    });

  const newDesign: ProjectActions["newDesign"] = async (project) => {
    const name = await askName(`New design in ${project.name}`, "Name", "", "Create");
    if (!name) return;
    await change(async () => openFile(project.name, await addBlankDesign(project.name, name, request)));
  };

  const addFiles: ProjectActions["addFiles"] = async (project, files) => {
    const { designs, problems } = await readDesigns(files);
    for (const problem of problems) hooks.toast(problem, "warning");
    if (designs.length > 0) await add(project, designs);
  };

  const addOpenDesign = async (project: ProjectInfo): Promise<void> => {
    const design = hooks.looseDesign?.();
    if (design) await add(project, [{ path: design.name.replace(/[/\\]+/g, "-") || "design", text: design.text }]);
  };

  const renameOne = async (project: ProjectInfo): Promise<void> => {
    const name = await askName("Rename project", "Name", project.name, "Rename", (wanted) =>
      wanted.toLowerCase() !== project.name.toLowerCase() && isTaken(wanted) ? "There is already a project with that name" : null,
    );
    if (!name || name === project.name) return;
    await change(async () => {
      const renamed = await renameProject(project.name, name, request);
      hooks.moved?.({ project: project.name }, { project: renamed.name });
    });
  };

  const removeOne = async (project: ProjectInfo): Promise<void> => {
    const answer = await ask(
      `Remove ${project.name}?`,
      `Its folder moves to .trash in the workspace, with all designs and versions. ${project.codebase ? "The connected code stays as it is." : ""}`.trim(),
      [{ id: "remove", label: "Remove", kind: "danger" }],
    );
    if (answer !== "remove") return;
    await change(async () => {
      const trash = await removeProject(project.name, request);
      hooks.moved?.({ project: project.name }, null);
      hooks.toast(`Removed ${project.name}. It is kept in ${trash}`, "success");
    });
  };

  const renameFile = async (project: ProjectInfo, { path }: ProjectFile): Promise<void> => {
    const isUsed = (name: string): boolean =>
      project.files.some((file) => file.path !== path && designLabel(file.path).toLowerCase() === designLabel(name).toLowerCase());
    const name = await askName("Rename design", "Name", designLabel(path), "Rename", (wanted) =>
      isUsed(wanted) ? "There is already a design with that name" : null,
    );
    if (!name || name === designLabel(path)) return;
    await change(async () => {
      const renamed = await renameDesign(project.name, path, name, request);
      hooks.moved?.({ project: project.name, path }, { project: project.name, path: renamed });
    });
  };

  const copyFile = (project: ProjectInfo, { path }: ProjectFile): Promise<void> =>
    change(async () => {
      const copy = await copyDesign(project.name, path, request);
      hooks.toast(`Copied to ${designLabel(copy)}`, "success");
    });

  const removeFile = async (project: ProjectInfo, { path }: ProjectFile): Promise<void> => {
    const answer = await ask(`Delete ${designLabel(path)}?`, "Its versions stay in the history of the project, from where it can be restored.", [
      { id: "delete", label: "Delete", kind: "danger" },
    ]);
    if (answer !== "delete") return;
    await change(async () => {
      await removeDesign(project.name, path, request);
      hooks.moved?.({ project: project.name, path }, null);
      hooks.toast(`Deleted ${designLabel(path)}`, "success");
    });
  };

  return {
    newDesign,
    addFiles,
    projectItems: (project) => [
      { label: "New design…", run: () => void newDesign(project) },
      { label: "Add files…", run: () => chooseFiles((files) => void addFiles(project, files)) },
      ...(hooks.looseDesign?.() ? [{ label: "Add the open design", run: () => void addOpenDesign(project) }] : []),
      "separator",
      { label: "Rename…", run: () => void renameOne(project) },
      { label: "Remove…", run: () => void removeOne(project) },
    ],
    designItems: (project, file) => [
      { label: "Open", run: () => void openFile(project.name, file.path) },
      { label: "Rename…", run: () => void renameFile(project, file) },
      { label: "Duplicate", run: () => void copyFile(project, file) },
      "separator",
      { label: "Delete…", run: () => void removeFile(project, file) },
    ],
  };
}
