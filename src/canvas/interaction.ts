// Pointer and keyboard interactions on the canvas: selection, move, resize,
// marquee, pan/zoom, shape creation and inline text editing.

import type { Toast } from "../ui/alert.ts";
import type { Editor } from "../core/state.ts";
import type { Tool } from "../core/state.ts";
import type { LayoutEntry } from "../core/layout.ts";
import { hitTest } from "../core/layout.ts";
import { screenToWorld, worldToScreen, type Rect } from "./canvas.ts";
import { cloneNode, createNode, findNode, findParent, insertNode, removeNode, siblingsOf, type DesignNode } from "../core/model.ts";
import { boxOf, resizeBox, snapBox, snapTargets, type Box } from "../core/snap.ts";
import { canChangeParent, dropPlace, groupLayers, moveInto, topMostIds, ungroupLayer } from "../core/structure.ts";
import { copyLayers, pasteLayers } from "../core/clipboard.ts";
import { DEFAULT_STATE, linkOf, linksOf, rootFrameOf, screenIdOf, screenStateOf, setLinks } from "../core/flow.ts";
import { iconName, icons } from "../core/icons.ts";
import { componentOf } from "../core/components.ts";
import { instanceAround } from "../core/instances.ts";
import { spacingMeasurements } from "../core/measurements.ts";
import { embedImage } from "../core/image-embed.ts";
import { importSvgIntoDoc, parseSvgLayers } from "../exchange/svg-import.ts";

export interface InteractionHooks {
  focusAgent(): void;
  /** Tags the selection for the agent. */
  tag(): void;
  save(): void;
  open(): void;
  /** Shows the shortcut overview. */
  shortcuts(): void;
  preview(): void;
  fit(): void;
  fitSelection(): void;
  /** Opens the search over commands, layers and screens. */
  palette(): void;
  find(): void;
  component(): void;
  /** Shows or hides the panels around the canvas. */
  togglePanels(): void;
  /** Opens the menu for the selection at a point of the window. */
  contextMenu(x: number, y: number): void;
  toast: Toast;
  zoomIn(): void;
  zoomOut(): void;
  /** Show a screen (and state) on the canvas - used by links. */
  navigate(screen: string, state?: string): void;
}

interface Point {
  x: number;
  y: number;
}

type Drag =
  | {
      kind: "move";
      startWorld: Point;
      layers: MovingLayer[];
      /** Parent all layers share; undefined when they do not or must stay where they are. */
      parentId: string | null | undefined;
      roots: Set<string>;
      box: Box | null;
      targets: Box[];
      moved: boolean;
      clickedId: string;
      shift: boolean;
    }
  | {
      kind: "resize";
      handle: string;
      id: string;
      roots: Set<string>;
      startWorld: Point;
      /** Box in world coordinates, and where the parent starts. */
      start: Box;
      origin: Point;
      /** Only stored positions of layers a stack does not place may change. */
      isPlaced: boolean;
      targets: Box[];
    }
  | { kind: "marquee"; startScreen: Point; union: string[] }
  | { kind: "pan"; startScreen: Point; startPan: Point }
  | {
      kind: "crop";
      id: string;
      handle: "nw" | "ne" | "se" | "sw";
      startCrop: { x: number; y: number; w: number; h: number };
      box: { x: number; y: number; w: number; h: number };
      roots: Set<string>;
    }
  | { kind: "create"; tool: Tool; startWorld: Point; rect: Rect | null };

interface MovingLayer {
  node: DesignNode;
  /** Position in the parent as drawn; a stack ignores the stored one. */
  from: Point;
  stored: Point;
}

const CONTROLS: ReadonlySet<string | null> = new Set(["button", "input", "chip", "checkbox", "radio"]);

/**
 * The layer a click means. A control is picked and dragged as a whole; its
 * parts are reached with `deep`, or once one of them is selected.
 */
export function pickLayer(editor: Editor, hit: LayoutEntry | null, deep = false): LayoutEntry | null {
  if (!hit || deep) return hit;
  const entries = editor.layout();
  const parentOf = (entry: LayoutEntry): LayoutEntry | undefined => (entry.parentId ? entries.get(entry.parentId) : undefined);
  let control: LayoutEntry | null = null;
  for (let entry: LayoutEntry | undefined = hit; entry; entry = parentOf(entry)) {
    if (CONTROLS.has(componentOf(entry.node, entry.parentId === null))) control = entry;
  }
  if (!control) return hit;
  for (const id of editor.selection) {
    let entry = entries.get(id);
    if (entry === control) continue;
    while (entry && entry !== control) entry = parentOf(entry);
    if (entry) return hit;
  }
  return control;
}

/** What takes the keyboard away from the canvas while it is open. */
const COVERS = ".wizard-backdrop, #preview:not(.hidden), dialog[open], #menu:not(.hidden)";

export interface ImageImportResult {
  ok: boolean;
  message?: string;
  fallback?: boolean;
}

function readFileDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.readAsDataURL(file);
  });
}

async function readFileText(file: File): Promise<string> {
  if (typeof file.text === "function") return await file.text();
  const buffer = await file.arrayBuffer();
  return new TextDecoder().decode(buffer);
}

/** Adds a pasted, dropped or picked image or SVG file at a point of the canvas. */
export async function importImageFile(editor: Editor, viewport: HTMLElement, file: File, at?: Point): Promise<ImageImportResult> {
  if (editor.readOnly) return { ok: false, message: "This design is read-only" };
  if (file.size > 4_000_000) return { ok: false, message: "That image is larger than 4 MB" };
  const width = viewport.clientWidth || 800;
  const height = viewport.clientHeight || 600;
  const center = at ?? screenToWorld(editor.view, width / 2, height / 2);
  const isSvg = file.type === "image/svg+xml" || /\.svg$/i.test(file.name);
  try {
    if (isSvg) {
      const source = await readFileText(file);
      if (!/<svg[\s>]/i.test(source)) return { ok: false, message: "That file is not an SVG." };
      const base = file.name.replace(/\.[^.]+$/, "") || "SVG";
      const parsed = parseSvgLayers(source, { name: base });
      const x = Math.round(center.x - parsed.width / 2);
      const y = Math.round(center.y - parsed.height / 2);
      if (parsed.fallback || !parsed.frame) {
        let ids: string[] = [];
        editor.update((doc) => {
          ids = importSvgIntoDoc(doc, source, { name: base, x, y, width: parsed.width, height: parsed.height }).ids;
        });
        if (ids.length > 0) editor.select(ids);
        return { ok: true, fallback: true, message: "That SVG uses gradients, clip paths or other features Slate cannot edit yet - added it as an image" };
      }
      const frame = parsed.frame;
      frame.x = x;
      frame.y = y;
      editor.update((doc) => {
        doc.root.push(frame);
        const place = dropPlace(doc, editor.layout(), [frame.id], center.x, center.y);
        if (place.parentId !== null || place.index !== undefined) moveInto(doc, [frame.id], place);
      });
      editor.select([frame.id]);
      return { ok: true, message: `Imported ${base} as editable layers` };
    }
    if (!file.type.startsWith("image/") && !/\.(png|jpe?g|gif|webp)$/i.test(file.name)) {
      return { ok: false, message: "That file is not an image" };
    }
    const dataUrl = await readFileDataUrl(file);
    if (!/^data:image\/(?:png|jpeg|gif|webp|svg\+xml);base64,/.test(dataUrl)) return { ok: false, message: "That file is not a supported image" };
    let created = "";
    editor.update((doc) => {
      const name = embedImage(doc, file.name || "image.png", dataUrl);
      const node = createNode("image", {
        name: (file.name || "Image").replace(/\.[^.]+$/, "") || "Image",
        x: Math.round(center.x - 120),
        y: Math.round(center.y - 80),
        w: 240,
        h: 160,
        image: name,
      });
      doc.root.push(node);
      const place = dropPlace(doc, editor.layout(), [node.id], center.x, center.y);
      if (place.parentId !== null || place.index !== undefined) moveInto(doc, [node.id], place);
      created = node.id;
    });
    if (created) editor.select([created]);
    return { ok: true };
  } catch (cause) {
    return { ok: false, message: cause instanceof Error ? cause.message : "Could not read that file." };
  }
}

/** Imports several dropped files, each a little below and to the right of the last. */
export async function importImageFiles(editor: Editor, viewport: HTMLElement, files: File[], at?: Point): Promise<ImageImportResult> {
  let added = 0;
  let fallback = false;
  for (const file of files) {
    const point = at ? { x: at.x + added * 18, y: at.y + added * 18 } : at;
    const result = await importImageFile(editor, viewport, file, point);
    if (!result.ok) return { ok: false, message: result.message ?? "Could not add that image" };
    added += 1;
    fallback ||= result.fallback === true;
  }
  if (added === 0) return { ok: false, message: "Those files are not images" };
  return { ok: true, fallback, message: added > 1 ? `Added ${added} images` : fallback ? "That SVG uses features Slate cannot edit yet - added it as an image" : undefined };
}

export function attachInteractions(editor: Editor, viewport: HTMLElement, hooks: InteractionHooks): void {
  let drag: Drag | null = null;
  let spaceHeld = false;
  let lastDown: { time: number; x: number; y: number } | null = null;
  // Touch: two fingers pinch-zoom and pan; the pointers are tracked for that.
  const pointers = new Map<number, Point>();
  let pinch: { distance: number; zoom: number; world: Point } | null = null;

  const layout = (): Map<string, LayoutEntry> => editor.layout();
  const screenPoint = (event: PointerEvent | WheelEvent | MouseEvent): Point => {
    const rect = viewport.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  /** The root layers a set of layers lives in. */
  const rootsOf = (ids: string[]): Set<string> => {
    const entries = layout();
    return new Set(
      ids.map((id) => {
        let entry = entries.get(id);
        while (entry?.parentId) entry = entries.get(entry.parentId);
        return entry?.node.id ?? id;
      }),
    );
  };

  const startMove = (event: PointerEvent, clickedId: string): void => {
    editor.beginHistory();
    const ids = topMostIds(editor.doc, editor.selection);
    const entries = layout();
    const layers = ids.map((id): MovingLayer => {
      const { node, parentId, x, y } = entries.get(id)!;
      const parent = parentId ? entries.get(parentId)! : { x: 0, y: 0 };
      return { node, from: { x: x - parent.x, y: y - parent.y }, stored: { x: node.x, y: node.y } };
    });
    const parents = new Set(ids.map((id) => entries.get(id)!.parentId));
    const p = screenPoint(event);
    drag = {
      kind: "move",
      startWorld: screenToWorld(editor.view, p.x, p.y),
      layers,
      parentId: parents.size === 1 && ids.every((id) => canChangeParent(editor.doc, id)) ? [...parents][0] : undefined,
      roots: rootsOf(ids),
      box: boxOf(entries, ids),
      targets: snapTargets(editor.doc, entries, ids),
      moved: false,
      clickedId,
      shift: event.shiftKey,
    };
  };

  const finishMove = (finished: Extract<Drag, { kind: "move" }>): void => {
    const { drop } = editor;
    editor.drop = null;
    if (!drop || drop.parentId === finished.parentId) {
      // A stack places its children itself, so their stored position stays as it was.
      const stacked = finished.parentId ? findNode(editor.doc.root, finished.parentId)?.stack : null;
      if (stacked || !finished.moved) for (const { node, stored } of finished.layers) Object.assign(node, stored);
    }
    if (drop) moveInto(editor.doc, finished.layers.map(({ node }) => node.id), drop);
    editor.commitHistory();
    editor.touchDoc();
  };

  /** Adds a new layer to the frame under a point, or to the canvas. */
  const place = (node: DesignNode, at: Point): void => {
    editor.update((doc) => {
      doc.root.push(node);
      moveInto(doc, [node.id], dropPlace(doc, layout(), [node.id], at.x, at.y));
    });
    editor.tool = "select";
    editor.select([node.id]);
  };

  const addTextAt = (at: Point): void => {
    const node = createNode("text", { x: Math.round(at.x), y: Math.round(at.y), w: 220, h: 28, text: "Text", name: "Text", fontSize: 20, fontWeight: 500 });
    place(node, at);
    enterTextEdit(editor, node.id);
  };

  const cancelDrag = (): void => {
    if (drag?.kind === "move" || drag?.kind === "resize" || drag?.kind === "crop") editor.cancelHistory();
    drag = null;
    editor.guides = [];
    editor.measurements = [];
    editor.dragReadout = null;
    editor.drop = null;
    editor.marquee = null;
    viewport.classList.remove("is-panning");
  };

  const startResize = (event: PointerEvent, handle: string, id: string): void => {
    const entries = layout();
    const entry = entries.get(id);
    if (!entry) return;
    editor.beginHistory();
    const p = screenPoint(event);
    const parent = entry.parentId ? entries.get(entry.parentId)! : null;
    drag = {
      kind: "resize",
      handle,
      id,
      roots: rootsOf([id]),
      startWorld: screenToWorld(editor.view, p.x, p.y),
      start: { x: entry.x, y: entry.y, w: entry.node.w, h: entry.node.h },
      origin: { x: parent?.x ?? 0, y: parent?.y ?? 0 },
      isPlaced: Boolean(parent?.node.stack),
      targets: snapTargets(editor.doc, entries, [id]),
    };
  };

  const startPan = (event: PointerEvent): void => {
    drag = { kind: "pan", startScreen: screenPoint(event), startPan: { x: editor.view.panX, y: editor.view.panY } };
    viewport.classList.add("is-panning");
  };

  const startCrop = (event: PointerEvent, id: string, handle: "nw" | "ne" | "se" | "sw"): void => {
    const entry = layout().get(id);
    if (!entry || entry.node.type !== "image") return;
    const crop = entry.node.imageCrop ?? { x: 0, y: 0, w: 1, h: 1 };
    editor.beginHistory();
    drag = {
      kind: "crop",
      id,
      handle,
      startCrop: { ...crop },
      box: { x: entry.x, y: entry.y, w: entry.w, h: entry.h },
      roots: rootsOf([id]),
    };
  };

  const editedId = (): string | null => editor.editingId ?? editor.titleEditingId;
  let editedBefore: string | null = null;
  viewport.addEventListener("pointerdown", () => void (editedBefore = editedId()), true);
  // Where a press started an edit, its mousedown would move the focus out of the text again.
  viewport.addEventListener("mousedown", (event) => {
    if (editedId() !== null && editedId() !== editedBefore) event.preventDefault();
  });

  viewport.addEventListener("pointerdown", (event) => {
    pointers.set(event.pointerId, screenPoint(event));
    if (pointers.size === 2) {
      // A second finger starts a pinch: the drag the first one began is dropped.
      const [a, b] = [...pointers.values()];
      const midpoint = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      pinch = {
        distance: Math.hypot(a.x - b.x, a.y - b.y),
        zoom: editor.view.zoom,
        world: screenToWorld(editor.view, midpoint.x, midpoint.y),
      };
      cancelDrag();
      return;
    }
    if (event.button === 1 || (event.button === 0 && (spaceHeld || editor.tool === "hand"))) {
      event.preventDefault();
      startPan(event);
      return;
    }
    if (event.button !== 0) return;
    const p = screenPoint(event);
    const target = event.target as HTMLElement;

    if (editor.readOnly) {
      if (target.closest?.(".comment-pin")) return;
      startPan(event);
      return;
    }

    const cropEl = target.closest?.(".crop-handle") as HTMLElement | null;
    if (cropEl?.dataset.cropHandle && cropEl.dataset.id) {
      event.preventDefault();
      startCrop(event, cropEl.dataset.id, cropEl.dataset.cropHandle as "nw" | "ne" | "se" | "sw");
      return;
    }
    if (editor.cropId) {
      editor.cropId = null;
      editor.emit();
    }

    const handleEl = target.closest?.(".handle") as HTMLElement | null;
    if (handleEl && editor.tool === "select" && handleEl.dataset.handle && handleEl.dataset.id) {
      startResize(event, handleEl.dataset.handle, handleEl.dataset.id);
      return;
    }

    const world = screenToWorld(editor.view, p.x, p.y);

    // Double clicks are detected here instead of via the dblclick event: the
    // world DOM is rebuilt on selection, so the browser never sees two clicks
    // on the same element.
    const now = performance.now();
    const isDoubleClick = lastDown !== null && now - lastDown.time < 350 && Math.hypot(p.x - lastDown.x, p.y - lastDown.y) < 6;
    lastDown = { time: now, x: p.x, y: p.y };

    // Frame titles are real DOM above the frame: a double click renames inline.
    const titleEl = target.closest?.(".frame-title") as HTMLElement | null;
    if (titleEl && editor.tool === "select") {
      const frameId = titleEl.closest<HTMLElement>(".node")?.dataset.id;
      if (frameId) {
        if (!editor.selection.has(frameId)) editor.select([frameId]);
        if (isDoubleClick) enterTitleEdit(editor, frameId);
        return;
      }
    }

    if (editor.tool === "comment") {
      window.dispatchEvent(new CustomEvent("editor:comment-request", { detail: { worldX: world.x, worldY: world.y, screenX: p.x, screenY: p.y } }));
      return;
    }
    if (editor.tool === "text") {
      addTextAt(world);
      return;
    }
    if (editor.tool === "icon") {
      const ref = icons.lastIcon();
      place(createNode("icon", { x: Math.round(world.x), y: Math.round(world.y), icon: ref, name: iconName(ref) }), world);
      return;
    }
    if (editor.tool === "image") {
      const node = createNode("image", { x: Math.round(world.x - 120), y: Math.round(world.y - 80), name: "Image" });
      place(node, world);
      return;
    }
    if (editor.tool === "rect" || editor.tool === "ellipse" || editor.tool === "frame") {
      drag = { kind: "create", tool: editor.tool, startWorld: world, rect: null };
      return;
    }

    const hit = hitTest(layout(), editor.doc, world.x, world.y);

    // Link mode: the next click on a screen frame links the selection to it.
    if (editor.tool === "link") {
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
      return;
    }

    if (editor.tool === "tag") {
      if (hit) editor.toggleTag(pickLayer(editor, hit, event.ctrlKey || event.metaKey)!.node.id);
      return;
    }

    if (hit) {
      if (isDoubleClick && hit.node.type === "text") {
        enterTextEdit(editor, hit.node.id);
        return;
      }
      const link = linkOf(hit.node);
      if (isDoubleClick && link) {
        hooks.navigate(link.screen, link.state);
        return;
      }
      if (isDoubleClick && editor.tool === "select" && (hit.node.type === "frame" || hit.node.type === "rect" || hit.node.type === "ellipse") && !hit.node.image && !hit.node.jsonforms && (!hit.node.component || hit.node.component === "none")) {
        addTextAt(world);
        return;
      }
      const { id } = pickLayer(editor, hit, event.ctrlKey || event.metaKey)!.node;
      if (event.shiftKey) editor.toggleSelect(id);
      else if (!editor.selection.has(id)) editor.select([id]);
      startMove(event, id);
    } else {
      if (isDoubleClick && editor.tool === "select") {
        addTextAt(world);
        return;
      }
      if (!event.shiftKey) editor.clearSelection();
      drag = { kind: "marquee", startScreen: p, union: event.shiftKey ? editor.selectedIds() : [] };
    }
  });

  window.addEventListener("pointermove", (event) => {
    if (pointers.has(event.pointerId)) pointers.set(event.pointerId, screenPoint(event));
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const midpoint = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const zoom = Math.min(4, Math.max(0.05, pinch.zoom * (pinch.distance > 0 ? distance / pinch.distance : 1)));
      editor.view.zoom = zoom;
      editor.view.panX = midpoint.x - pinch.world.x * zoom;
      editor.view.panY = midpoint.y - pinch.world.y * zoom;
      editor.emit();
      return;
    }
    if (!drag) return;
    const p = screenPoint(event);
    const world = screenToWorld(editor.view, p.x, p.y);

    if (drag.kind === "move") {
      let dx = world.x - drag.startWorld.x;
      let dy = world.y - drag.startWorld.y;
      if (Math.round(dx) !== 0 || Math.round(dy) !== 0) drag.moved = true;
      if (!drag.moved) return;
      if (event.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0;
        else dx = 0;
      }
      editor.guides = [];
      if (drag.box && !event.altKey) {
        const { box } = drag;
        const snap = snapBox({ ...box, x: box.x + dx, y: box.y + dy }, drag.targets, editor.snapDistance / editor.view.zoom, editor.snap);
        dx += snap.dx;
        dy += snap.dy;
        editor.guides = snap.guides;
      }
      for (const { node, from } of drag.layers) {
        node.x = Math.round(from.x + dx);
        node.y = Math.round(from.y + dy);
      }
      if (drag.box) {
        const movedBox = { ...drag.box, x: drag.box.x + dx, y: drag.box.y + dy };
        editor.measurements = spacingMeasurements(movedBox, drag.targets);
        const primary = drag.layers[0]?.node;
        editor.dragReadout = drag.layers.length === 1 && primary
          ? { x: primary.x, y: primary.y, w: primary.w, h: primary.h }
          : { x: movedBox.x, y: movedBox.y, w: movedBox.w, h: movedBox.h };
      }
      editor.drop = null;
      if (drag.parentId !== undefined && !event.ctrlKey && !event.metaKey) {
        const place = dropPlace(editor.doc, layout(), drag.layers.map(({ node }) => node.id), world.x, world.y);
        if (place.parentId !== drag.parentId || place.index !== undefined) editor.drop = place;
      }
      editor.touchDoc(drag.roots);
    } else if (drag.kind === "resize") {
      const node = findNode(editor.doc.root, drag.id);
      if (!node) return;
      const { start, origin } = drag;
      const { box, guides } = resizeBox(start, drag.handle, {
        dx: world.x - drag.startWorld.x,
        dy: world.y - drag.startWorld.y,
        keepRatio: event.shiftKey,
        targets: drag.targets,
        threshold: event.altKey ? 0 : editor.snapDistance / editor.view.zoom,
        kinds: editor.snap,
      });
      const left = Math.round(box.x - origin.x);
      const top = Math.round(box.y - origin.y);
      node.w = Math.max(4, Math.round(box.x + box.w - origin.x) - left);
      node.h = Math.max(4, Math.round(box.y + box.h - origin.y) - top);
      if (!drag.isPlaced) {
        if (drag.handle.includes("w")) node.x = left;
        if (drag.handle.includes("n")) node.y = top;
      }
      editor.guides = guides;
      const worldBox = { x: origin.x + node.x, y: origin.y + node.y, w: node.w, h: node.h };
      editor.measurements = spacingMeasurements(worldBox, drag.targets);
      editor.dragReadout = { x: node.x, y: node.y, w: node.w, h: node.h };
      editor.touchDoc(drag.roots);
    } else if (drag.kind === "crop") {
      const node = findNode(editor.doc.root, drag.id);
      if (!node || node.type !== "image") return;
      const clamp = (value: number): number => Math.max(0, Math.min(1, value));
      const px = clamp((world.x - drag.box.x) / Math.max(1, drag.box.w));
      const py = clamp((world.y - drag.box.y) / Math.max(1, drag.box.h));
      const { startCrop } = drag;
      const west = drag.handle.includes("w");
      const north = drag.handle.includes("n");
      const minSize = 0.02;
      const anchorX = west ? startCrop.x + startCrop.w : startCrop.x;
      const anchorY = north ? startCrop.y + startCrop.h : startCrop.y;
      const left = west ? Math.max(0, Math.min(px, anchorX - minSize)) : anchorX;
      const right = west ? anchorX : Math.min(1, Math.max(px, anchorX + minSize));
      const top = north ? Math.max(0, Math.min(py, anchorY - minSize)) : anchorY;
      const bottom = north ? anchorY : Math.min(1, Math.max(py, anchorY + minSize));
      const round = (value: number): number => Math.round(value * 10000) / 10000;
      node.imageCrop = { x: round(left), y: round(top), w: round(right - left), h: round(bottom - top) };
      editor.touchDoc(drag.roots);
    } else if (drag.kind === "marquee") {
      editor.marquee = {
        x: Math.min(drag.startScreen.x, p.x),
        y: Math.min(drag.startScreen.y, p.y),
        w: Math.abs(p.x - drag.startScreen.x),
        h: Math.abs(p.y - drag.startScreen.y),
      };
      editor.emit();
    } else if (drag.kind === "pan") {
      editor.view.panX = drag.startPan.x + (p.x - drag.startScreen.x);
      editor.view.panY = drag.startPan.y + (p.y - drag.startScreen.y);
      editor.emit();
    } else if (drag.kind === "create") {
      drag.rect = {
        x: Math.min(drag.startWorld.x, world.x),
        y: Math.min(drag.startWorld.y, world.y),
        w: Math.abs(world.x - drag.startWorld.x),
        h: Math.abs(world.y - drag.startWorld.y),
      };
      const topLeft = worldToScreen(editor.view, drag.rect.x, drag.rect.y);
      editor.marquee = { x: topLeft.x, y: topLeft.y, w: drag.rect.w * editor.view.zoom, h: drag.rect.h * editor.view.zoom };
      editor.emit();
    }
  });

  window.addEventListener("pointerup", (event) => {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinch = null;
    if (!drag) return;
    const finished = drag;
    drag = null;
    editor.guides = [];
    editor.measurements = [];
    editor.dragReadout = null;
    viewport.classList.remove("is-panning");

    if (finished.kind === "move") {
      if (!finished.moved && !finished.shift && editor.selectedIds().length > 1) {
        editor.select([finished.clickedId]);
      }
      if (finished.moved) finishMove(finished);
      else editor.commitHistory();
    } else if (finished.kind === "resize") {
      editor.commitHistory();
      editor.touchDoc();
    } else if (finished.kind === "crop") {
      const node = findNode(editor.doc.root, finished.id);
      if (node?.imageCrop) {
        const { x, y, w, h } = node.imageCrop;
        if (x === 0 && y === 0 && w === 1 && h === 1) delete node.imageCrop;
      }
      editor.commitHistory();
      editor.touchDoc();
    } else if (finished.kind === "marquee") {
      const rect = editor.marquee;
      editor.marquee = null;
      if (!rect || (rect.w <= 3 && rect.h <= 3)) {
        editor.emit();
        return;
      }
      const worldRect = {
        x: (rect.x - editor.view.panX) / editor.view.zoom,
        y: (rect.y - editor.view.panY) / editor.view.zoom,
        w: rect.w / editor.view.zoom,
        h: rect.h / editor.view.zoom,
      };
      const hits: string[] = [];
      for (const entry of layout().values()) {
        const intersects =
          entry.x < worldRect.x + worldRect.w &&
          entry.x + entry.w > worldRect.x &&
          entry.y < worldRect.y + worldRect.h &&
          entry.y + entry.h > worldRect.y;
        if (intersects) hits.push(entry.node.id);
      }
      editor.select([...new Set([...finished.union, ...topMostIds(editor.doc, hits)])]);
    } else if (finished.kind === "pan") {
      editor.emit();
    } else if (finished.kind === "create") {
      editor.marquee = null;
      editor.tool = "select";
      const rect = finished.rect && finished.rect.w > 6 && finished.rect.h > 6 ? finished.rect : { x: finished.startWorld.x, y: finished.startWorld.y, w: 240, h: 160 };
      const shape = createNode(finished.tool === "frame" ? "frame" : finished.tool === "ellipse" ? "ellipse" : "rect", {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        w: Math.round(rect.w),
        h: Math.round(rect.h),
      });
      place(shape, finished.startWorld);
    }
  });

  const endPointers = (event: PointerEvent): void => {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinch = null;
  };
  window.addEventListener("pointercancel", (event) => {
    endPointers(event);
    cancelDrag();
    editor.emit();
  });

  viewport.addEventListener("dragover", (event) => {
    if (editor.readOnly) return;
    const types = [...(event.dataTransfer?.types ?? [])];
    if (!types.includes("Files")) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  });
  viewport.addEventListener("drop", (event) => {
    if (editor.readOnly) return;
    const files = [...(event.dataTransfer?.files ?? [])].filter((file) => file.type.startsWith("image/") || /\.(svg|png|jpe?g|gif|webp)$/i.test(file.name));
    if (files.length === 0) return;
    event.preventDefault();
    const p = screenPoint(event);
    const world = screenToWorld(editor.view, p.x, p.y);
    void importImageFiles(editor, viewport, files, world).then((result) => {
      if (result.ok) {
        if (result.message) hooks.toast(result.message);
      } else hooks.toast(result.message ?? "Could not add those images", "error");
    });
  });

  viewport.addEventListener("wheel", (event) => {
    event.preventDefault();
    const p = screenPoint(event);
    if (event.ctrlKey || event.metaKey) {
      zoomAt(editor, Math.exp(-event.deltaY * 0.0025), p.x, p.y);
    } else {
      editor.view.panX -= event.deltaX;
      editor.view.panY -= event.deltaY;
      editor.emit();
    }
  }, { passive: false });

  viewport.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    if (editor.readOnly) return;
    const p = screenPoint(event);
    const world = screenToWorld(editor.view, p.x, p.y);
    const hit = pickLayer(editor, hitTest(layout(), editor.doc, world.x, world.y));
    if (!hit) editor.clearSelection();
    else if (!editor.selection.has(hit.node.id)) editor.select([hit.node.id]);
    hooks.contextMenu(event.clientX, event.clientY);
  });

  /** Whether canvas shortcuts apply: not while typing or while something covers the editor. */
  const ownsKeyboard = (target: EventTarget | null): boolean =>
    !editor.readOnly && !document.querySelector(COVERS) && !(target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable='true']");

  for (const type of ["copy", "cut"] as const) {
    document.addEventListener(type, (event) => {
      // Text the user marked in a panel or a doc page is what they want to copy.
      if (!ownsKeyboard(event.target) || !window.getSelection()?.isCollapsed) return;
      const text = copyLayers(editor.doc, editor.selectedIds());
      if (!text) return;
      event.preventDefault();
      event.clipboardData?.setData("text/plain", text);
      if (type === "cut") deleteSelection(editor);
    });
  }
  document.addEventListener("paste", (event) => {
    if (!ownsKeyboard(event.target)) return;
    event.preventDefault();
    const items = [...(event.clipboardData?.items ?? [])];
    const imageItem = items.find((item) => item.kind === "file" && item.type.startsWith("image/"));
    const file = imageItem?.getAsFile() ?? [...(event.clipboardData?.files ?? [])].find((entry) => entry.type.startsWith("image/") || /\.svg$/i.test(entry.name));
    if (file) {
      void importImageFile(editor, viewport, file).then((result) => {
        if (result.message) hooks.toast(result.message);
        else if (!result.ok) hooks.toast("Could not paste that image", "error");
      });
      return;
    }
    if (!pasteIntoEditor(editor, viewport, event.clipboardData?.getData("text/plain") ?? "")) hooks.toast("Nothing to paste", "warning");
  });

  // Save works everywhere, also while typing in a field and on Windows/Linux
  // where Ctrl+S would otherwise open the browser's own save dialog.
  window.addEventListener(
    "keydown",
    (event) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.key.toLowerCase() !== "s") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      hooks.save();
    },
    true,
  );

  window.addEventListener("keydown", (event) => {
    if (document.querySelector(COVERS)) return;
    const target = event.target as HTMLElement;
    if (editor.readOnly) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "p") {
        event.preventDefault();
        hooks.preview();
      } else if (event.key === "0") {
        event.preventDefault();
        hooks.fit();
      } else if (event.key === "2") {
        event.preventDefault();
        hooks.fitSelection();
      } else if (key === "+" || key === "=") {
        event.preventDefault();
        hooks.zoomIn();
      } else if (key === "-") {
        event.preventDefault();
        hooks.zoomOut();
      } else if (key === "1") {
        event.preventDefault();
        editor.view.zoom = 1;
        editor.emit();
      }
      return;
    }
    const typing = Boolean(target.closest?.("input, textarea, select, [contenteditable='true']"));
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (event.shiftKey) hooks.component();
      else hooks.palette();
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "f") {
      event.preventDefault();
      hooks.find();
      return;
    }
    if (event.code === "Space" && !typing) {
      spaceHeld = true;
      viewport.classList.add("can-pan");
      event.preventDefault();
      return;
    }
    if (typing) return;
    const mod = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();

    if (mod && key === "z") {
      event.preventDefault();
      if (event.shiftKey) editor.redo();
      else editor.undo();
    } else if (mod && key === "y") {
      event.preventDefault();
      editor.redo();
    } else if (mod && key === "d") {
      event.preventDefault();
      duplicateSelection(editor);
    } else if (mod && key === "g") {
      event.preventDefault();
      if (event.shiftKey) ungroupSelection(editor);
      else if (!groupSelection(editor)) hooks.toast("Only layers of the same frame can be grouped, screens cannot", "warning");
    } else if (mod && key === "a") {
      event.preventDefault();
      editor.select(editor.doc.root.map((node) => node.id));
    } else if (mod && key === "j") {
      event.preventDefault();
      hooks.focusAgent();
    } else if (mod && key === "o") {
      event.preventDefault();
      hooks.open();
    } else if (mod && (key === "+" || key === "=")) {
      event.preventDefault();
      hooks.zoomIn();
    } else if (mod && key === "-") {
      event.preventDefault();
      hooks.zoomOut();
    } else if (mod && key === "0") {
      event.preventDefault();
      hooks.fit();
    } else if (mod && event.key === "]") {
      event.preventDefault();
      reorder(editor, 1);
    } else if (mod && event.key === "[") {
      event.preventDefault();
      reorder(editor, -1);
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      deleteSelection(editor);
    } else if (event.key === "Escape") {
      if (drag) {
        cancelDrag();
        editor.emit();
      } else if (editor.tool !== "select") {
        editor.tool = "select";
        editor.emit();
      } else {
        editor.clearSelection();
      }
    } else if (event.key === "Enter" && editor.selectedIds().length === 1) {
      const node = findNode(editor.doc.root, editor.selectedIds()[0]);
      if (node?.type === "text") {
        enterTextEdit(editor, node.id);
      } else if (node) {
        const link = linkOf(node);
        if (link) hooks.navigate(link.screen, link.state);
      }
    } else if (event.key.startsWith("Arrow")) {
      event.preventDefault();
      const step = event.shiftKey ? editor.nudge.big : editor.nudge.small;
      const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
      const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
      nudge(editor, dx, dy);
    } else if (!mod && !event.altKey) {
      const tools: Record<string, Tool> = { v: "select", h: "hand", f: "frame", r: "rect", o: "ellipse", t: "text", i: "icon", m: "image", c: "comment" };
      const tool = tools[key];
      if (tool) {
        editor.tool = tool;
        editor.emit();
      } else if (key === "l" && editor.selectedIds().length > 0) {
        editor.tool = "link";
        editor.emit();
      } else if (key === "a") {
        // Keeps the letter out of the field that gets the focus.
        event.preventDefault();
        hooks.tag();
      } else if (key === "p") {
        hooks.preview();
      } else if (key === "\\") {
        hooks.togglePanels();
      } else if (key === "2") {
        hooks.fitSelection();
      } else if (event.key === "?") {
        hooks.shortcuts();
      } else if (key === "0" || (key === "1" && event.shiftKey)) {
        hooks.fit();
      } else if (key === "1") {
        editor.view.zoom = 1;
        editor.emit();
      } else if (key === "+" || key === "=") {
        hooks.zoomIn();
      } else if (key === "-") {
        hooks.zoomOut();
      }
    }
  });

  window.addEventListener("keyup", (event) => {
    if (event.code === "Space") {
      spaceHeld = false;
      viewport.classList.remove("can-pan");
    }
  });
}

/** Zooms keeping the world point under (screenX, screenY) fixed. */
export function zoomAt(editor: Editor, factor: number, screenX: number, screenY: number): void {
  const view = editor.view;
  const worldX = (screenX - view.panX) / view.zoom;
  const worldY = (screenY - view.panY) / view.zoom;
  const zoom = Math.min(4, Math.max(0.05, view.zoom * factor));
  view.zoom = zoom;
  view.panX = screenX - worldX * zoom;
  view.panY = screenY - worldY * zoom;
  editor.emit();
}

export function enterTextEdit(editor: Editor, id: string): void {
  editor.editingId = id;
  // Render first: a fresh text node only exists in the DOM after this.
  editor.emit();
  const element = document.querySelector(`#world [data-id="${id}"]`) as HTMLElement | null;
  if (!element) {
    editor.editingId = null;
    return;
  }
  element.contentEditable = "true";
  element.classList.add("editing");
  element.focus();
  const range = document.createRange();
  range.selectNodeContents(element);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  element.addEventListener("blur", () => commitTextEdit(editor, id), { once: true });
  element.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      // Cancel: put the layer's text back, then blur commits it unchanged.
      element.textContent = findNode(editor.doc.root, id)?.text ?? "";
      element.blur();
    } else if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      // Enter commits, Shift+Enter inserts a line break, IME Enter is left alone.
      event.preventDefault();
      element.blur();
    }
  });
}

/** Starts renaming a frame in place by double clicking its title on the canvas. */
export function enterTitleEdit(editor: Editor, id: string): void {
  const node = findNode(editor.doc.root, id);
  if (!node || node.type !== "frame") return;
  editor.titleEditingId = id;
  editor.select([id]);
  const element = document.querySelector(`#world [data-id="${id}"] > .frame-title`) as HTMLElement | null;
  if (!element) {
    editor.titleEditingId = null;
    return;
  }
  const before = node.name;
  element.contentEditable = "true";
  element.classList.add("editing");
  element.focus();
  const range = document.createRange();
  range.selectNodeContents(element);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  const onKeyDown = (event: KeyboardEvent): void => {
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      element.textContent = before;
      element.blur();
    } else if (event.key === "Enter") {
      event.preventDefault();
      element.blur();
    }
  };
  element.addEventListener("keydown", onKeyDown);
  element.addEventListener(
    "blur",
    () => {
      element.removeEventListener("keydown", onKeyDown);
      commitTitleEdit(editor, id);
    },
    { once: true },
  );
}

/** Ends an inline frame title edit and stores the new name. */
export function commitTitleEdit(editor: Editor, id: string): void {
  const element = document.querySelector(`#world [data-id="${id}"] > .frame-title`) as HTMLElement | null;
  if (editor.titleEditingId === id) editor.titleEditingId = null;
  const node = findNode(editor.doc.root, id);
  if (!element || !node) {
    editor.emit();
    return;
  }
  element.contentEditable = "false";
  element.classList.remove("editing");
  const name = (element.innerText ?? element.textContent ?? "").replace(/\s+/g, " ").trim();
  if (name && name !== node.name) {
    editor.update((doc) => {
      const target = findNode(doc.root, id);
      if (target) target.name = name;
    });
  } else {
    editor.emit();
  }
}

export function commitTextEdit(editor: Editor, id: string): void {
  const element = document.querySelector(`#world [data-id="${id}"]`) as HTMLElement | null;
  const node = findNode(editor.doc.root, id);
  if (editor.editingId === id) editor.editingId = null;
  if (!element || !node) {
    editor.emit();
    return;
  }
  element.contentEditable = "false";
  element.classList.remove("editing");
  const text = (element.innerText ?? element.textContent ?? "").replace(/\r\n?/g, "\n").replace(/\n+$/, "");
  const measuredHeight = element.scrollHeight;
  editor.update((doc) => {
    const target = findNode(doc.root, id);
    if (!target) return;
    target.text = text;
    delete target.runs;
    // In a copy the main version decides names and sizes.
    if (instanceAround(doc, id)) return;
    if (text.trim()) target.name = text.trim().slice(0, 40);
    target.h = Math.max(target.h, measuredHeight || target.h);
  });
}

export function deleteSelection(editor: Editor): void {
  const ids = editor.selectedIds();
  if (ids.length === 0) return;
  editor.update((doc) => {
    for (const id of ids) removeNode(doc, id);
  });
  editor.selection.clear();
  editor.emit();
}

export function duplicateSelection(editor: Editor): void {
  const ids = editor.selectedIds();
  if (ids.length === 0) return;
  const clones: string[] = [];
  editor.update((doc) => {
    for (const id of ids) {
      const node = findNode(doc.root, id);
      if (!node) continue;
      const parent = findParent(doc.root, id);
      const siblings = parent ? parent.children : doc.root;
      const index = siblings.findIndex((sibling) => sibling.id === id);
      const copy = cloneNode(node);
      copy.x += 16;
      copy.y += 16;
      insertNode(doc, copy, parent?.id ?? null, index + 1);
      clones.push(copy.id);
    }
  });
  editor.select(clones);
}

export function groupSelection(editor: Editor): boolean {
  let group: string | null = null;
  editor.update((doc) => {
    group = groupLayers(doc, editor.selectedIds());
  });
  if (group) editor.select([group]);
  return group !== null;
}

export function ungroupSelection(editor: Editor): void {
  const freed: string[] = [];
  editor.update((doc) => {
    for (const id of editor.selectedIds()) freed.push(...ungroupLayer(doc, id));
  });
  if (freed.length > 0) editor.select(freed);
}

/** Pastes copied layers or text where the user is looking; false when there was nothing usable. */
export function pasteIntoEditor(editor: Editor, viewport: HTMLElement, text: string): boolean {
  let pasted: string[] = [];
  const center = screenToWorld(editor.view, viewport.clientWidth / 2, viewport.clientHeight / 2);
  editor.update((doc) => {
    pasted = pasteLayers(doc, text, { selection: editor.selectedIds(), center });
  });
  if (pasted.length > 0) editor.select(pasted);
  return pasted.length > 0;
}

export function reorder(editor: Editor, direction: 1 | -1): void {
  const ids = editor.selectedIds();
  if (ids.length !== 1) return;
  editor.update((doc) => {
    const id = ids[0];
    const siblings = siblingsOf(doc, id);
    const index = siblings.findIndex((node) => node.id === id);
    const next = index + direction;
    if (index < 0 || next < 0 || next >= siblings.length) return;
    const [node] = siblings.splice(index, 1);
    siblings.splice(next, 0, node);
  });
}

function nudge(editor: Editor, dx: number, dy: number): void {
  if (editor.selectedIds().length === 0) return;
  editor.update((doc) => {
    for (const id of editor.selectedIds()) {
      const node = findNode(doc.root, id);
      if (node) {
        node.x += dx;
        node.y += dy;
      }
    }
  });
}
