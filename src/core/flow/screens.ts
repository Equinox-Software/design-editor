// Screens and their states. A screen is a root frame; several root frames may carry the
// same screen id with different states ("Login" default, "Login" error, ...).

import { type DesignNode, type DesignDoc, createNode } from "../design/model.ts";
import { cloneNode, findNode } from "../design/tree.ts";

export const DEFAULT_STATE = "default";

/** Screen id of a root frame: its explicit id, else its name. */
export function screenIdOf(frame: DesignNode): string {
  return frame.screen?.id?.trim() || frame.name.trim() || "Untitled";
}

/** State of a root frame: explicit, else "default". */
export function screenStateOf(frame: DesignNode): string {
  return frame.screen?.state?.trim() || DEFAULT_STATE;
}

/** The frame showing a screen (in a given state, or its first state). */
export function findScreenFrame(doc: DesignDoc, screen: string, state?: string): DesignNode | null {
  let fallback: DesignNode | null = null;
  for (const frame of doc.root) {
    if (screenIdOf(frame) !== screen) continue;
    if (state !== undefined && screenStateOf(frame) === state) return frame;
    fallback ??= frame;
  }
  return fallback;
}

/** The root frame containing a node, or null for loose root layers. */
export function rootFrameOf(doc: DesignDoc, id: string): DesignNode | null {
  return doc.root.find((root) => root.type === "frame" && findNode([root], id) !== null) ?? null;
}

/** The screen a node belongs to: its root frame's id, or null for loose layers. */
export function screenOfNode(doc: DesignDoc, id: string): string | null {
  const frame = rootFrameOf(doc, id);
  return frame ? screenIdOf(frame) : null;
}

/** Adds an empty screen right of the design; null when the name is taken. */
export function addScreen(doc: DesignDoc, name = ""): DesignNode | null {
  const taken = new Set(doc.root.filter((root) => root.type === "frame").map(screenIdOf));
  let id = name.trim();
  if (taken.has(id)) return null;
  for (let number = taken.size + 1; !id; number++) {
    if (!taken.has(`Screen ${number}`)) id = `Screen ${number}`;
  }
  const last = doc.root.at(-1);
  const frame = createNode("frame", {
    name: id,
    x: last ? Math.max(...doc.root.map((node) => node.x + node.w)) + 40 : 80,
    y: last ? last.y : 80,
    w: 375,
    h: 640,
  });
  doc.root.push(frame);
  return frame;
}

/** Copies a root frame as another state of its screen; null when the state exists. */
export function addScreenState(doc: DesignDoc, frameId: string, state: string): DesignNode | null {
  const source = findNode(doc.root, frameId);
  if (!source || !doc.root.includes(source)) return null;
  const id = screenIdOf(source);
  const frames = doc.root.filter((frame) => frame.type === "frame" && screenIdOf(frame) === id);
  if (frames.some((frame) => screenStateOf(frame) === state)) return null;
  const copy = cloneNode(source);
  copy.screen = { id, state };
  copy.name = `${source.name} (${state})`;
  copy.x = Math.max(...frames.map((frame) => frame.x + frame.w)) + 24;
  copy.y = source.y;
  doc.root.push(copy);
  return copy;
}
