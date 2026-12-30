// Form fields, whose contents are not elements of the page.

import type { CapturedLayer } from "../../../../shared/live-protocol.ts";
import type { BoxLook } from "./box-look.ts";
import { type Container, type Origin, placeIn, type Scan, type ScannedElement } from "./scan.ts";
import { addText, fontSizeOf } from "./texts.ts";

const FIELDS = new Set(["INPUT", "TEXTAREA", "SELECT"]);
const PLACEHOLDER_COLOR = "rgb(117, 117, 117)";

export const isField = ({ tag }: ScannedElement): boolean => FIELDS.has(tag);
export const isMark = ({ element, tag }: ScannedElement): boolean => tag === "INPUT" && /^(checkbox|radio)$/.test((element as HTMLInputElement).type);

/** A checkbox or radio button as the browser draws it. */
export function scanMark({ element, box, name, selector, isShown }: ScannedElement, origin: Origin): CapturedLayer[] {
  if (!isShown) return [];
  const { checked, type } = element as HTMLInputElement;
  return [
    {
      ...placeIn(box, origin),
      name,
      selector,
      kind: "box",
      fill: checked ? "#1976D2" : "#FFFFFF",
      border: { color: "#767676", width: 1 },
      radius: type === "radio" ? box.width / 2 : 2,
    },
  ];
}

function valueOf({ element, tag }: ScannedElement): string {
  if (tag === "SELECT") return (element as HTMLSelectElement).selectedOptions[0]?.text ?? "";
  const { type, value } = element as HTMLInputElement;
  return type === "password" ? "•".repeat(value.length) : value;
}

/** What is written in a field, or its placeholder. */
export function addFieldText(scan: Scan, container: Container, { sides }: BoxLook): void {
  const { element, tag, style, box } = container;
  const value = valueOf(container);
  const left = box.left + Number.parseFloat(style.paddingLeft || "0") + sides.left.width;
  const height = fontSizeOf(style) * 1.3;
  const top = tag === "TEXTAREA" ? box.top + Number.parseFloat(style.paddingTop || "0") : box.top + (box.height - height) / 2;
  const rect = { left, top, width: Math.max(1, box.right - left - 4), height };
  addText(scan, container, value || (element as HTMLInputElement).placeholder || "", rect, { color: value ? style.color : PLACEHOLDER_COLOR });
}
