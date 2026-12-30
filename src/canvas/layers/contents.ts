// What stands inside the element of a layer: its text, icon, title or placeholder.

import type { DesignNode, TextRun } from "../../core/design/model.ts";
import { iconKey } from "../../core/icons/icon-ref.ts";
import { icons } from "../../core/icons/icons.ts";
import type { LayerView } from "./layer-view.ts";
import type { ColorResolver } from "./paint.ts";

function createRun(run: TextRun, node: DesignNode, resolve: ColorResolver): HTMLElement {
  const span = document.createElement("span");
  span.className = "text-run whitespace-pre-wrap";
  span.textContent = run.text;
  if (run.bold) span.style.fontWeight = String(Math.max(600, Math.min(900, node.fontWeight + 200)));
  span.style.color = resolve(run.color ?? node.textColor);
  if (run.fontFamily) span.style.fontFamily = run.fontFamily;
  if (run.link) {
    span.style.textDecoration = "underline";
    span.title = run.link;
  }
  return span;
}

function updateRuns(view: LayerView, node: DesignNode, runs: TextRun[], resolve: ColorResolver): void {
  const colors = runs.map((run) => resolve(run.color ?? node.textColor)).join("\u0001");
  const signature = `${JSON.stringify(runs)}|${resolve(node.textColor)}|${node.fontWeight}|${colors}`;
  if (view.textValue === signature) return;
  view.textValue = signature;
  view.text?.remove();
  view.text = null;
  for (const element of view.runElements) element.remove();
  view.runElements = runs.map((run) => createRun(run, node, resolve));
  for (const element of view.runElements) view.wrapper.insertBefore(element, view.link);
}

export function updateText(view: LayerView, node: DesignNode, resolve: ColorResolver): void {
  if (node.runs && node.runs.length > 0) {
    updateRuns(view, node, node.runs, resolve);
    return;
  }
  if (view.runElements.length > 0) {
    for (const element of view.runElements) element.remove();
    view.runElements = [];
    view.text = document.createTextNode(node.text);
    view.wrapper.insertBefore(view.text, view.link);
    view.textValue = node.text;
    return;
  }
  if (!view.text || view.textValue === node.text) return;
  view.text.nodeValue = node.text;
  view.textValue = node.text;
}

/** Shows the icon as soon as it is loaded. */
export function updateIcon(view: LayerView, node: DesignNode): void {
  if (!view.icon || !node.icon) return;
  const glyph = icons.glyph(node.icon);
  if (!glyph) void icons.ensure([node.icon]);
  const key = iconKey(node.icon);
  if (view.glyph?.key === key && view.glyph.glyph === glyph) return;
  view.glyph = { key, glyph };
  if (!glyph) {
    view.icon.replaceChildren();
    return;
  }
  view.icon.setAttribute("viewBox", `0 0 ${glyph.width} ${glyph.height}`);
  view.icon.innerHTML = glyph.body;
}

/** A frame that is part of a form has no title. */
export function updateTitle(view: LayerView, node: DesignNode): void {
  if (!view.title) return;
  const title = node.jsonforms ? "" : node.name;
  if (view.titleValue !== title) {
    view.title.textContent = title;
    view.titleValue = title;
  }
  const display = node.jsonforms ? "none" : "";
  if (view.titleDisplay !== display) {
    view.title.style.display = display;
    view.titleDisplay = display;
  }
}

export function updateImagePlaceholder(view: LayerView): void {
  const hasImage = view.imageUrl !== null;
  if (!view.imagePlaceholder || view.hasImage === hasImage) return;
  view.hasImage = hasImage;
  view.imagePlaceholder.style.display = hasImage ? "none" : "";
  if (hasImage) view.wrapper.dataset.hasImage = "true";
  else delete view.wrapper.dataset.hasImage;
}
