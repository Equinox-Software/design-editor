// Icons in HTML.

import type { IconRef } from "../../core/design/model.ts";
import { iconKey } from "../../core/icons/icon-ref.ts";
import { type Element, element } from "./markup.ts";

/** An icon of any set, drawn by the web component of Iconify. */
export const iconElement = (ref: IconRef, size = 24, className?: string): Element =>
  element("iconify-icon", { icon: iconKey(ref), width: String(size), height: String(size), class: className || undefined });
