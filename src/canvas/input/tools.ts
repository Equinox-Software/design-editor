// What a press on the canvas does while a tool is chosen.

import { DEFAULT_STATE, rootFrameOf, screenIdOf, screenStateOf } from "../../core/flow/screens.ts";
import { linksOf, setLinks } from "../../core/flow/links.ts";
import { iconName } from "../../core/icons/icon-ref.ts";
import { icons } from "../../core/icons/icons.ts";
import { hitTest } from "../../core/geometry/hit-test.ts";
import type { LayoutEntry } from "../../core/geometry/layout.ts";
import { createNode } from "../../core/design/model.ts";
import { findNode } from "../../core/design/tree.ts";
import type { Editor, Tool } from "../../core/editing/state.ts";
import { placeLayer } from "../editing/actions.ts";
import { startShape } from "../drags/area.ts";
import type { Drag } from "../drags/drag.ts";
import { pickLayer } from "./pick-layer.ts";
import type { Point, PointerPlace } from "../coordinates.ts";
import { enterTextEdit } from "../editing/text-editing.ts";

export interface Press extends PointerPlace {
  /** Reach a part of a control instead of the whole. */
  isDeep: boolean;
}

/** Does its work at once, or returns the drag it starts. */
type Use = (editor: Editor, press: Press) => Drag | void;

export function addText(editor: Editor, at: Point): void {
  const node = createNode("text", { x: Math.round(at.x), y: Math.round(at.y), w: 220, h: 28, fontSize: 20, fontWeight: 500 });
  placeLayer(editor, node, at);
  enterTextEdit(editor, node.id);
}

export const layerAt = (editor: Editor, { x, y }: Point): LayoutEntry | null => hitTest(editor.layout(), editor.doc, x, y);

/** Every layer at a point, the topmost first. */
export const layersAt = (editor: Editor, at: Point): string[] =>
  [...editor.layout().values()]
    .filter(({ x, y, w, h, node }) => node.visible && at.x >= x && at.x <= x + w && at.y >= y && at.y <= y + h)
    .map(({ node }) => node.id)
    .toReversed();

/** Adds an outcome that leads to a screen, under the condition of the last one. */
function linkTo(editor: Editor, at: Point): void {
  const hit = layerAt(editor, at);
  const target = hit ? rootFrameOf(editor.doc, hit.node.id) : null;
  const ids = editor.selectedIds();
  if (target && ids.length > 0) {
    const screen = screenIdOf(target);
    const state = screenStateOf(target);
    editor.update((doc) => {
      for (const id of ids) {
        const node = findNode(doc.root, id);
        if (!node) continue;
        const links = linksOf(node);
        const { when } = links.at(-1) ?? {};
        setLinks(node, [...links.slice(0, -1), { screen, ...(state === DEFAULT_STATE ? {} : { state }), ...(when ? { when } : {}) }]);
      }
    });
  }
  editor.tool = "select";
  editor.emit();
}

export const TOOL_USES: Partial<Record<Tool, Use>> = {
  comment: (_, { world, screen }) => {
    window.dispatchEvent(new CustomEvent("editor:comment-request", { detail: { worldX: world.x, worldY: world.y, screenX: screen.x, screenY: screen.y } }));
  },
  text: (editor, { world }) => addText(editor, world),
  icon: (editor, { world }) => {
    const icon = icons.lastIcon();
    placeLayer(editor, createNode("icon", { x: Math.round(world.x), y: Math.round(world.y), icon, name: iconName(icon) }), world);
  },
  image: (editor, { world }) => placeLayer(editor, createNode("image", { x: Math.round(world.x - 120), y: Math.round(world.y - 80) }), world),
  rect: (editor, { world }) => startShape(editor, world, "rect"),
  ellipse: (editor, { world }) => startShape(editor, world, "ellipse"),
  frame: (editor, { world }) => startShape(editor, world, "frame"),
  link: (editor, { world }) => linkTo(editor, world),
  tag: (editor, { world, isDeep }) => {
    const hit = pickLayer(editor, layerAt(editor, world), isDeep);
    if (hit) editor.toggleTag(hit.node.id);
  },
};
