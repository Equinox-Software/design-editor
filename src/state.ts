// Central editor state: document, selection, viewport, tool, comments and
// snapshot-based undo/redo. Everything else subscribes to it.

import type { Comment, DesignDoc } from "./model.ts";
import { walkNodes } from "./model.ts";
import { followMasters, hasComponents, snapshotComponents, type ComponentsBefore } from "./instances.ts";
import type { Rect, View } from "./canvas.ts";
import { computeLayout, type LayoutEntry } from "./layout.ts";
import type { Guide, SnapKinds } from "./snap.ts";
import type { DropPlace } from "./structure.ts";

export type Tool = "select" | "hand" | "frame" | "rect" | "ellipse" | "text" | "icon" | "image" | "comment" | "link";

const MAX_HISTORY = 80;

/** The project file a document belongs to. */
export interface OpenFile {
  project: string;
  path: string;
  /** Content hash the server last reported for the file; null when it has not been written yet. */
  version: string | null;
  /** Fingerprint of the design as it was last read or written; null when it never was. */
  saved: string | null;
}

/** A document in the undo history, with the file it belonged to at the time. */
interface HistoryStep {
  doc: string;
  file: OpenFile | null;
}

export class Editor {
  doc: DesignDoc;
  /** Review links open the design without editing tools. */
  readOnly = false;
  /** Travels with the document through undo, so a save never reaches another design's file. */
  file: OpenFile | null = null;
  /** Called after copies of components were put back in shape. */
  onRestored: (copies: number) => void = () => {};
  selection = new Set<string>();
  view: View = { zoom: 1, panX: 48, panY: 48 };
  tool: Tool = "select";
  hoverId: string | null = null;
  editingId: string | null = null;
  /** Root frame whose title is being renamed on the canvas. */
  titleEditingId: string | null = null;
  marquee: Rect | null = null;
  showComments = true;
  snap: SnapKinds = { centers: true, edges: true };
  /** How close, in screen pixels, a line has to come to be caught. */
  snapDistance = 6;
  /** Pixels an arrow key moves a layer, without and with Shift. */
  nudge = { small: 1, big: 10 };
  /** Alignment lines the current drag caught. */
  guides: Guide[] = [];
  /** Where the current drag would drop the layers, when that is another place in the tree. */
  drop: DropPlace | null = null;
  /** Bumped whenever the document content changes - panels cache on it. */
  docRevision = 0;
  /** Root layers the change being announced stays within; null when it can be anywhere. */
  changedRoots: ReadonlySet<string> | null = null;
  private layoutCache: { doc: DesignDoc; revision: number; entries: Map<string, LayoutEntry> } | null = null;
  /** Camera before the current space-pan, restored on release. */
  private pendingSnapshot: string | null = null;
  private componentsBefore: ComponentsBefore | null = null;
  private undoStack: HistoryStep[] = [];
  private redoStack: HistoryStep[] = [];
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
    if (this.pendingSnapshot !== null) return;
    this.pendingSnapshot = JSON.stringify(this.doc);
    this.componentsBefore = hasComponents(this.doc) ? snapshotComponents(this.doc) : null;
  }

  commitHistory(): void {
    if (this.pendingSnapshot === null) return;
    let current = JSON.stringify(this.doc);
    let restored = 0;
    if (this.pendingSnapshot !== current && (this.componentsBefore || hasComponents(this.doc))) {
      ({ restored } = followMasters(this.doc, this.componentsBefore ?? { masters: new Map(), copies: new Map() }));
      current = JSON.stringify(this.doc);
      this.docRevision += 1;
    }
    if (this.pendingSnapshot !== current) this.remember({ doc: this.pendingSnapshot, file: this.file });
    this.pendingSnapshot = null;
    this.componentsBefore = null;
    if (restored > 0) this.onRestored(restored);
  }

  private remember(step: HistoryStep): void {
    this.undoStack.push(step);
    if (this.undoStack.length > MAX_HISTORY) this.undoStack.shift();
    this.redoStack = [];
  }

  /** Puts the document back to where the pending step began. */
  cancelHistory(): void {
    if (this.pendingSnapshot === null) return;
    this.doc = JSON.parse(this.pendingSnapshot) as DesignDoc;
    this.pendingSnapshot = null;
    this.componentsBefore = null;
    this.docRevision += 1;
  }

  /** Mutates the document as one undoable step and notifies listeners. */
  update(mutator: (doc: DesignDoc) => void): void {
    this.beginHistory();
    mutator(this.doc);
    this.commitHistory();
    this.docRevision += 1;
    this.emit();
  }

  /**
   * A direct document mutation elsewhere (a drag) that must invalidate caches.
   * Naming the root layers it stays within lets the canvas skip the others.
   */
  touchDoc(roots?: ReadonlySet<string>): void {
    this.docRevision += 1;
    this.changedRoots = roots ?? null;
    this.emit();
    this.changedRoots = null;
  }

  /** The resolved layout, computed once per document revision. */
  layout(): Map<string, LayoutEntry> {
    if (this.layoutCache?.doc !== this.doc || this.layoutCache.revision !== this.docRevision) {
      this.layoutCache = { doc: this.doc, revision: this.docRevision, entries: computeLayout(this.doc) };
    }
    return this.layoutCache.entries;
  }

  /** True while a drag is in progress (history captured, not committed yet). */
  isPending(): boolean {
    return this.pendingSnapshot !== null;
  }

  undo(): void {
    this.step(this.undoStack, this.redoStack);
  }

  redo(): void {
    this.step(this.redoStack, this.undoStack);
  }

  private step(from: HistoryStep[], to: HistoryStep[]): void {
    const target = from.pop();
    if (!target) return;
    to.push({ doc: JSON.stringify(this.doc), file: this.file });
    this.doc = JSON.parse(target.doc) as DesignDoc;
    this.file = target.file;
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

  /**
   * Replaces the document (open, share link, code) as one undoable step.
   * Without `file` the new content belongs to the file that is open.
   */
  replaceDoc(doc: DesignDoc, opts: { file?: OpenFile | null; history?: boolean } = {}): void {
    if (opts.history === false) this.selection.clear();
    else this.remember({ doc: this.pendingSnapshot ?? JSON.stringify(this.doc), file: this.file });
    this.pendingSnapshot = null;
    this.componentsBefore = null;
    this.doc = doc;
    if (opts.file !== undefined) this.file = opts.file;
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
