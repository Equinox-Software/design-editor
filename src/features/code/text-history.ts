// Undo and redo for a text field that also changes its text itself.

import type { Selection } from "../../exchange/code/code-text.ts";

export interface Snapshot extends Selection {
  text: string;
}

/** Letters typed without a longer pause are undone together. */
const TYPING_PAUSE = 900;
const MAX_HISTORY = 300;
/** Characters the history may hold, about 60 MB. */
const MAX_HISTORY_SIZE = 30_000_000;

export class TextHistory {
  private undos: Snapshot[] = [];
  private redos: Snapshot[] = [];
  private present: Snapshot;
  private typedAt = -Infinity;

  constructor(text: string) {
    this.present = { text, start: 0, end: 0 };
  }

  get canUndo(): boolean {
    return this.undos.length > 0;
  }

  get canRedo(): boolean {
    return this.redos.length > 0;
  }

  /** Starts over with another text. */
  reset(text: string): void {
    this.undos = [];
    this.redos = [];
    this.present = { text, start: 0, end: 0 };
  }

  /** Keeps where the caret is, to put it back there. */
  moveCaret({ start, end }: Selection): void {
    this.present = { text: this.present.text, start, end };
  }

  remember(next: Snapshot, isTyping: boolean): void {
    const now = performance.now();
    if (!isTyping || now - this.typedAt > TYPING_PAUSE || this.undos.length === 0) {
      this.undos.push(this.present);
      this.dropOldest();
    }
    this.typedAt = isTyping ? now : -Infinity;
    this.redos = [];
    this.present = next;
  }

  /** The text to go back to; null at the end of the history. */
  undo(): Snapshot | null {
    return this.travel(this.undos, this.redos);
  }

  redo(): Snapshot | null {
    return this.travel(this.redos, this.undos);
  }

  private travel(from: Snapshot[], to: Snapshot[]): Snapshot | null {
    const target = from.pop();
    if (!target) return null;
    to.push(this.present);
    this.present = target;
    this.typedAt = -Infinity;
    return target;
  }

  private dropOldest(): void {
    let size = 0;
    const { undos } = this;
    const keep = undos.findLastIndex((snapshot, index) => (size += snapshot.text.length) > MAX_HISTORY_SIZE || undos.length - index > MAX_HISTORY);
    this.undos = undos.slice(keep + 1);
  }
}
