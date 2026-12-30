// The elements of one layer, and what was last written to them.

import type { Dressed } from "../../core/components/looks.ts";
import { type DesignNode, type NodeType, clipsContent } from "../../core/design/model.ts";
import type { IconGlyph } from "../../core/icons/icon-set.ts";
import { m } from "../../paraglide/messages.js";
import { el } from "../../ui/dom.ts";
import type { Paint } from "./paint.ts";

export interface LayerView {
  wrapper: HTMLElement;
  /** Where child layers live: frame content or a plain children layer. */
  content: HTMLElement;
  title: HTMLElement | null;
  text: Text | null;
  /** Text runs currently in the wrapper, when they are not a plain Text node. */
  runElements: HTMLElement[];
  /** Inline SVG of an icon layer. */
  icon: SVGSVGElement | null;
  /** Placeholder shown by an image layer without a picture. */
  imagePlaceholder: HTMLElement | null;
  /** Navigation badge (a real element - ::after is the JSONForms badge). */
  link: HTMLElement;
  /** What the layer covers; made for the layers that cover something. */
  tracks: HTMLElement | null;

  left: number;
  top: number;
  width: number;
  height: number;
  hidden: boolean;
  paint: Paint | null;
  motion: Dressed["motion"];
  motionColor: string;
  textValue: string;
  titleValue: string;
  titleDisplay: string;
  controlKey: string;
  linkValue: string;
  tracksValue: string;
  glyph: { key: string; glyph: IconGlyph | null } | null;
  imageName: string | undefined;
  imageRaw: string | undefined;
  imageUrl: string | null;
  /** Whether the placeholder stands back for a picture; null before the first render. */
  hasImage: boolean | null;
  screen: { id: string; state: string; isStart: boolean } | null;
  childElements: HTMLElement[];
  /** The render that last came across the layer. */
  seen: number;
}

const LAYERS: Record<NodeType, string> = {
  frame: "overflow-visible",
  rect: "",
  ellipse: "",
  text: "whitespace-pre-wrap wrap-anywhere leading-[1.3] p-0 overflow-hidden [&.editing]:outline-[1.5px] [&.editing]:outline-primary [&.editing]:cursor-text [&.editing]:select-text",
  icon: "grid place-items-center overflow-hidden",
  image: "",
};

function createTitle(): HTMLElement {
  return el(
    "span",
    "frame-title absolute bottom-full left-0 max-w-[calc(100%_*_var(--zoom,1))] transform-[scale(calc(1_/_var(--zoom,1)))] origin-bottom-left mb-[calc(4px_/_var(--zoom,1))] py-px px-1 text-xs text-muted bg-canvas truncate cursor-text rounded-sm [&.editing]:outline-[1.5px] [&.editing]:outline-primary [&.editing]:text-base-content [&.editing]:bg-base-100 [&.editing]:cursor-text [&.editing]:select-text [&.editing]:overflow-visible [&.editing]:max-w-none [&.editing]:text-clip [&.editing]:z-2 [.frame-content_&]:hidden [.preview-world_&]:hidden! [.node[data-state]:not([data-state=default])>&]:after:content-['_·_'_attr(data-state)] [.node[data-state]:not([data-state=default])>&]:after:opacity-55 [.node[data-start=true]>&]:before:content-['▶_'] [.node[data-start=true]>&]:before:text-primary",
  );
}

function createIcon(): SVGSVGElement {
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("class", "icon-glyph size-full block fill-current pointer-events-none");
  icon.setAttribute("aria-hidden", "true");
  return icon;
}

function createImagePlaceholder(): HTMLElement {
  const placeholder = el(
    "span",
    "image-placeholder absolute inset-0 flex items-center justify-center p-2 pointer-events-none [&_svg]:size-7 [&_svg]:fill-none [&_svg]:stroke-current [&_svg]:stroke-[1.5] [&_svg]:[stroke-linecap:round] [&_svg]:[stroke-linejoin:round] [&_svg]:opacity-80",
  );
  placeholder.innerHTML =
    '<span class="flex items-center gap-1.75 max-w-full py-1.5 px-2.5 border border-base-300 rounded-lg bg-base-100 text-muted text-xs leading-[1.2] shadow-island"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M4.8 17l5.2-4.4 3.8 3.2 2.6-2.2 3 2.8"/></svg></span>';
  placeholder.firstElementChild!.append(el("span", "", m.tool_image()));
  return placeholder;
}

function createContent(node: DesignNode): HTMLElement {
  if (node.type === "frame") {
    const content = el(
      "div",
      "frame-content [box-shadow:inherit] [.world-inner>.node>&]:[--zoom:initial] [#world>.world-inner>.node>&]:[&.is-clipped]:[content-visibility:auto]",
    );
    content.style.position = "absolute";
    content.style.overflow = clipsContent(node) ? "hidden" : "visible";
    return content;
  }
  const content = el("div", "node-children [.world-inner>.node>&]:[--zoom:initial]");
  content.style.position = "absolute";
  content.style.inset = "0";
  return content;
}

function createLinkBadge(): HTMLElement {
  const link = el(
    "span",
    "link-badge [.preview-world_&]:hidden! absolute right-0 bottom-0 max-w-full py-0 px-1 rounded-sm bg-primary-soft text-primary font-mono text-xs leading-3.5 truncate pointer-events-none [#stage.no-links_&]:hidden",
  );
  link.style.display = "none";
  return link;
}

export function createLayerView(node: DesignNode): LayerView {
  const { type } = node;
  const wrapper = el("div", `node node-${type} absolute select-none ${LAYERS[type]}`);
  wrapper.dataset.id = node.id;
  const title = type === "frame" ? createTitle() : null;
  const text = type === "text" ? document.createTextNode("") : null;
  const icon = type === "icon" ? createIcon() : null;
  const imagePlaceholder = type === "image" ? createImagePlaceholder() : null;
  const content = createContent(node);
  const link = createLinkBadge();
  for (const part of [title, text, icon, imagePlaceholder, content, link]) if (part) wrapper.appendChild(part);

  return {
    wrapper,
    content,
    title,
    text,
    runElements: [],
    icon,
    imagePlaceholder,
    link,
    tracks: null,
    left: Number.NaN,
    top: Number.NaN,
    width: Number.NaN,
    height: Number.NaN,
    hidden: false,
    paint: null,
    motion: undefined,
    motionColor: "",
    textValue: "",
    titleValue: "",
    titleDisplay: "",
    controlKey: "",
    linkValue: "",
    tracksValue: "",
    glyph: null,
    imageName: undefined,
    imageRaw: undefined,
    imageUrl: null,
    hasImage: null,
    screen: null,
    childElements: [],
    seen: 0,
  };
}
