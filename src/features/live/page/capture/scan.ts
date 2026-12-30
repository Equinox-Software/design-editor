// What the parts of a capture share: the page, and the element at hand.

import type { CapturedLayer } from "../../../../shared/live-protocol.ts";
import type { ColorReader } from "./css-values.ts";

export interface Scan {
  win: Window;
  colorOf: ColorReader;
  /** Elements that do not belong to the page. */
  ignore(element: Element): boolean;
  /** How many layers there are so far. */
  count: number;
  isCut: boolean;
}

export interface Origin {
  x: number;
  y: number;
}

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ScannedElement {
  element: Element;
  /** In capitals, also for an SVG. */
  tag: string;
  style: CSSStyleDeclaration;
  box: DOMRect;
  isShown: boolean;
  name: string;
  selector: string;
}

/** An element whose contents are being collected. */
export interface Container extends ScannedElement {
  /** Where the layers inside are measured from. */
  inner: Origin;
  /** The color behind the layers inside. */
  behind: string;
  /** How much larger or smaller than its own size a transform shows the element. */
  scale: number;
  children: CapturedLayer[];
  /** How many texts of its own it has so far. */
  texts: number;
}

export const isTiny = ({ width, height }: DOMRect): boolean => width < 1 || height < 1;

export const placeIn = (box: DOMRect, origin: Origin): Pick<CapturedLayer, "x" | "y" | "w" | "h"> => ({
  x: box.left - origin.x,
  y: box.top - origin.y,
  w: box.width,
  h: box.height,
});
