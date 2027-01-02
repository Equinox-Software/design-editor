// The layers and the inspector beside the canvas, which can be put away together.

import { $, containsFocus } from "../base/page.ts";
import { attachLayerDrag } from "../../canvas/input/layer-drag.ts";
import type { Editor } from "../../core/editing/state.ts";
import { expandLayer } from "../../features/layers/layer-tree.ts";
import { listedLayers, renderLayers, setLayerFilter } from "../../features/layers/layers.ts";
import { openTrackingField } from "../../features/inspector/tracking-field.ts";
import { syncInspectorGeometry } from "../../features/inspector/geometry.ts";
import { attachInspector, type InspectorOptions, renderInspector } from "../../features/inspector/inspector.ts";
import { isEntering } from "../../ui/keep-focus.ts";
import { readLocal, writeLocal } from "../base/storage.ts";
import { toast } from "../base/toast.ts";

const PANELS_KEY = "slate.panels";

export interface SidePanels {
  render(): void;
  areShown(): boolean;
  toggle(): void;
  hide(): void;
  /** Shows the layers, ready to enter what to filter them by. */
  filterLayers(): void;
  /** Opens the search for requirements to link to the selection. */
  linkRequirement(): void;
}

export function createSidePanels(editor: Editor, stage: HTMLElement, options: () => InspectorOptions): SidePanels {
  const layers = $("#layers-list");
  const filter = $<HTMLInputElement>("#layers-filter");
  const inspector = $("#inspector");

  const areShown = (): boolean => stage.dataset.panels !== "off";
  const show = (isShown: boolean): void => {
    if (isShown) delete stage.dataset.panels;
    else stage.dataset.panels = "off";
    writeLocal(PANELS_KEY, isShown ? "on" : "off");
  };
  show(readLocal(PANELS_KEY) !== "off");

  filter.addEventListener("input", () => setLayerFilter(editor, layers, filter.value));
  attachLayerDrag(editor, layers, { rows: () => listedLayers(editor, layers), expand: (id) => expandLayer(editor, id), toast });

  attachInspector(editor, inspector);
  /** Waits until the focus has moved on, as after Tab, and until what is being entered is done. */
  let isWaiting = false;
  const drawInspector = (): void => {
    if (!containsFocus(inspector)) {
      renderInspector(editor, inspector, options());
      return;
    }
    if (isWaiting) return;
    isWaiting = true;
    setTimeout(() => {
      isWaiting = false;
      if (!editor.isPending() && !isEntering(inspector)) renderInspector(editor, inspector, options());
    });
  };
  inspector.addEventListener("focusout", drawInspector);

  return {
    /** During a drag only the position fields follow; what shows the whole document waits for the release. */
    render() {
      if (editor.isPending()) {
        syncInspectorGeometry(editor, inspector);
        return;
      }
      if (!layers.querySelector(".layer-rename")) renderLayers(editor, layers);
      drawInspector();
    },
    areShown,
    toggle: () => show(!areShown()),
    hide: () => show(false),
    filterLayers() {
      show(true);
      filter.focus();
    },
    linkRequirement() {
      show(true);
      openTrackingField(inspector);
    },
  };
}
