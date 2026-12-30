// The timeline of a design: the steps that can be undone and those that can be redone.

/** The project file a document belongs to. */
export interface OpenFile {
  project: string;
  path: string;
  /** Content hash the server last reported for the file; null when it has not been written yet. */
  version: string | null;
  /** Fingerprint of the design as it was last read or written; null when it never was. */
  saved: string | null;
}

/** A document as JSON, with the file it belonged to at the time. */
export interface Moment {
  doc: string;
  file: OpenFile | null;
}

/** What a step changed, with the document on its other side: before it while it is done, after it once undone. */
interface HistoryStep extends Moment {
  label: string;
  time: number;
}

export interface HistoryItem {
  /** Timeline state index: 0 is the start, 1 after the first action, ... */
  index: number;
  label: string;
  time: number | null;
  current: boolean;
}

const MAX_HISTORY = 80;

export class UndoHistory {
  private done: HistoryStep[] = [];
  private undone: HistoryStep[] = [];

  /** Adds a step that was just made; what was undone before it is gone. */
  remember(before: Moment, label: string): void {
    this.done.push({ ...before, label, time: Date.now() });
    if (this.done.length > MAX_HISTORY) this.done.shift();
    this.undone = [];
  }

  mapFiles(change: (file: OpenFile | null) => OpenFile | null): void {
    for (const step of [...this.done, ...this.undone]) step.file = change(step.file);
  }

  /** The number of steps that are done, which is the index of the current state in `items`. */
  get index(): number {
    return this.done.length;
  }

  /** The number of steps, done and undone. */
  get length(): number {
    return this.done.length + this.undone.length;
  }

  get undoLabel(): string | null {
    return this.done.at(-1)?.label ?? null;
  }

  get redoLabel(): string | null {
    return this.undone.at(-1)?.label ?? null;
  }

  /** Goes to the state with this index and answers what the document was there. */
  goTo(index: number, now: Moment): Moment {
    const target = Math.max(0, Math.min(this.length, index));
    let moment = now;
    while (this.done.length > target) moment = pass(this.done, this.undone, moment);
    while (this.done.length < target) moment = pass(this.undone, this.done, moment);
    return moment;
  }

  /** The timeline from the start state to every redoable future state. */
  items(startLabel: string): HistoryItem[] {
    const steps = [...this.done, ...this.undone.toReversed()];
    return [
      { index: 0, label: startLabel, time: null, current: this.index === 0 },
      ...steps.map(({ label, time }, at) => ({ index: at + 1, label, time, current: at + 1 === this.index })),
    ];
  }
}

function pass(from: HistoryStep[], to: HistoryStep[], now: Moment): Moment {
  const { doc, file, label, time } = from.pop()!;
  to.push({ ...now, label, time });
  return { doc, file };
}
