// Central editor state: document, selection, viewport, tool, comments and
// snapshot-based undo/redo. Everything else subscribes to it.

import type { Comment, DesignDoc } from "./model.ts";
import { walkNodes } from "./model.ts";
import type { Rect, View } from "./canvas.ts";

export type Tool = "select" | "hand" | "frame" | "rect" | "ellipse" | "text" | "icon" | "comment" | "link";

const MAX_HISTORY = 80;

export class Editor {
  doc: DesignDoc;
  selection = new Set<string>();
  view: View = { zoom: 1, panX: 48, panY: 48 };
  tool: Tool = "select";
  hoverId: string | null = null;
  editingId: string | null = null;
  marquee: Rect | null = null;
  showComments = true;
  /** Bumped whenever the document content changes - panels cache on it. */
  docRevision = 0;
  /** Camera before the current space-pan, restored on release. */
  private pendingSnapshot: string | null = null;
  private undoStack: string[] = [];
  private redoStack: string[] = [];
  private listeners = new Set<() => void>();

  constructor(doc: DesignDoc) {
    this.doc = doc;
  }

  /**
   * Comments are part of the document, so they save, share and undo with it.
   * A getter (not a field) because undo replaces the whole document object.
   */
  get comments(): Comment[] {
    return (this.doc.comments ??= []);
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(): void {
    for (const listener of this.listeners) listener();
  }

  /** Captures the current document once, so a whole drag is one undo step. */
  beginHistory(): void {
    if (this.pendingSnapshot === null) this.pendingSnapshot = JSON.stringify(this.doc);
  }

  commitHistory(): void {
    if (this.pendingSnapshot === null) return;
    const current = JSON.stringify(this.doc);
    if (this.pendingSnapshot !== current) {
      this.undoStack.push(this.pendingSnapshot);
      if (this.undoStack.length > MAX_HISTORY) this.undoStack.shift();
      this.redoStack = [];
    }
    this.pendingSnapshot = null;
  }

  /** Mutates the document as one undoable step and notifies listeners. */
  update(mutator: (doc: DesignDoc) => void): void {
    this.beginHistory();
    mutator(this.doc);
    this.commitHistory();
    this.docRevision += 1;
    this.emit();
  }

  /** A direct document mutation elsewhere (a drag) that must invalidate caches. */
  touchDoc(): void {
    this.docRevision += 1;
    this.emit();
  }

  /** True while a drag is in progress (history captured, not committed yet). */
  isPending(): boolean {
    return this.pendingSnapshot !== null;
  }

  undo(): void {
    const previous = this.undoStack.pop();
    if (previous === undefined) return;
    this.redoStack.push(JSON.stringify(this.doc));
    this.doc = JSON.parse(previous) as DesignDoc;
    this.pruneSelection();
    this.docRevision += 1;
    this.emit();
  }

  redo(): void {
    const next = this.redoStack.pop();
    if (next === undefined) return;
    this.undoStack.push(JSON.stringify(this.doc));
    this.doc = JSON.parse(next) as DesignDoc;
    this.pruneSelection();
    this.docRevision += 1;
    this.emit();
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  /** Replaces the document (open, share link, agent) as one undoable step. */
  replaceDoc(doc: DesignDoc, opts: { history?: boolean } = {}): void {
    if (opts.history === false) {
      this.doc = doc;
      this.selection.clear();
      this.docRevision += 1;
      this.emit();
      return;
    }
    this.beginHistory();
    this.doc = doc;
    this.commitHistory();
    this.pruneSelection();
    this.docRevision += 1;
    this.emit();
  }

  select(ids: string[]): void {
    this.selection = new Set(ids);
    this.emit();
  }

  toggleSelect(id: string): void {
    if (this.selection.has(id)) this.selection.delete(id);
    else this.selection.add(id);
    this.emit();
  }

  clearSelection(): void {
    if (this.selection.size === 0) return;
    this.selection.clear();
    this.emit();
  }

  private pruneSelection(): void {
    const ids = new Set<string>();
    walkNodes(this.doc.root, (node) => ids.add(node.id));
    for (const id of [...this.selection]) if (!ids.has(id)) this.selection.delete(id);
  }

  selectedIds(): string[] {
    return [...this.selection];
  }
}
