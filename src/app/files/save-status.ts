// A small indicator in the top bar that says whether the design is safe.

import type { Editor } from "../../core/editing/state.ts";
import type { FileSession } from "../../features/projects/file-session.ts";
import type { AutoSaveStatus } from "./autosave.ts";
import { getLocale, m } from "../base/i18n.ts";
import { $ } from "../base/page.ts";

export interface SaveStatus {
  render(): void;
}

function clock(time: number): string {
  return new Date(time).toLocaleTimeString(getLocale() === "de" ? "de-DE" : "en-US", { hour: "2-digit", minute: "2-digit" });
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
        label = m.save_unsaved();
        tone = "warning";
        title = m.save_unsaved_title({ path: editor.file.path });
      } else {
        const time = status.lastKeptAt ? m.save_local_time({ time: clock(status.lastKeptAt) }) : "";
        label = status.keptInBrowser ? m.save_saved_project() : m.save_saved_project_not_local();
        tone = status.keptInBrowser ? "ok" : "warning";
        title = m.save_project_title({
          path: editor.file.path,
          time,
          autosave: status.autoSaveOn ? m.save_autosave_on() : "",
        });
      }
    } else if (!status.keptInBrowser) {
      label = m.save_not_local();
      tone = "warning";
      title = m.save_not_local_title();
    } else if (status.pending) {
      label = m.save_saving_local();
      tone = "pending";
      title = m.save_saving_title();
    } else {
      label = m.saved_locally();
      tone = "ok";
      title = status.lastKeptAt ? m.save_local_title({ time: clock(status.lastKeptAt) }) : m.save_local_title_unknown();
    }
    button.textContent = label;
    button.dataset.tone = tone;
    button.title = title;
    button.setAttribute("aria-label", m.save_status_label({ label }));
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
