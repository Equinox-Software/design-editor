// The elements of the overlay. Each has a key and is used again by the next
// render, and the ones a render does not ask for are removed.

import type { Bounds } from "../../core/geometry/box.ts";
import type { View } from "../../core/geometry/camera.ts";
import { el, setClass } from "../../ui/dom.ts";
import { type Point, worldToScreen } from "../coordinates.ts";

export class OverlayPainter {
  view: View = { zoom: 1, panX: 0, panY: 0 };
  private readonly overlay: HTMLElement;
  private readonly elements = new Map<string, HTMLElement>();
  /** What this render asked for, from back to front. */
  private shown: HTMLElement[] = [];

  constructor(overlay: HTMLElement) {
    this.overlay = overlay;
  }

  begin(view: View): void {
    this.view = view;
    this.shown = [];
  }

  /** Where a place of the canvas is on the overlay. */
  at(x: number, y: number): Point {
    return worldToScreen(this.view, x, y);
  }

  element<Tag extends "div" | "button" = "div">(key: string, className: string, tag?: Tag): HTMLElementTagNameMap[Tag] {
    let element = this.elements.get(key);
    if (!element) {
      element = el(tag ?? "div");
      this.elements.set(key, element);
    }
    setClass(element, className);
    this.shown.push(element);
    return element as HTMLElementTagNameMap[Tag];
  }

  /** A box around a part of the canvas. */
  box(key: string, { x, y, w, h }: Bounds, className: string): HTMLElement {
    const element = this.element(key, className);
    const at = this.at(x, y);
    placeBox(element, { x: at.x, y: at.y, w: w * this.view.zoom, h: h * this.view.zoom });
    return element;
  }

  finish(): void {
    if (this.shown.length === 0 && this.elements.size === 0 && this.overlay.childElementCount === 0) return;
    const keep = new Set<Element>(this.shown);
    for (const [key, element] of this.elements) if (!keep.has(element)) this.elements.delete(key);
    for (const child of [...this.overlay.children]) if (!keep.has(child)) child.remove();
    let current = this.overlay.firstElementChild;
    for (const element of this.shown) {
      if (element === current) current = current.nextElementSibling;
      else this.overlay.insertBefore(element, current);
    }
  }
}

export function place(element: HTMLElement, x: number, y: number): void {
  element.style.left = `${x}px`;
  element.style.top = `${y}px`;
}

export function placeBox(element: HTMLElement, { x, y, w, h }: Bounds): void {
  place(element, x, y);
  element.style.width = `${w}px`;
  element.style.height = `${h}px`;
}

export function setText(element: Element, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}

export function setTitle(element: HTMLElement, title: string): void {
  if (element.title !== title) element.title = title;
}

export function setData(element: HTMLElement, key: string, value: string): void {
  if (element.dataset[key] !== value) element.dataset[key] = value;
}
