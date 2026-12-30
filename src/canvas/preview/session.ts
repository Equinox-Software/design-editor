// What the preview shows: a frame, how it got there, and the viewport.

import { devices } from "../../core/design/devices.ts";
import type { DesignDoc, DesignNode } from "../../core/design/model.ts";
import { findScreenFrame } from "../../core/flow/screens.ts";
import { customViewport, type Size, type ViewportId, type ViewportPreset, viewports } from "../../core/geometry/viewport.ts";

export class PreviewSession {
  viewportId: ViewportId = "design";
  customWidth = 600;
  /** Null while the design is shown in its own language. */
  language: string | null = null;
  /** Dark stage and preview chrome; the design keeps its own colors. */
  dark = false;
  private frameId: string | null = null;
  private history: string[] = [];

  /** The viewports on show, one unless all devices are compared. */
  get viewports(): readonly ViewportPreset[] {
    const known = viewports(devices());
    if (this.viewportId === "all") return known.slice(1);
    if (this.viewportId === "custom") return [customViewport(this.customWidth)];
    return [known.find((preset) => preset.id === this.viewportId) ?? known[0]];
  }

  /** The picked size; that of the first device when the preview shows none or several. */
  get deviceSize(): Size {
    const { viewports: shown } = this;
    return (shown.length === 1 && shown[0].size) || devices()[0];
  }

  /** The shown frame; the start screen when nothing (valid) is picked. */
  frame(doc: DesignDoc): DesignNode | null {
    const frames = doc.root.filter((node) => node.type === "frame");
    return frames.find((node) => node.id === this.frameId) ?? frames.find((node) => node.screen?.start) ?? frames[0] ?? null;
  }

  /** Opens a frame as a new entry point, forgetting the way back. */
  enter(frameId: string): void {
    this.frameId = frameId;
    this.history = [];
  }

  /** Navigates to a screen; false when it does not exist. */
  go(doc: DesignDoc, screen: string, state?: string): boolean {
    const target = findScreenFrame(doc, screen, state);
    const current = this.frame(doc);
    if (!target) return false;
    if (current && current.id !== target.id) this.history.push(current.id);
    this.frameId = target.id;
    return true;
  }

  canGoBack(): boolean {
    return this.history.length > 0;
  }

  back(): void {
    this.frameId = this.history.pop() ?? this.frameId;
  }

  restart(): void {
    this.frameId = null;
    this.history = [];
  }
}
