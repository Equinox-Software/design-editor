// Everything the user can run by name: from menus, the command search and the keyboard.

import type { Point } from "../../canvas/coordinates.ts";
import type { ComponentId } from "../../core/components/components.ts";

export interface Actions {
  newDesign(): void;
  openFile(): void;
  openProjects(): void;
  save(): void;
  exportDocument(): void;
  shareLink(isReview?: boolean): void;
  shareOnNetwork(): void;
  push(): void;
  compareWithSaved(): void;
  compareWithCode(): void;
  find(mode?: "color"): void;
  search(): void;
  togglePanels(): void;
  preview(): void;
  /** Opens the preview at the screen a layer is in. */
  previewFrom(id: string): void;
  /** Shows the preview at the size of a device, or `all` sizes. */
  previewAt(viewport: string): void;
  fitDesign(): void;
  fitSelection(): void;
  jump(id: string): void;
  newScreen(): void;
  cut(): void;
  copy(): void;
  /** Pastes at a point of the canvas, or where the user is looking. */
  paste(at?: Point): void;
  /** Puts a picture of the selection into the clipboard. */
  copyImage(): void;
  exportImage(): void;
  copyStyle(): void;
  pasteStyle(): void;
  toggleAccessibilityPreview(): void;
  lockSelection(): void;
  unlockAll(): void;
  hideOthers(): void;
  showAll(): void;
  shareOptions(): void;
  tagForAgent(): void;
  /** Opens the search for requirements the selection covers. */
  linkRequirement(): void;
  makeComponent(): void;
  insertCopy(name: string): void;
  insertComponent(component: ComponentId): void;
  importSvg(): void;
  addGuide(axis: "x" | "y"): void;
  clearGuides(): void;
  openTheme(): void;
  docs(page?: string): void;
  welcomeTour(): void;
  /** Shows the newest changes; null when there are none to show. */
  readonly whatsNew: (() => void) | null;
  /** Null while there is no newer version. */
  readonly update: (() => void) | null;
  resetFeatureHints(): void;
}
