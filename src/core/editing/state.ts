// Central editor state: document, selection, viewport, tool, comments and
// snapshot-based undo/redo. Everything else subscribes to it.

import type { Comment, DesignDoc } from "../design/model.ts";
import { followMasters, hasComponents, snapshotComponents, type ComponentsBefore } from "../components/instances.ts";
import { computeLayout, updateLayout, type LayoutEntry } from "../geometry/layout.ts";
import type { Guide, SnapKinds } from "../geometry/snap.ts";
import type { DropPlace } from "./structure.ts";
import { inferActionLabel, type HistoryItem } from "./history.ts";
import { ENGLISH_STEPS, type StepTexts } from "./step-texts.ts";
import type { Measurement } from "../geometry/measurements.ts";
import { ownItems } from "../flow/requirements.ts";
import type { Reference, TrackedItem } from "../flow/tracking.ts";
import type { Look } from "../components/looks.ts";
import { walkNodes } from "../design/tree.ts";
import type { Bounds } from "../geometry/box.ts";
import type { View } from "../geometry/camera.ts";

export type Tool = "select" | "hand" | "frame" | "rect" | "ellipse" | "text" | "icon" | "image" | "comment" | "link" | "tag";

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

/** A document in the undo history, with the file and action label at the time. */
interface HistoryStep {
  doc: string;
  file: OpenFile | null;
  label: string;
  time: number;
}

export class Editor {
  /** Names of the steps in the history. */
  stepTexts: StepTexts = ENGLISH_STEPS;
  doc: DesignDoc;
  /** Review links open the design without editing tools. */
  readOnly = false;
  /** Highlights the keyboard / screen-reader order on the canvas. */
  accessibilityPreview = false;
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
  /** Image layer being cropped on the canvas. */
  cropId: string | null = null;
  marquee: Bounds | null = null;
  showComments = true;
  snap: SnapKinds = { centers: true, edges: true };
  /** How close, in screen pixels, a line has to come to be caught. */
  /** Layers tagged for the agent, numbered in this order. */
  tags: string[] = [];
  /** Epics, stories and requirements of the project, as far as they were loaded. */
  tracked: TrackedItem[] = [];
  trackedRevision = 0;
  /** Requirement that clicks on the canvas link to layers. */
  linking: Reference | null = null;
  /** UI library whose component look the design is shown in. */
  look: Look = "design";
  snapDistance = 6;
  /** Pixels an arrow key moves a layer, without and with Shift. */
  nudge = { small: 1, big: 10 };
  /** Alignment lines the current drag caught. */
  guides: Guide[] = [];
  /** Spacing lines between dragged layers and their neighbors. */
  measurements: Measurement[] = [];
  /** Live x/y/w/h readout while dragging or resizing. */
  dragReadout: { x: number; y: number; w: number; h: number } | null = null;
  /** Where the current drag would drop the layers, when that is another place in the tree. */
  drop: DropPlace | null = null;
  /** Bumped whenever the document content changes - panels cache on it. */
  docRevision = 0;
  /** Root layers the change being announced stays within; null when it can be anywhere. */
  changedRoots: ReadonlySet<string> | null = null;
  private layoutCache: { doc: DesignDoc; revision: number; entries: Map<string, LayoutEntry> } | null = null;
  /** Camera before the current space-pan, restored on release. */
  private pendingSnapshot: string | null = null;
  private pendingLabel: string | null = null;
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
  beginHistory(label?: string): void {
    if (this.pendingSnapshot !== null) return;
    this.pendingSnapshot = JSON.stringify(this.doc);
    this.pendingLabel = label ?? null;
    this.componentsBefore = hasComponents(this.doc) ? snapshotComponents(this.doc) : null;
  }

  commitHistory(label?: string): void {
    if (this.pendingSnapshot === null) return;
    const before = this.pendingSnapshot;
    let current = JSON.stringify(this.doc);
    let restored = 0;
    if (before !== current && (this.componentsBefore || hasComponents(this.doc))) {
      ({ restored } = followMasters(this.doc, this.componentsBefore ?? { masters: new Map(), copies: new Map() }));
      current = JSON.stringify(this.doc);
      this.docRevision += 1;
    }
    if (before !== current) {
      let actionLabel = label ?? this.pendingLabel;
      if (!actionLabel) {
        try {
          actionLabel = inferActionLabel(JSON.parse(before) as DesignDoc, this.doc, this.stepTexts);
        } catch {
          actionLabel = this.stepTexts.editedDesign();
        }
      }
      this.remember({ doc: before, file: this.file, label: actionLabel, time: Date.now() });
    }
    this.pendingSnapshot = null;
    this.pendingLabel = null;
    this.componentsBefore = null;
    if (restored > 0) this.onRestored(restored);
  }

  private remember(step: HistoryStep): void {
    this.undoStack.push(step);
    if (this.undoStack.length > MAX_HISTORY) this.undoStack.shift();
    this.redoStack = [];
  }

  /** Changes which file the design belongs to, now and in every step of the history. */
  mapFiles(change: (file: OpenFile) => OpenFile | null): void {
    const mapped = (file: OpenFile | null): OpenFile | null => file && change(file);
    this.file = mapped(this.file);
    for (const step of [...this.undoStack, ...this.redoStack]) step.file = mapped(step.file);
  }

  /** Puts the document back to where the pending step began. */
  cancelHistory(): void {
    if (this.pendingSnapshot === null) return;
    this.doc = JSON.parse(this.pendingSnapshot) as DesignDoc;
    this.pendingSnapshot = null;
    this.pendingLabel = null;
    this.componentsBefore = null;
    this.docRevision += 1;
  }

  /**
   * Mutates the document as one undoable step and notifies listeners.
   * The step can name the root layers it stays within, as in `touchDoc`.
   */
  update(mutator: (doc: DesignDoc) => void, label?: string, roots?: ReadonlySet<string>): void {
    const { docRevision } = this;
    this.beginHistory(label);
    mutator(this.doc);
    this.commitHistory(label);
    const hasFollowers = this.docRevision !== docRevision;
    this.touchDoc(hasFollowers ? undefined : roots);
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

  /** The resolved layout, computed once per document revision; drags reuse untouched root subtrees. */
  layout(): Map<string, LayoutEntry> {
    const cache = this.layoutCache;
    const validDoc = cache?.doc === this.doc;
    if (validDoc && cache.revision === this.docRevision) return cache.entries;
    if (validDoc && cache && this.changedRoots && this.changedRoots.size > 0 && cache.revision + 1 === this.docRevision) {
      const entries = updateLayout(this.doc, cache.entries, this.changedRoots);
      this.layoutCache = { doc: this.doc, revision: this.docRevision, entries };
      return entries;
    }
    if (cache?.doc === this.doc && cache.revision === this.docRevision) return cache.entries;
    const entries = computeLayout(this.doc);
    this.layoutCache = { doc: this.doc, revision: this.docRevision, entries };
    return entries;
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
    to.push({ doc: JSON.stringify(this.doc), file: this.file, label: target.label, time: target.time });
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

  /** Label of the step undo would revert, or null when there is none. */
  nextUndoLabel(): string | null {
    return this.undoStack.at(-1)?.label ?? null;
  }

  /** Label of the step redo would replay, or null when there is none. */
  nextRedoLabel(): string | null {
    return this.redoStack.at(-1)?.label ?? null;
  }

  /** The timeline from the start state to every redoable future state. */
  history(): HistoryItem[] {
    const applied = this.undoStack;
    const future = [...this.redoStack].reverse();
    const items: HistoryItem[] = [{ index: 0, label: this.stepTexts.start(), time: null, current: applied.length === 0 }];
    const total = applied.length + future.length;
    for (let index = 1; index <= total; index += 1) {
      const step = index - 1 < applied.length ? applied[index - 1] : future[index - 1 - applied.length];
      items.push({ index, label: step.label, time: step.time, current: index === applied.length });
    }
    return items;
  }

  /** Index of the current state in `history()`. */
  historyIndex(): number {
    return this.undoStack.length;
  }

  /** Jumps to a state of the timeline as one atomic change. */
  jumpToHistory(index: number): boolean {
    const total = this.undoStack.length + this.redoStack.length;
    const target = Math.max(0, Math.min(total, Math.trunc(index)));
    if (target === this.undoStack.length) return false;
    while (this.undoStack.length > target) {
      const step = this.undoStack.pop()!;
      this.redoStack.push({ doc: JSON.stringify(this.doc), file: this.file, label: step.label, time: step.time });
      this.doc = JSON.parse(step.doc) as DesignDoc;
      this.file = step.file;
    }
    while (this.undoStack.length < target) {
      const step = this.redoStack.pop()!;
      this.undoStack.push({ doc: JSON.stringify(this.doc), file: this.file, label: step.label, time: step.time });
      this.doc = JSON.parse(step.doc) as DesignDoc;
      this.file = step.file;
    }
    this.pendingSnapshot = null;
    this.pendingLabel = null;
    this.componentsBefore = null;
    this.pruneSelection();
    this.docRevision += 1;
    this.emit();
    return true;
  }

  /**
   * Replaces the document (open, share link, code) as one undoable step.
   * Without `file` the new content belongs to the file that is open.
   */
  replaceDoc(doc: DesignDoc, opts: { file?: OpenFile | null; history?: boolean; label?: string } = {}): void {
    if (opts.history === false) this.selection.clear();
    else {
      let label = opts.label;
      if (!label) {
        if (opts.file !== undefined && (opts.file?.project !== this.file?.project || opts.file?.path !== this.file?.path))
          label = this.stepTexts.openedDesign();
        else {
          try {
            label = inferActionLabel(this.doc, doc, this.stepTexts);
          } catch {
            label = this.stepTexts.replacedDesign();
          }
        }
      }
      this.remember({ doc: this.pendingSnapshot ?? JSON.stringify(this.doc), file: this.file, label, time: Date.now() });
    }
    this.pendingSnapshot = null;
    this.pendingLabel = null;
    this.componentsBefore = null;
    this.doc = doc;
    if (opts.file !== undefined) this.file = opts.file;
    this.pruneSelection();
    this.docRevision += 1;
    this.emit();
  }

  select(ids: string[]): void {
    this.selection = new Set(ids);
    if (this.cropId && !this.selection.has(this.cropId)) this.cropId = null;
    this.emit();
  }

  toggleSelect(id: string): void {
    if (this.selection.has(id)) this.selection.delete(id);
    else this.selection.add(id);
    if (this.cropId && !this.selection.has(this.cropId)) this.cropId = null;
    this.emit();
  }

  /** The requirements of the design and those loaded from elsewhere. */
  requirements(): TrackedItem[] {
    return [...ownItems(this.doc), ...this.tracked];
  }

  setLinking(ref: Reference | null): void {
    this.linking = ref;
    if (ref !== null) this.tool = "select";
    this.emit();
  }

  setTracked(items: TrackedItem[]): void {
    this.tracked = items;
    this.trackedRevision += 1;
    this.emit();
  }

  setTags(ids: string[]): void {
    this.tags = ids;
    this.emit();
  }

  toggleTag(id: string): void {
    this.setTags(this.tags.includes(id) ? this.tags.filter((tag) => tag !== id) : [...this.tags, id]);
  }

  clearSelection(): void {
    if (this.selection.size === 0 && this.cropId === null) return;
    this.selection.clear();
    this.cropId = null;
    this.emit();
  }

  private pruneSelection(): void {
    const ids = new Set<string>();
    walkNodes(this.doc.root, (node) => ids.add(node.id));
    for (const id of [...this.selection]) if (!ids.has(id)) this.selection.delete(id);
    if (this.cropId && !ids.has(this.cropId)) this.cropId = null;
    this.tags = this.tags.filter((id) => ids.has(id));
  }

  selectedIds(): string[] {
    return [...this.selection];
  }
}
