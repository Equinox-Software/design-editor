// Pointer and keyboard interactions on the canvas: selection, move, resize,
// marquee, pan/zoom, shape creation and inline text editing.

import type { Editor } from "./state.ts";
import type { Tool } from "./state.ts";
import type { LayoutEntry } from "./layout.ts";
import { computeLayout, hitTest } from "./layout.ts";
import { screenToWorld, worldToScreen, type Rect } from "./canvas.ts";
import { cloneNode, createNode, findNode, findParent, insertNode, removeNode, siblingsOf } from "./model.ts";
import { linkOf, rootFrameOf, screenIdOf } from "./flow.ts";
import { icons } from "./icons.ts";

export interface InteractionHooks {
  focusAgent(): void;
  save(): void;
  open(): void;
  shortcuts(): void;
  fit(): void;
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
  | { kind: "move"; startWorld: Point; origins: Map<string, { x: number; y: number }>; moved: boolean; clickedId: string; shift: boolean }
  | { kind: "resize"; handle: string; id: string; startWorld: Point; start: { x: number; y: number; w: number; h: number } }
  | { kind: "marquee"; startScreen: Point; union: string[] }
  | { kind: "pan"; startScreen: Point; startPan: Point }
  | { kind: "create"; tool: Tool; startWorld: Point; rect: Rect | null };

export function attachInteractions(editor: Editor, viewport: HTMLElement, hooks: InteractionHooks): void {
  let drag: Drag | null = null;
  let spaceHeld = false;
  let lastDown: { time: number; x: number; y: number } | null = null;
  // Touch: two fingers pinch-zoom and pan; the pointers are tracked for that.
  const pointers = new Map<number, Point>();
  let pinch: { distance: number; zoom: number; world: Point } | null = null;

  const layout = (): Map<string, LayoutEntry> => computeLayout(editor.doc);
  const screenPoint = (event: PointerEvent | WheelEvent | MouseEvent): Point => {
    const rect = viewport.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  /** Removes ids whose ancestor is also selected - moving both would double-shift. */
  const topMost = (ids: string[]): string[] => {
    const set = new Set(ids);
    return ids.filter((id) => {
      let parent = findParent(editor.doc.root, id);
      while (parent) {
        if (set.has(parent.id)) return false;
        parent = findParent(editor.doc.root, parent.id);
      }
      return true;
    });
  };

  const startMove = (event: PointerEvent, clickedId: string): void => {
    editor.beginHistory();
    const origins = new Map<string, { x: number; y: number }>();
    for (const id of topMost(editor.selectedIds())) {
      const node = findNode(editor.doc.root, id);
      if (node) origins.set(id, { x: node.x, y: node.y });
    }
    const p = screenPoint(event);
    drag = { kind: "move", startWorld: screenToWorld(editor.view, p.x, p.y), origins, moved: false, clickedId, shift: event.shiftKey };
  };

  const startResize = (event: PointerEvent, handle: string, id: string): void => {
    const node = findNode(editor.doc.root, id);
    if (!node) return;
    editor.beginHistory();
    const p = screenPoint(event);
    drag = { kind: "resize", handle, id, startWorld: screenToWorld(editor.view, p.x, p.y), start: { x: node.x, y: node.y, w: node.w, h: node.h } };
  };

  const startPan = (event: PointerEvent): void => {
    drag = { kind: "pan", startScreen: screenPoint(event), startPan: { x: editor.view.panX, y: editor.view.panY } };
    viewport.classList.add("is-panning");
  };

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
      drag = null;
      viewport.classList.remove("is-panning");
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

    if (editor.tool === "comment") {
      window.dispatchEvent(new CustomEvent("editor:comment-request", { detail: { worldX: world.x, worldY: world.y, screenX: p.x, screenY: p.y } }));
      return;
    }
    if (editor.tool === "text") {
      let id = "";
      editor.update((doc) => {
        const node = createNode("text", { x: Math.round(world.x), y: Math.round(world.y), w: 220, h: 28, text: "Text", name: "Text", fontSize: 20, fontWeight: 500 });
        doc.root.push(node);
        id = node.id;
      });
      editor.tool = "select";
      editor.select([id]);
      enterTextEdit(editor, id);
      return;
    }
    if (editor.tool === "icon") {
      const ref = icons.lastIcon();
      let id = "";
      editor.update((doc) => {
        const node = createNode("icon", {
          x: Math.round(world.x),
          y: Math.round(world.y),
          icon: ref,
          name: ref.library === "mui" ? ref.name : `${ref.set}:${ref.name}`,
        });
        doc.root.push(node);
        id = node.id;
      });
      editor.tool = "select";
      editor.select([id]);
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
        editor.update((doc) => {
          for (const id of ids) {
            const node = findNode(doc.root, id);
            if (node) node.link = { screen };
          }
        });
      }
      editor.tool = "select";
      editor.emit();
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
      if (event.shiftKey) editor.toggleSelect(hit.node.id);
      else if (!editor.selection.has(hit.node.id)) editor.select([hit.node.id]);
      startMove(event, hit.node.id);
    } else {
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
      const dx = Math.round(world.x - drag.startWorld.x);
      const dy = Math.round(world.y - drag.startWorld.y);
      if (dx !== 0 || dy !== 0) drag.moved = true;
      for (const [id, origin] of drag.origins) {
        const node = findNode(editor.doc.root, id);
        if (!node) continue;
        node.x = origin.x + dx;
        node.y = origin.y + dy;
      }
      editor.touchDoc();
    } else if (drag.kind === "resize") {
      const node = findNode(editor.doc.root, drag.id);
      if (!node) return;
      const dx = world.x - drag.startWorld.x;
      const dy = world.y - drag.startWorld.y;
      const { handle, start } = drag;
      let { x, y, w, h } = start;
      if (handle.includes("e")) w = start.w + dx;
      if (handle.includes("s")) h = start.h + dy;
      if (handle.includes("w")) {
        w = start.w - dx;
        x = start.x + dx;
      }
      if (handle.includes("n")) {
        h = start.h - dy;
        y = start.y + dy;
      }
      node.x = Math.round(x);
      node.y = Math.round(y);
      node.w = Math.max(4, Math.round(w));
      node.h = Math.max(4, Math.round(h));
      editor.touchDoc();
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
    viewport.classList.remove("is-panning");

    if (finished.kind === "move") {
      if (!finished.moved && !finished.shift && editor.selectedIds().length > 1) {
        editor.select([finished.clickedId]);
      }
      editor.commitHistory();
      editor.emit();
    } else if (finished.kind === "resize") {
      editor.commitHistory();
      editor.emit();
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
      const set = new Set(hits);
      const filtered = hits.filter((id) => {
        let parent = findParent(editor.doc.root, id);
        while (parent) {
          if (set.has(parent.id)) return false;
          parent = findParent(editor.doc.root, parent.id);
        }
        return true;
      });
      editor.select([...new Set([...finished.union, ...filtered])]);
    } else if (finished.kind === "pan") {
      editor.emit();
    } else if (finished.kind === "create") {
      editor.marquee = null;
      editor.tool = "select";
      const rect = finished.rect && finished.rect.w > 6 && finished.rect.h > 6 ? finished.rect : { x: finished.startWorld.x, y: finished.startWorld.y, w: 240, h: 160 };
      const parentHit = hitTest(layout(), editor.doc, finished.startWorld.x, finished.startWorld.y);
      const parentId = parentHit && parentHit.node.type === "frame" ? parentHit.node.id : null;
      const parentEntry = parentId ? layout().get(parentId) : null;
      // Children are positioned relative to their frame's absolute origin.
      const originX = parentEntry ? parentEntry.x : 0;
      const originY = parentEntry ? parentEntry.y : 0;
      let id = "";
      editor.update((doc) => {
        const node = createNode(finished.tool === "frame" ? "frame" : finished.tool === "ellipse" ? "ellipse" : "rect", {
          x: Math.round(rect.x - originX),
          y: Math.round(rect.y - originY),
          w: Math.round(rect.w),
          h: Math.round(rect.h),
        });
        insertNode(doc, node, parentId);
        id = node.id;
      });
      editor.select([id]);
    }
  });

  const endPointers = (event: PointerEvent): void => {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinch = null;
  };
  window.addEventListener("pointercancel", (event) => {
    endPointers(event);
    drag = null;
    viewport.classList.remove("is-panning");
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

  window.addEventListener("keydown", (event) => {
    const target = event.target as HTMLElement;
    const typing = Boolean(target.closest?.("input, textarea, select, [contenteditable]"));
    if (event.code === "Space" && !typing) {
      spaceHeld = true;
      viewport.classList.add("can-pan");
      event.preventDefault();
      return;
    }
    if (typing) return;
    // A modal (the project wizard, the shortcut sheet) owns the keyboard while open.
    if (document.querySelector(".wizard-backdrop, .keys-backdrop")) return;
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
    } else if (mod && key === "a") {
      event.preventDefault();
      editor.select(editor.doc.root.map((node) => node.id));
    } else if (mod && key === "j") {
      event.preventDefault();
      hooks.focusAgent();
    } else if (mod && key === "s") {
      event.preventDefault();
      hooks.save();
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
      if (editor.tool !== "select") {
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
      const step = event.shiftKey ? 10 : 1;
      const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
      const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
      nudge(editor, dx, dy);
    } else if (!mod && !event.altKey) {
      const tools: Record<string, Tool> = { v: "select", h: "hand", f: "frame", r: "rect", o: "ellipse", t: "text", i: "icon", c: "comment" };
      const tool = tools[key];
      if (tool) {
        editor.tool = tool;
        editor.emit();
      } else if (key === "l" && editor.selectedIds().length > 0) {
        editor.tool = "link";
        editor.emit();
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

function reorder(editor: Editor, direction: 1 | -1): void {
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
