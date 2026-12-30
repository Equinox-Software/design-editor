// The project file a design belongs to: whether it has unsaved changes, saving
// without overwriting somebody else's work, and noticing newer versions.

import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import type { Toast } from "../../ui/alert.ts";
import type { Editor } from "../../core/editing/state.ts";
import type { OpenFile } from "../../core/editing/undo-history.ts";
import { parseDesign } from "../../core/format/parse.ts";
import { serializeDesign } from "../../core/format/serialize.ts";
import { parseWithLibraries } from "../../core/format/library.ts";
import type { DesignDoc } from "../../core/design/model.ts";
import { ask } from "../../ui/dialog.ts";
import { SaveConflict } from "../../api/http.ts";
import { readProjectFile, saveProjectFile } from "../../api/projects.ts";
import { safeLocalStorage } from "../../platform/design-storage.ts";

/** A short stand-in for a design's text, to notice changes without keeping a copy of it. */
export function fingerprint(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  return `${text.length.toString(36)}-${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}

const FILE_KEY = "slate.project";

/** The file the design in the browser belonged to when the page was closed. */
export function storedFile(storage: Pick<Storage, "getItem">): OpenFile | null {
  try {
    const value = JSON.parse(storage.getItem(FILE_KEY) ?? "null") as Partial<OpenFile> | null;
    if (typeof value?.project !== "string" || typeof value.path !== "string") return null;
    return {
      project: value.project,
      path: value.path,
      version: typeof value.version === "string" ? value.version : null,
      saved: typeof value.saved === "string" ? value.saved : null,
    };
  } catch {
    return null;
  }
}

export interface FileSessionHooks {
  toast: Toast;
  /** Called when the file, or whether it has unsaved changes, may have changed. */
  changed(): void;
  saved(project: string): void;
  compare(title: string, before: { label: string; doc: DesignDoc }, after: { label: string; doc: DesignDoc }): void;
}

/** A file of a project, or all of them without a path. */
export interface Place {
  project: string;
  path?: string;
}

export interface FileSession {
  isDirty(): boolean;
  /** Calls the listener whenever the file or its dirty state changes. */
  watch(listener: () => void): () => void;
  /** Compares the design with what was last saved, given its current text. */
  check(text?: string): void;
  /** Opens the text of a project file, resolving its shared libraries. */
  opened(project: string, path: string, text: string, version: string | null): Promise<void>;
  /** Saves to the project, with a note about the change; false when there is no project file or it did not work. */
  save(note?: string, isQuiet?: boolean): Promise<boolean>;
  /** A project, or one of its files, has another name now, or is gone. */
  moved(from: Place, to: Place | null): void;
  /** Looks for a newer version on the server. */
  refresh(): Promise<void>;
}

export function createFileSession(editor: Editor, hooks: FileSessionHooks): FileSession {
  const local = safeLocalStorage();
  let dirty = false;
  let busy: Promise<boolean> | null = null;
  /** A newer version that was already asked about. */
  let declined: string | null = null;
  const watchers = new Set<() => void>();

  const rememberFile = (file: OpenFile | null): void => {
    if (!local) return;
    try {
      if (file) local.setItem(FILE_KEY, JSON.stringify(file));
      else local.removeItem(FILE_KEY);
    } catch {
      // Storage may be full or unavailable; the open design still works.
    }
  };

  const setFile = (file: OpenFile | null): void => {
    editor.file = file;
    rememberFile(file);
  };

  const check = (text = serializeDesign(editor.doc)): void => {
    const { file } = editor;
    rememberFile(file);
    dirty = file !== null && file.saved !== fingerprint(text);
    hooks.changed();
    for (const listener of watchers) listener();
  };

  const parseProject = (project: string, path: string, text: string): Promise<DesignDoc> =>
    parseWithLibraries(text, path, async (relative) => {
      try {
        return (await readProjectFile(project, relative)).text;
      } catch {
        return null;
      }
    });

  const opened: FileSession["opened"] = async (project, path, text, version) => {
    const doc = await parseProject(project, path, text);
    declined = null;
    editor.replaceDoc(doc, { file: { project, path, version, saved: fingerprint(serializeDesign(doc)) }, label: m.projects_opened_design() });
    setFile(editor.file);
    check();
  };

  const write = async (file: OpenFile, base: string | null | undefined, note = "", isQuiet = false): Promise<boolean> => {
    const text = serializeDesign(editor.doc);
    const result = await saveProjectFile(file.project, file.path, text, base, note);
    // The design may have been changed, or another one opened, while the file was written.
    if (editor.file?.project === file.project && editor.file.path === file.path) setFile({ ...file, version: result.content, saved: fingerprint(text) });
    declined = null;
    check();
    hooks.saved(file.project);
    if (!isQuiet) hooks.toast(m.projects_saved({ file: `${file.project}/${file.path}${result.version ? ` · ${result.version.short}` : ""}` }), "success");
    return true;
  };

  const resolve = async (file: OpenFile, isSaving: boolean): Promise<boolean> => {
    const current = await readProjectFile(file.project, file.path);
    const answer = await ask(m.projects_newer(), `${m.projects_newer_text({ file: file.path })} ${dirty || isSaving ? m.projects_newer_own() : ""}`, [
      { id: "compare", label: m.versions_compare() },
      { id: "theirs", label: m.projects_newer_open() },
      ...(dirty || isSaving ? [{ id: "mine" as const, label: m.projects_newer_overwrite(), kind: "danger" as const }] : []),
    ]);
    if (answer === "compare")
      hooks.compare(
        m.projects_newer_compare(),
        { label: m.projects_newer_file(), doc: parseDesign(current.text) },
        { label: m.projects_newer_yours(), doc: editor.doc },
      );
    if (answer === "theirs") {
      await opened(file.project, file.path, current.text, current.version);
      hooks.toast(m.projects_newer_opened());
    }
    if (answer === "mine") return write(file, undefined);
    if (answer !== "theirs") declined = current.version;
    return false;
  };

  const save = (note?: string, isQuiet = false): Promise<boolean> => {
    if (busy) return busy;
    const { file } = editor;
    if (!file) return Promise.resolve(false);
    busy = write(file, file.version ?? (file.saved === null ? null : undefined), note, isQuiet)
      .catch((cause: unknown) => {
        if (cause instanceof SaveConflict) return resolve(file, true);
        throw cause;
      })
      .catch((cause: unknown) => {
        hooks.toast(m.projects_save_failed({ error: errorMessage(cause) }), "error");
        return false;
      })
      .finally(() => {
        busy = null;
      });
    return busy;
  };

  const moved: FileSession["moved"] = (from, to) => {
    editor.mapFiles((file) => {
      if (file.project !== from.project || (from.path !== undefined && file.path !== from.path)) return file;
      return to && { ...file, project: to.project, path: to.path ?? file.path };
    });
    check();
  };

  const refresh = async (): Promise<void> => {
    const { file } = editor;
    if (!file?.version || busy) return;
    const current = await readProjectFile(file.project, file.path).catch(() => null);
    if (!current || current.version === null || current.version === file.version || current.version === declined || editor.file !== file || busy) return;
    if (!dirty) {
      await opened(file.project, file.path, current.text, current.version);
      hooks.toast(m.projects_newer_reloaded({ file: file.path }));
      return;
    }
    declined = current.version;
    await resolve(file, false);
  };

  return {
    isDirty: () => dirty,
    watch(listener) {
      watchers.add(listener);
      return () => watchers.delete(listener);
    },
    check,
    opened,
    save,
    moved,
    refresh,
  };
}
