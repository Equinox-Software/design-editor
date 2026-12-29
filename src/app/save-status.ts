// A small indicator in the top bar that says whether the design is safe.

import type { Editor } from "../core/state.ts";
import type { FileSession } from "../features/projects/file-session.ts";
import type { AutoSaveStatus } from "./autosave.ts";
import { $ } from "./page.ts";

export interface SaveStatus {
  render(): void;
}

function clock(time: number): string {
  return new Date(time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function createSaveStatus(editor: Editor, session: FileSession, autoSave: () => AutoSaveStatus): SaveStatus {
  const button = $<HTMLButtonElement>("#save-status");
  const render = (): void => {
    if (editor.readOnly) {
      button.classList.add("hidden");
      return;
    }
    button.classList.remove("hidden");
    const status = autoSave();
    const dirty = session.isDirty();
    let label: string;
    let tone: "ok" | "warning" | "pending";
    let title: string;
    if (editor.file) {
      if (dirty) {
        label = "Unsaved changes";
        tone = "warning";
        title = `${editor.file.path} has unsaved changes. Click to save now.`;
      } else {
        const time = status.lastKeptAt ? ` · local copy ${clock(status.lastKeptAt)}` : "";
        label = status.keptInBrowser ? "Saved to project" : "Saved to project (not in browser)";
        tone = status.keptInBrowser ? "ok" : "warning";
        title = `${editor.file.path} is saved${time}.${status.autoSaveOn ? " Autosave is on." : ""} Click for recovery snapshots.`;
      }
    } else if (!status.keptInBrowser) {
      label = "Not saved locally";
      tone = "warning";
      title = "This design is too big for browser storage. Save it as a file or to a project.";
    } else if (status.pending) {
      label = "Saving locally…";
      tone = "pending";
      title = "Kept in this browser in a moment.";
    } else {
      label = "Saved locally";
      tone = "ok";
      title = status.lastKeptAt ? `Kept in this browser at ${clock(status.lastKeptAt)}. Click for recovery snapshots.` : "Kept in this browser.";
    }
    button.textContent = label;
    button.dataset.tone = tone;
    button.title = title;
    button.setAttribute("aria-label", `Save status: ${label}`);
  };
  button.addEventListener("click", () => {
    if (session.isDirty() && editor.file) {
      void session.save().then(render);
      return;
    }
    const historyButton = $<HTMLButtonElement>("#history-open");
    if (historyButton.classList.contains("active")) historyButton.click();
    else {
      const panel = $("#history-panel");
      if (panel.classList.contains("hidden")) historyButton.click();
    }
  });
  session.watch(render);
  render();
  return { render };
}
