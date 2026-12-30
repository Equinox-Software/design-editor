// The small shape that stands for a kind of layer in lists.

import type { NodeType } from "../core/design/model.ts";
import { el } from "./dom.ts";

const SHAPES: Record<NodeType, string> = {
  frame: "border-[1.5px] border-dashed border-current rounded-[1px]",
  rect: "border-[1.5px] border-solid border-current rounded-xs",
  ellipse: "border-[1.5px] border-solid border-current rounded-full",
  text: "text-xs font-semibold before:content-['T']",
  icon: "text-xs leading-2.75 before:content-['✦']",
  image: "border-[1.5px] border-solid border-current before:content-['▧']",
};

export function layerShape(type: NodeType): HTMLElement {
  return el("span", `shape shape-${type} size-2.75 ${SHAPES[type]}`);
}
