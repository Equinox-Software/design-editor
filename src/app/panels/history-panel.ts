// The panel of the undo history and of snapshots to go back to.

import { HISTORY_TIME } from "../../ui/classes.ts";
import { parseWithLibraries } from "../../core/format/library.ts";
import type { Editor } from "../../core/editing/state.ts";
import type { RecoverySnapshot } from "../../features/versions/recovery.ts";
import { $, isShown } from "../base/page.ts";
import { getLocale, m } from "../base/i18n.ts";
import { recoveryStore } from "../base/storage.ts";
import { toast } from "../base/toast.ts";
import { glyphButton } from "../../ui/glyphs.ts";

export interface HistoryPanel {
  render(): void;
  /** A new snapshot was taken. */
  snapshotTaken(): void;
  close(): void;
}

function formatSnapshotTime(time: number): string {
  const date = new Date(time);
  return date.toLocaleTimeString(getLocale() === "de" ? "de-DE" : "en-US", { hour: "2-digit", minute: "2-digit" });
}

export function createHistoryPanel(editor: Editor): HistoryPanel {
  const historyButton = $<HTMLButtonElement>("#history-open");
  const historyPanel = $("#history-panel");
  const historyList = $("#history-list");
  const historyNext = $("#history-next");
  const recoveryList = $("#recovery-list");

  function renderHistoryList(): void {
    const items = editor.history();
    const currentIndex = editor.historyIndex();
    const nextUndo = editor.nextUndoLabel();
    const nextRedo = editor.nextRedoLabel();
    const nextText = nextUndo
      ? `${m.history_undo_prefix({ label: nextUndo })}${nextRedo ? ` · ${m.history_redo_prefix({ label: nextRedo })}` : ""}`
      : m.history_nothing_undo();
    if (historyNext.textContent !== nextText) historyNext.textContent = nextText;
    const key = `${currentIndex}|${items.map((item) => `${item.index}:${item.label}:${item.current ? 1 : 0}`).join("|")}`;
    if (historyList.dataset.key === key) return;
    historyList.dataset.key = key;
    historyList.replaceChildren();
    for (const item of items) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = `flex items-center justify-between gap-2 w-full rounded-lg py-1.25 px-1.75 bg-transparent text-base-content text-left text-sm leading-[1.35] cursor-pointer hover:bg-base-200 [&.current]:bg-primary-soft [&.current]:text-primary [&.current]:before:content-['●'] [&.current]:before:text-xs [&.current]:before:mr-px [&.future]:opacity-62 control-motion history-row${item.current ? " current" : ""}${item.index > currentIndex ? " future" : ""}`;
      if (item.current) row.setAttribute("aria-current", "step");
      row.title =
        item.index === 0
          ? m.history_jump_start()
          : `${item.index > currentIndex ? m.history_redo_to({ label: item.label }) : m.history_undo_to({ label: item.label })}${item.time === null ? "" : ` · ${formatSnapshotTime(item.time)}`}`;
      const label = document.createElement("span");
      label.className = "[.history-row.current_&]:flex-1 min-w-0 truncate [.history-recovery-info_&]:whitespace-normal";
      label.textContent = item.label;
      const time = document.createElement("span");
      time.className = HISTORY_TIME;
      time.textContent = item.time === null ? "" : formatSnapshotTime(item.time);
      row.append(label, time);
      row.addEventListener("click", () => {
        editor.jumpToHistory(item.index);
      });
      historyList.appendChild(row);
    }
  }

  let recoverySnapshots: RecoverySnapshot[] = [];

  function renderRecoveryList(): void {
    recoveryList.replaceChildren();
    if (recoverySnapshots.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-note pt-0.5 pb-1.5 px-1.5 text-muted text-sm leading-[1.5]";
      empty.textContent = m.history_snapshots_empty();
      recoveryList.appendChild(empty);
      return;
    }
    for (const snapshot of recoverySnapshots) {
      const row = document.createElement("div");
      row.className =
        "history-row flex justify-between gap-2 w-full rounded-lg py-1.25 px-1.75 bg-transparent text-base-content text-left text-sm leading-[1.35] hover:bg-base-200 [&.current]:bg-primary-soft [&.current]:text-primary [&.current]:before:content-['●'] [&.current]:before:text-xs [&.current]:before:mr-px [&.future]:opacity-62 cursor-default items-start control-motion";
      const info = document.createElement("span");
      info.className = "history-recovery-info flex flex-col gap-px min-w-0";
      const label = document.createElement("span");
      label.className = "[.history-row.current_&]:flex-1 min-w-0 truncate [.history-recovery-info_&]:whitespace-normal";
      label.textContent = snapshot.label;
      const meta = document.createElement("span");
      meta.className = HISTORY_TIME;
      meta.textContent = `${snapshot.name} · ${formatSnapshotTime(snapshot.time)}`;
      info.append(label, meta);
      const restore = glyphButton("btn btn-outline btn-xs", "restore", m.history_restore(), m.history_restore(), () => void restoreRecovery(snapshot));
      row.append(info, restore);
      recoveryList.appendChild(row);
    }
  }

  async function loadRecoveryList(): Promise<void> {
    recoverySnapshots = await recoveryStore.list();
    renderRecoveryList();
  }

  async function restoreRecovery(snapshot: RecoverySnapshot): Promise<void> {
    try {
      const doc = await parseWithLibraries(snapshot.text, null, async () => null);
      editor.replaceDoc(doc, { label: m.history_restored_label({ label: snapshot.label }) });
      toast(m.history_restored({ time: formatSnapshotTime(snapshot.time) }), "success");
    } catch {
      toast(m.history_restore_failed(), "error");
    }
  }

  function setHistoryOpen(open: boolean): void {
    historyPanel.classList.toggle("hidden", !open);
    historyButton.classList.toggle("active", open);
    historyButton.setAttribute("aria-expanded", String(open));
    if (open) {
      historyList.dataset.key = "";
      renderHistoryList();
      void loadRecoveryList();
    }
  }

  historyButton.addEventListener("click", () => setHistoryOpen(!isShown(historyPanel)));
  $<HTMLButtonElement>("#history-close").addEventListener("click", () => setHistoryOpen(false));
  historyPanel.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    setHistoryOpen(false);
    historyButton.focus();
  });
  $<HTMLButtonElement>("#recovery-clear").addEventListener("click", () => {
    void recoveryStore.clear().then(() => {
      recoverySnapshots = [];
      renderRecoveryList();
      toast(m.history_cleared(), "success");
    });
  });

  return {
    render() {
      if (isShown(historyPanel)) renderHistoryList();
    },
    snapshotTaken() {
      if (isShown(historyPanel)) void loadRecoveryList();
    },
    close() {
      if (!isShown(historyPanel)) return;
      setHistoryOpen(false);
      historyButton.focus();
    },
  };
}
