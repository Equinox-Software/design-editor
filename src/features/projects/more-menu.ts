// The button that opens the menu of a project or a design. A click with the right button on the row opens the same menu.

import { glyphButton } from "../../ui/glyphs.ts";
import type { Menu, MenuItem } from "../../ui/menu.ts";

const BUTTON =
  "btn btn-ghost btn-xs project-more [.project-file-row_&]:hidden [.project-file-row:hover_&]:inline-flex [.project-file-row:focus-within_&]:inline-flex pointer-coarse:[.project-file-row_&]:inline-flex";

const itemsOf = new WeakMap<Element, () => MenuItem[]>();

export function menuButton(menu: Menu, label: string, items: () => MenuItem[]): HTMLButtonElement {
  const open = glyphButton(BUTTON, "more", label, label, () => {
    const { left, bottom } = open.getBoundingClientRect();
    menu.open(items(), left, bottom + 4);
  });
  itemsOf.set(open, items);
  open.setAttribute("aria-haspopup", "menu");
  return open;
}

/** What the menu of the project or design at an element offers. */
export function itemsAt(target: Element): MenuItem[] | null {
  const more = target.closest(".project-file-row, .project-head")?.querySelector(".project-more");
  return (more && itemsOf.get(more)?.()) ?? null;
}
