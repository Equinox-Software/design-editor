// The panel of the undo history and of snapshots to go back to.

import { HISTORY_TIME } from "../../ui/classes.ts";
import { parseWithLibraries } from "../../core/format/library.ts";
import type { Editor } from "../../core/editing/state.ts";
import type { RecoverySnapshot } from "../../features/versions/recovery.ts";
import { $, isShown } from "../base/page.ts";
import { getLocale, m } from "../base/i18n.ts";
import { recoveryStore } from "../base/storage.ts";
import { toast } from "../base/toast.ts";
import { button, el } from "../../ui/dom.ts";
import { glyphButton } from "../../ui/glyphs.ts";

export interface HistoryPanel {
  render(): void;
  /** A new snapshot was taken. */
  snapshotTaken(): void;
  close(): void;
}

const ROW = "flex justify-between gap-2 w-full rounded-lg py-1.25 px-1.75 text-left text-sm leading-[1.35] control-motion";
const STEP_ROW = `${ROW} items-center cursor-pointer`;
const OTHER_STEP = "bg-transparent text-base-content hover:bg-base-200";
const CURRENT_STEP = "bg-primary-soft text-primary before:content-['●'] before:text-xs before:mr-px";
const SNAPSHOT_ROW = `${ROW} items-start cursor-default bg-transparent text-base-content hover:bg-base-200`;
const EMPTY = "empty-note pt-0.5 pb-1.5 px-1.5 text-muted text-sm leading-[1.5]";

type Step = ReturnType<Editor["history"]>[number];

function clock(time: number): string {
  return new Date(time).toLocaleTimeString(getLocale() === "de" ? "de-DE" : "en-US", { hour: "2-digit", minute: "2-digit" });
}

/** What undo and redo would do now. */
function nextStepsText(editor: Editor): string {
  const undo = editor.nextUndoLabel();
  const redo = editor.nextRedoLabel();
  if (!undo) return m.history_nothing_undo();
  return [m.history_undo_prefix({ label: undo }), ...(redo ? [m.history_redo_prefix({ label: redo })] : [])].join(" · ");
}

function stepTitle({ index, label, time }: Step, isUndone: boolean): string {
  if (index === 0) return m.history_jump_start();
  const target = isUndone ? m.history_redo_to({ label }) : m.history_undo_to({ label });
  return time === null ? target : `${target} · ${clock(time)}`;
}

function stepRow(step: Step, isUndone: boolean, jump: () => void): HTMLElement {
  const row = button(`${STEP_ROW} ${step.current ? CURRENT_STEP : OTHER_STEP}${isUndone ? " opacity-62" : ""}`, "", jump, stepTitle(step, isUndone));
  if (step.current) row.setAttribute("aria-current", "step");
  row.append(el("span", `min-w-0 truncate${step.current ? " flex-1" : ""}`, step.label), el("span", HISTORY_TIME, step.time === null ? "" : clock(step.time)));
  return row;
}

function snapshotRow({ label, name, time }: RecoverySnapshot, restore: () => void): HTMLElement {
  const info = el("span", "flex flex-col gap-px min-w-0");
  info.append(el("span", "min-w-0 overflow-hidden text-ellipsis", label), el("span", HISTORY_TIME, `${name} · ${clock(time)}`));
  const row = el("div", SNAPSHOT_ROW);
  row.append(info, glyphButton("btn btn-outline btn-xs", "restore", m.history_restore(), m.history_restore(), restore));
  return row;
}

export function createHistoryPanel(editor: Editor): HistoryPanel {
  const toggle = $<HTMLButtonElement>("#history-open");
  const panel = $("#history-panel");
  const steps = $("#history-list");
  const nextSteps = $("#history-next");
  const snapshots = $("#recovery-list");

  const renderSteps = (): void => {
    const items = editor.history();
    const current = editor.historyIndex();
    const text = nextStepsText(editor);
    if (nextSteps.textContent !== text) nextSteps.textContent = text;
    const key = `${current}|${items.map((item) => `${item.index}:${item.label}:${item.current ? 1 : 0}`).join("|")}`;
    if (steps.dataset.key === key) return;
    steps.dataset.key = key;
    steps.replaceChildren(...items.map((item) => stepRow(item, item.index > current, () => editor.jumpToHistory(item.index))));
  };

  const restore = async ({ text, label, time }: RecoverySnapshot): Promise<void> => {
    try {
      editor.replaceDoc(await parseWithLibraries(text, null, async () => null), { label: m.history_restored_label({ label }) });
      toast(m.history_restored({ time: clock(time) }), "success");
    } catch {
      toast(m.history_restore_failed(), "error");
    }
  };

  const showSnapshots = (found: RecoverySnapshot[]): void =>
    snapshots.replaceChildren(
      ...(found.length === 0 ? [el("div", EMPTY, m.history_snapshots_empty())] : found.map((snapshot) => snapshotRow(snapshot, () => void restore(snapshot)))),
    );
  const loadSnapshots = async (): Promise<void> => showSnapshots(await recoveryStore.list());

  const setOpen = (isOpen: boolean): void => {
    panel.classList.toggle("hidden", !isOpen);
    toggle.classList.toggle("active", isOpen);
    toggle.setAttribute("aria-expanded", String(isOpen));
    if (!isOpen) return;
    steps.dataset.key = "";
    renderSteps();
    void loadSnapshots();
  };
  const close = (): void => {
    setOpen(false);
    toggle.focus();
  };

  toggle.addEventListener("click", () => setOpen(!isShown(panel)));
  $("#history-close").addEventListener("click", () => setOpen(false));
  panel.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    close();
  });
  $("#recovery-clear").addEventListener("click", async () => {
    await recoveryStore.clear();
    showSnapshots([]);
    toast(m.history_cleared(), "success");
  });

  return {
    render() {
      if (isShown(panel)) renderSteps();
    },
    snapshotTaken() {
      if (isShown(panel)) void loadSnapshots();
    },
    close() {
      if (isShown(panel)) close();
    },
  };
}
