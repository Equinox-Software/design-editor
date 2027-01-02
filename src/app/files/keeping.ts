// Keeping what was designed: saving by itself, the indicator of it, and the question before leaving.

import type { Editor } from "../../core/editing/state.ts";
import type { FileSession } from "../../features/projects/file-session.ts";
import type { Preferences } from "../settings/preferences.ts";
import { type AutoSave, createAutoSave } from "./autosave.ts";
import { createSaveStatus, type SaveStatus } from "./save-status.ts";

export interface Keeping extends Pick<AutoSave, "replan" | "keepNow"> {
  renderStatus(): void;
}

export function createKeeping(editor: Editor, session: FileSession, preferences: Preferences, snapshotTaken: () => void): Keeping {
  let status: SaveStatus | null = null;
  const renderStatus = (): void => status?.render();
  const autoSave = createAutoSave(editor, session, preferences.get, snapshotTaken, renderStatus);
  status = createSaveStatus(editor, session, autoSave.status);
  window.addEventListener("beforeunload", (event) => {
    // The browser keeps the design; only one it could not hold would be lost.
    if (!autoSave.isKeptInBrowser() && session.isDirty()) event.preventDefault();
  });
  return { replan: autoSave.replan, keepNow: autoSave.keepNow, renderStatus };
}
