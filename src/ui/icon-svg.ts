// Draws an icon of a design. Icons load late, so a drawing can be filled when its icon is there.

import type { IconRef } from "../core/design/model.ts";
import type { IconCatalog } from "../core/icons/icons.ts";

/** Draws the icon in the element; returns false while it is not loaded. */
export function fillIconSvg(svg: SVGElement, icon: IconRef, catalog: IconCatalog): boolean {
  const glyph = catalog.glyph(icon);
  svg.setAttribute("viewBox", glyph ? `0 0 ${glyph.width} ${glyph.height}` : "0 0 24 24");
  svg.innerHTML = glyph?.body ?? "";
  return glyph !== null && glyph !== undefined;
}

export function iconSvg(icon: IconRef, catalog: IconCatalog): SVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("aria-hidden", "true");
  fillIconSvg(svg, icon, catalog);
  return svg;
}
