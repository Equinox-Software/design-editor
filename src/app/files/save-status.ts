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

interface ShownStatus {
  label: string;
  tone: "ok" | "warning" | "pending";
  title: string;
}

function statusOfFile(path: string, isDirty: boolean, { keptInBrowser, lastKeptAt, autoSaveOn }: AutoSaveStatus): ShownStatus {
  if (isDirty) return { label: m.save_unsaved(), tone: "warning", title: m.save_unsaved_title({ path }) };
  const time = lastKeptAt ? m.save_local_time({ time: clock(lastKeptAt) }) : "";
  const title = m.save_project_title({ path, time, autosave: autoSaveOn ? m.save_autosave_on() : "" });
  return keptInBrowser ? { label: m.save_saved_project(), tone: "ok", title } : { label: m.save_saved_project_not_local(), tone: "warning", title };
}

function statusInBrowser({ keptInBrowser, pending, lastKeptAt }: AutoSaveStatus): ShownStatus {
  if (!keptInBrowser) return { label: m.save_not_local(), tone: "warning", title: m.save_not_local_title() };
  if (pending) return { label: m.save_saving_local(), tone: "pending", title: m.save_saving_title() };
  return { label: m.saved_locally(), tone: "ok", title: lastKeptAt ? m.save_local_title({ time: clock(lastKeptAt) }) : m.save_local_title_unknown() };
}

export function createSaveStatus(editor: Editor, session: FileSession, autoSave: () => AutoSaveStatus): SaveStatus {
  const button = $<HTMLButtonElement>("#save-status");
  const render = (): void => {
    button.classList.toggle("hidden", editor.readOnly);
    if (editor.readOnly) return;
    const { label, tone, title } = editor.file ? statusOfFile(editor.file.path, session.isDirty(), autoSave()) : statusInBrowser(autoSave());
    button.textContent = label;
    button.dataset.tone = tone;
    button.title = title;
    button.setAttribute("aria-label", m.save_status_label({ label }));
  };
  button.addEventListener("click", () => {
    if (session.isDirty() && editor.file) void session.save().then(render);
    else $("#history-open").click();
  });
  session.watch(render);
  render();
  return { render };
}
