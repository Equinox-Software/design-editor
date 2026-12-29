// The project file the design was opened from: saving it, its versions and the list of all projects.

import type { Look } from "../core/looks.ts";
import { serializeDesign } from "../core/format/serialize.ts";
import type { Editor } from "../core/state.ts";
import { loadExampleProject } from "../features/projects/example.ts";
import { createFileSession, type FileSession } from "../features/projects/file-session.ts";
import { createProjectsView, type ProjectsView } from "../features/projects/projects.ts";
import { welcomeDoc } from "../features/projects/welcome.ts";
import type { ProjectHooks } from "../features/projects/context.ts";
import { createGitView, type GitView } from "../features/versions/git-view.ts";
import { createHistoryView } from "../features/versions/history-view.ts";
import { ask } from "../ui/dialog.ts";
import { errorMessage } from "../shared/text.ts";
import type { Camera } from "./camera.ts";
import type { CodeScreens } from "./code-screens.ts";
import type { Comparisons } from "./comparisons.ts";
import { confirmFrameworkChange } from "./framework-switch.ts";
import { m } from "./i18n.ts";
import type { Looks } from "./look.ts";
import { $, containsFocus, isShown } from "./page.ts";
import type { Preferences } from "./preferences.ts";
import { parseInProject } from "./storage.ts";
import { toast } from "./toast.ts";
import type { ToolsSetup } from "./tools-setup.ts";
import type { Views } from "./views.ts";

/** How often the file is looked at for changes from elsewhere. */
const CHECK_MS = 2500;

export interface ProjectFilesParts {
  camera: Camera;
  views: Views;
  looks: Looks;
  preferences: Preferences;
  comparisons: Comparisons;
  tools: ToolsSetup;
  stage: HTMLElement;
  closeDrawers(): void;
}

export interface ProjectFilesHooks {
  code: ProjectHooks["code"];
  codeScreens(): CodeScreens;
  openLive(url: string): void;
  /** The design belongs to another project now, or the look of its project changed. */
  projectChanged(): void;
}

export interface ProjectFiles {
  session: FileSession;
  git: GitView;
  projects: ProjectsView;
  /** Opens the example project for the introduction; false when the current design stays. */
  openExample(): Promise<boolean>;
  /** Opens the list of projects beside the canvas. */
  openList(): void;
}

export function createProjectFiles(
  editor: Editor,
  { camera, views, looks, preferences, comparisons, tools, stage, closeDrawers }: ProjectFilesParts,
  hooks: ProjectFilesHooks,
): ProjectFiles {
  const panel = $("#projects-panel");
  const toggle = $<HTMLButtonElement>("#projects-toggle");
  const badge = $<HTMLButtonElement>("#project-badge");

  const session = createFileSession(editor, { toast, changed: showFile, saved: (project) => git.saved(project), compare: comparisons.between });

  const git = createGitView({
    toast,
    prepare: tools.forPushing,
    pulled: (project) => {
      void projects.reload();
      if (editor.file?.project === project) void session.refresh();
    },
  });

  const history = createHistoryView(editor, $("#history-body"), $("#history-summary"), {
    toast,
    isDirty: session.isDirty,
    save: (note) => session.save(note),
    compare: comparisons.withVersion,
    remote: async (project) => (await git.info(project))?.url ?? null,
  });
  const historyPanel = $("#versions-panel");
  views.add({ id: "history", panel: historyPanel, show: history.show });

  /** Asks about unsaved changes before another design takes the place of this one. */
  const mayLeaveDesign = async (): Promise<boolean> => {
    if (!session.isDirty()) return true;
    const answer = await ask("Save your changes first?", `${editor.file!.path} has unsaved changes.`, [
      { id: "discard", label: "Do not save", kind: "danger" },
      { id: "save", label: "Save", kind: "primary" },
    ]);
    return answer === "discard" || (answer === "save" && (await session.save()));
  };

  const projects = createProjectsView($("#projects-body"), {
    toast,
    active: () => editor.file,
    looseDesign: () => (editor.file ? null : { name: editor.doc.name, text: serializeDesign(editor.doc) }),
    moved: session.moved,
    gitRow: git.row,
    code: hooks.code,
    openLive: hooks.openLive,
    openFile: async (project, path, text, version) => {
      if (!(await mayLeaveDesign())) return;
      try {
        await session.opened(project, path, text, version);
        views.open("canvas");
        camera.fitDesign();
        const warning = editor.doc.library?.errors?.[0];
        toast(warning ? `Opened ${project}/${path} - ${warning}` : `Opened ${project}/${path}`, warning ? "warning" : "info");
      } catch (error) {
        toast(`Could not open ${project}/${path}: ${errorMessage(error)}`, "error");
      }
    },
    openCode: async (project, path, result, mode) => {
      if (mode === "open" && !(await mayLeaveDesign())) return;
      hooks.codeScreens().take(project, path, result, mode);
    },
    lookChanged: (project, look) => {
      if (editor.file?.project === project) useLook(look);
    },
    compareVersion: (project, path, entry, text) => {
      void parseInProject(project, path, text).then(
        (doc) => comparisons.withVersion(entry, doc),
        (error) => toast(`Could not read that version: ${errorMessage(error)}`, "error"),
      );
    },
    confirmFrameworkChange: (project, framework) => confirmFrameworkChange(editor, project, framework),
    onProjects: looks.setFrameworks,
  });

  const useLook = (look: Look | null): void => {
    looks.setOfProject(look);
    hooks.projectChanged();
  };

  const openExample = async (): Promise<boolean> => {
    if (!(await mayLeaveDesign())) return false;
    const example = await loadExampleProject();
    if (example) {
      try {
        await session.opened(example.project, example.path, example.text, example.version);
        views.open("canvas");
        camera.fitDesign();
        toast(m.intro_example_opened(), "info");
        return true;
      } catch (error) {
        toast(`Could not open ${example.project}/${example.path}: ${errorMessage(error)}`, "error");
      }
    }
    const doc = welcomeDoc();
    if (editor.file || editor.doc.name !== doc.name) editor.replaceDoc(doc, { file: null, label: m.tour_example_label() });
    views.open("canvas");
    camera.fitDesign();
    toast(m.intro_example_opened(), "info");
    return true;
  };

  /** Takes over the look of the project the open design belongs to. */
  const followProject = async (): Promise<void> => {
    const project = editor.file?.project;
    const look = project ? await projects.lookOf(project) : null;
    if (editor.file?.project === project) useLook(look);
  };

  let shownFile: { path: string; version: string | null } | null = null;
  function showFile(): void {
    const { file } = editor;
    const path = file ? `${file.project}/${file.path}` : "";
    const before = shownFile;
    shownFile = { path, version: file?.version ?? null };
    if (path !== before?.path) void followProject();
    if (before && shownFile.version !== before.version && isShown(panel)) void projects.reload();
    const isDirty = session.isDirty();
    badge.classList.toggle("hidden", !file);
    badge.classList.toggle("unsaved", isDirty);
    badge.textContent = file ? `${file.project} / ${file.path.replace(/\.slate$/i, "")}` : "";
    badge.title = !file
      ? ""
      : isDirty
        ? `Unsaved changes in ${file.path}. Click to compare with the saved version.`
        : `${file.path} is saved. Click for its project.`;
    if (isShown(historyPanel) && !(document.activeElement instanceof HTMLInputElement && containsFocus(historyPanel))) history.render();
    document.title = `${isDirty ? "• " : ""}${editor.doc.name || "Untitled"} · Slate`;
  }

  /** Shows or hides the projects beside the canvas, in place of the layers. */
  const setOpen = (isOpen: boolean): void => {
    panel.classList.toggle("hidden", !isOpen);
    stage.classList.toggle("projects-open", isOpen);
    toggle.setAttribute("aria-expanded", String(isOpen));
    toggle.classList.toggle("active", isOpen);
    if (!isOpen) return;
    closeDrawers();
    projects.show();
    void tools.forVersions();
  };
  const close = (): void => {
    setOpen(false);
    toggle.focus();
  };
  toggle.addEventListener("click", () => setOpen(!isShown(panel)));
  $<HTMLButtonElement>("#projects-close").addEventListener("click", close);
  panel.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    close();
  });
  badge.addEventListener("click", () => (session.isDirty() && editor.file?.version ? void comparisons.withSaved() : setOpen(true)));

  window.addEventListener("focus", () => {
    if (preferences.get().checkFile) void session.refresh();
  });
  window.setInterval(() => {
    if (preferences.get().checkFile && document.visibilityState !== "hidden" && editor.file && !session.isDirty()) void session.refresh();
  }, CHECK_MS);

  session.check();

  return { session, git, projects, openExample, openList: () => setOpen(true) };
}
