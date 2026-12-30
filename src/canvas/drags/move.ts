// Moves the selected layers, within their parent or into another one.

import { spacingMeasurements } from "../../core/geometry/measurements.ts";
import type { DesignNode } from "../../core/design/model.ts";
import { findNode } from "../../core/design/tree.ts";
import { boxOf, snapBox, snapTargets } from "../../core/geometry/snap.ts";
import type { Editor } from "../../core/editing/state.ts";
import { canChangeParent, dropPlace, moveInto, topMostIds } from "../../core/editing/structure.ts";
import type { Point } from "../coordinates.ts";
import { rootsOf } from "../editing/changed-roots.ts";
import type { Drag } from "./drag.ts";

interface MovingLayer {
  node: DesignNode;
  /** Position in the parent as drawn; a stack ignores the stored one. */
  from: Point;
  stored: Point;
}

/** `clickedId` alone stays selected when the pointer is released without a move, unless `extends` the selection. */
export function startMove(editor: Editor, start: Point, clickedId: string, extendsSelection: boolean): Drag {
  const entries = editor.layout();
  const ids = topMostIds(editor.doc, editor.selection).filter((id) => !entries.get(id)?.node.locked);
  if (ids.length === 0) return { move() {}, end() {}, cancel() {} };
  editor.beginHistory();
  const layers = ids.map((id): MovingLayer => {
    const { node, parentId, x, y } = entries.get(id)!;
    const parent = parentId ? entries.get(parentId)! : { x: 0, y: 0 };
    return { node, from: { x: x - parent.x, y: y - parent.y }, stored: { x: node.x, y: node.y } };
  });
  const parents = new Set(ids.map((id) => entries.get(id)!.parentId));
  /** Parent all layers share; undefined when they do not or must stay where they are. */
  const parentId = parents.size === 1 && ids.every((id) => canChangeParent(editor.doc, id)) ? [...parents][0] : undefined;
  const roots = rootsOf(editor, ids);
  const box = boxOf(entries, ids);
  const targets = snapTargets(editor.doc, entries, ids);
  let isMoved = false;

  const drop = (): void => {
    const place = editor.drop;
    editor.drop = null;
    if (!place || place.parentId === parentId) {
      // A stack places its children itself, so their stored position stays as it was.
      const isStacked = parentId ? findNode(editor.doc.root, parentId)?.stack : null;
      if (isStacked) for (const { node, stored } of layers) Object.assign(node, stored);
    }
    if (place)
      moveInto(
        editor.doc,
        layers.map(({ node }) => node.id),
        place,
      );
    editor.commitHistory();
    editor.touchDoc();
  };

  return {
    move({ world }, keys) {
      let dx = world.x - start.x;
      let dy = world.y - start.y;
      if (Math.round(dx) !== 0 || Math.round(dy) !== 0) isMoved = true;
      if (!isMoved) return;
      if (keys.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0;
        else dx = 0;
      }
      editor.guides = [];
      if (box && !keys.altKey) {
        const snap = snapBox({ ...box, x: box.x + dx, y: box.y + dy }, targets, editor.snapDistance / editor.view.zoom, editor.snap);
        dx += snap.dx;
        dy += snap.dy;
        editor.guides = snap.guides;
      }
      for (const { node, from } of layers) {
        node.x = Math.round(from.x + dx);
        node.y = Math.round(from.y + dy);
      }
      if (box) {
        const moved = { ...box, x: box.x + dx, y: box.y + dy };
        editor.measurements = spacingMeasurements(moved, targets);
        const { x, y, w, h } = layers.length === 1 ? layers[0].node : moved;
        editor.dragReadout = { x, y, w, h };
      }
      editor.drop = null;
      if (parentId !== undefined && !keys.ctrlKey && !keys.metaKey) {
        const place = dropPlace(
          editor.doc,
          editor.layout(),
          layers.map(({ node }) => node.id),
          world.x,
          world.y,
        );
        if (place.parentId !== parentId || place.index !== undefined) editor.drop = place;
      }
      editor.touchDoc(roots);
    },
    end() {
      if (isMoved) {
        drop();
        return;
      }
      if (!extendsSelection && editor.selectedIds().length > 1) editor.select([clickedId]);
      editor.commitHistory();
    },
    cancel: () => editor.cancelHistory(),
  };
}
