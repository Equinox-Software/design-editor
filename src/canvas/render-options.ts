// What the canvas shows besides the design itself.

import type { FocusRole } from "../core/checks/accessibility-preview.ts";
import type { Look } from "../core/components/looks.ts";
import type { Comment, RulerGuide } from "../core/design/model.ts";
import type { DropPlace } from "../core/editing/structure.ts";
import type { Bounds } from "../core/geometry/box.ts";
import type { Measurement } from "../core/geometry/measurements.ts";
import type { Guide } from "../core/geometry/snap.ts";

export interface RenderOptions {
  selection: string[];
  hoverId: string | null;
  marquee: Bounds | null;
  /** Text node currently being edited by the user - its DOM is left alone. */
  editingId: string | null;
  /** Frame whose title is being renamed in place - its title DOM is left alone. */
  editingTitleId?: string | null;
  /** Review mode: selection boxes stay, editing handles do not. */
  readOnly?: boolean;
  comments: Comment[];
  showComments: boolean;
  guides?: Guide[];
  measurements?: Measurement[];
  dragReadout?: Bounds | null;
  rulerGuides?: RulerGuide[];
  /** Image layer whose crop rectangle is being edited on the canvas. */
  cropId?: string | null;
  drop?: DropPlace | null;
  /** Layers tagged for the agent, in order. */
  tags?: string[];
  /** Keyboard focus stops in tab order, highlighted on the canvas. */
  focusRings?: Array<{ id: string; index: number; role: FocusRole }>;
  /** UI library whose component look the layers are shown in. */
  look?: Look;
  /** Identifies the document content; the layer tree is left alone while it stays the same. */
  revision?: number;
  /** Root layers the step from the previous revision stayed within. */
  changedRoots?: ReadonlySet<string> | null;
}

/** The design on its own, as in a picture of it. */
export const DESIGN_ONLY: RenderOptions = { selection: [], hoverId: null, marquee: null, editingId: null, comments: [], showComments: false };
