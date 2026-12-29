// The panel of the undo history and of snapshots to go back to.

import { parseWithLibraries } from "../core/library.ts";
import type { Editor } from "../core/state.ts";
import type { RecoverySnapshot } from "../features/versions/recovery.ts";
import { $, isShown } from "./page.ts";
import { recoveryStore } from "./storage.ts";
import { toast } from "./toast.ts";

export interface HistoryPanel {
  render(): void;
  /** A new snapshot was taken. */
  snapshotTaken(): void;
  close(): void;
}

function formatSnapshotTime(time: number): string {
  const date = new Date(time);
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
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
    const nextText = nextUndo ? `Undo: ${nextUndo}${nextRedo ? ` · Redo: ${nextRedo}` : ""}` : "Nothing to undo yet";
    if (historyNext.textContent !== nextText) historyNext.textContent = nextText;
    const key = currentIndex + "|" + items.map((item) => `${item.index}:${item.label}:${item.current ? 1 : 0}`).join("|");
    if (historyList.dataset.key === key) return;
    historyList.dataset.key = key;
    historyList.replaceChildren();
    for (const item of items) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = `history-row${item.current ? " current" : ""}${item.index > currentIndex ? " future" : ""}`;
      if (item.current) row.setAttribute("aria-current", "step");
      row.title =
        item.index === 0
          ? "Jump to the start"
          : `${item.index > currentIndex ? "Redo to" : "Undo to"} after "${item.label}"${item.time === null ? "" : ` · ${formatSnapshotTime(item.time)}`}`;
      const label = document.createElement("span");
      label.className = "history-label";
      label.textContent = item.label;
      const time = document.createElement("span");
      time.className = "history-time";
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
      empty.className = "empty-note";
      empty.textContent = "Snapshots appear while you edit.";
      recoveryList.appendChild(empty);
      return;
    }
    for (const snapshot of recoverySnapshots) {
      const row = document.createElement("div");
      row.className = "history-row recovery-row";
      const info = document.createElement("span");
      info.className = "history-recovery-info";
      const label = document.createElement("span");
      label.className = "history-label";
      label.textContent = snapshot.label;
      const meta = document.createElement("span");
      meta.className = "history-time";
      meta.textContent = `${snapshot.name} · ${formatSnapshotTime(snapshot.time)}`;
      info.append(label, meta);
      const restore = document.createElement("button");
      restore.type = "button";
      restore.className = "ghost-btn small";
      restore.textContent = "Restore";
      restore.addEventListener("click", () => void restoreRecovery(snapshot));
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
      editor.replaceDoc(doc, { label: `Restored · ${snapshot.label}` });
      toast(`Restored snapshot from ${formatSnapshotTime(snapshot.time)}`, "success");
    } catch {
      toast("That recovery snapshot could not be opened", "error");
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
      toast("Recovery snapshots cleared", "success");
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
