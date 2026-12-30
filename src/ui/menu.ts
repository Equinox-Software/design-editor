// A popup menu for the file menu and the canvas context menu.

import { showsShortcuts } from "./shortcut-label.ts";

/** The hint stands where other entries have their shortcut. */
export type MenuItem = { label: string; shortcut?: string; hint?: string; disabled?: boolean; run(): void } | "separator";

export interface Menu {
  open(items: MenuItem[], x: number, y: number): void;
  close(): void;
  isOpen(): boolean;
}

const EDGE = 8;

export function createMenu(root: HTMLElement): Menu {
  let returnFocus: HTMLElement | null = null;
  root.setAttribute("role", "menu");

  const isOpen = (): boolean => !root.classList.contains("hidden");
  const buttons = (): HTMLButtonElement[] => [...root.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];

  const close = (): void => {
    if (!isOpen()) return;
    root.classList.add("hidden");
    if (root.contains(document.activeElement)) returnFocus?.focus();
  };

  const open = (items: MenuItem[], x: number, y: number): void => {
    if (!isOpen()) returnFocus = document.activeElement as HTMLElement | null;
    root.replaceChildren(
      ...items.map((item) => {
        if (item === "separator") {
          const line = document.createElement("div");
          line.className = "h-px my-1 mx-1.5 bg-base-300";
          line.setAttribute("role", "separator");
          return line;
        }
        const button = document.createElement("button");
        button.type = "button";
        button.setAttribute("role", "menuitem");
        button.disabled = item.disabled ?? false;
        const label = document.createElement("span");
        label.textContent = item.label;
        const key = document.createElement("kbd");
        key.textContent = item.hint ?? (showsShortcuts() ? (item.shortcut ?? "") : "");
        button.append(label, key);
        button.addEventListener("click", () => {
          close();
          item.run();
        });
        return button;
      }),
    );
    root.classList.remove("hidden");
    const { offsetWidth: width, offsetHeight: height } = root;
    root.style.left = `${Math.max(EDGE, Math.min(x, window.innerWidth - width - EDGE))}px`;
    root.style.top = `${Math.max(EDGE, Math.min(y, window.innerHeight - height - EDGE))}px`;
    buttons()[0]?.focus();
  };

  root.addEventListener("keydown", (event) => {
    event.stopPropagation();
    const all = buttons();
    const index = all.indexOf(document.activeElement as HTMLButtonElement);
    const next = { ArrowDown: (index + 1) % all.length, ArrowUp: (index - 1 + all.length) % all.length, Home: 0, End: all.length - 1 }[event.key];
    if (next !== undefined) {
      event.preventDefault();
      all[next]?.focus();
    } else if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      close();
    }
  });
  window.addEventListener(
    "pointerdown",
    (event) => {
      if (!root.contains(event.target as Node)) close();
    },
    { capture: true },
  );
  window.addEventListener("blur", close);

  return { open, close, isOpen };
}
