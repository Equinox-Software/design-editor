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
import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import { whileBusy } from "../../ui/busy.ts";
import { ask, askName } from "../../ui/dialog.ts";
import type { MenuItem } from "../../ui/menu.ts";
import type { ProjectsContext } from "./context.ts";
import { chooseDesignFiles, readDesigns } from "./design-files.ts";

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
      hooks.toast(
        paths.length === 1
          ? m.projects_added({ design: designLabel(paths[0]), project: project.name })
          : m.projects_added_designs({ count: paths.length, project: project.name }),
        "success",
      );
      if (paths.length === 1) await openFile(project.name, paths[0]);
    });

  const newDesign: ProjectActions["newDesign"] = async (project) => {
    const name = await askName(m.projects_new_design_in({ project: project.name }), m.projects_name(), "", m.projects_create());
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
    const name = await askName(m.projects_rename_title(), m.projects_name(), project.name, m.projects_rename(), (wanted) =>
      wanted.toLowerCase() !== project.name.toLowerCase() && isTaken(wanted) ? m.project_wizard_name_taken() : null,
    );
    if (!name || name === project.name) return;
    await change(async () => {
      const renamed = await renameProject(project.name, name, request);
      hooks.moved?.({ project: project.name }, { project: renamed.name });
    });
  };

  const removeOne = async (project: ProjectInfo): Promise<void> => {
    const answer = await ask(
      m.projects_remove_ask({ project: project.name }),
      project.codebase ? `${m.projects_remove_text()} ${m.projects_remove_code()}` : m.projects_remove_text(),
      [{ id: "remove", label: m.projects_remove(), kind: "danger" }],
    );
    if (answer !== "remove") return;
    await change(async () => {
      const trash = await removeProject(project.name, request);
      hooks.moved?.({ project: project.name }, null);
      hooks.toast(m.projects_removed({ project: project.name, trash }), "success");
    });
  };

  const renameFile = async (project: ProjectInfo, { path }: ProjectFile): Promise<void> => {
    const isUsed = (name: string): boolean =>
      project.files.some((file) => file.path !== path && designLabel(file.path).toLowerCase() === designLabel(name).toLowerCase());
    const name = await askName(m.projects_rename_design(), m.projects_name(), designLabel(path), m.projects_rename(), (wanted) =>
      isUsed(wanted) ? m.projects_design_taken() : null,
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
      hooks.toast(m.projects_copied({ design: designLabel(copy) }), "success");
    });

  const removeFile = async (project: ProjectInfo, { path }: ProjectFile): Promise<void> => {
    const answer = await ask(m.projects_delete_ask({ design: designLabel(path) }), m.projects_delete_text(), [
      { id: "delete", label: m.menu_delete(), kind: "danger" },
    ]);
    if (answer !== "delete") return;
    await change(async () => {
      await removeDesign(project.name, path, request);
      hooks.moved?.({ project: project.name, path }, null);
      hooks.toast(m.projects_deleted({ design: designLabel(path) }), "success");
    });
  };

  return {
    newDesign,
    addFiles,
    projectItems: (project) => [
      { label: m.projects_new_design_menu(), run: () => void newDesign(project) },
      { label: m.projects_add_files(), run: () => chooseDesignFiles((files) => void addFiles(project, files)) },
      ...(hooks.looseDesign?.() ? [{ label: m.projects_add_open_design(), run: () => void addOpenDesign(project) }] : []),
      "separator",
      { label: m.projects_rename_menu(), run: () => void renameOne(project) },
      { label: m.projects_remove_menu(), run: () => void removeOne(project) },
    ],
    designItems: (project, file) => [
      { label: m.open(), run: () => void openFile(project.name, file.path) },
      { label: m.projects_rename_menu(), run: () => void renameFile(project, file) },
      { label: m.menu_duplicate(), run: () => void copyFile(project, file) },
      "separator",
      { label: m.projects_delete_menu(), run: () => void removeFile(project, file) },
    ],
  };
}
