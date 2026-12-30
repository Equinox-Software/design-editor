// The command palette: one search field over commands, screens and layers.

import { m } from "../paraglide/messages.js";
import { searchCommands, type Command } from "./commands.ts";
import { showsShortcuts } from "./shortcut-label.ts";

/** Opens the palette; the commands are collected when it opens, so they match the design. */
export function createPalette(dialog: HTMLDialogElement, collect: () => Command[]): () => void {
  const input = dialog.querySelector("input")!;
  const list = dialog.querySelector<HTMLElement>("[role=listbox]")!;
  let commands: Command[] = [];
  let results: Command[] = [];
  let active = 0;
  let returnFocus: HTMLElement | null = null;

  const close = (restore = false): void => {
    dialog.close();
    if (restore) returnFocus?.focus();
  };

  const run = (index: number): void => {
    const command = results[index];
    if (!command) return;
    close();
    command.run();
  };

  const setActive = (index: number): void => {
    active = index;
    const options = [...list.querySelectorAll("[role=option]")];
    options.forEach((option, at) => option.setAttribute("aria-selected", String(at === index)));
    const option = options[index];
    if (option) input.setAttribute("aria-activedescendant", option.id);
    else input.removeAttribute("aria-activedescendant");
    option?.scrollIntoView({ block: "nearest" });
  };

  const search = (): void => {
    results = searchCommands(commands, input.value);
    list.replaceChildren(
      ...results.map((command, index) => {
        const option = document.createElement("div");
        option.id = `palette-option-${index}`;
        option.setAttribute("role", "option");
        const title = document.createElement("span");
        title.textContent = command.title;
        const detail = document.createElement("span");
        detail.className = "flex-1 text-muted text-sm";
        detail.textContent = command.detail;
        option.append(title, detail);
        if (command.shortcut && showsShortcuts()) {
          const key = document.createElement("kbd");
          key.textContent = command.shortcut;
          option.append(key);
        }
        option.addEventListener("pointermove", () => {
          if (active !== index) setActive(index);
        });
        option.addEventListener("click", () => run(index));
        return option;
      }),
    );
    if (results.length === 0) {
      const none = document.createElement("div");
      none.className = "empty-note pt-0.5 pb-1.5 px-1.5 text-muted text-sm leading-[1.5]";
      none.textContent = m.palette_nothing_found();
      list.append(none);
    }
    setActive(0);
  };

  input.addEventListener("input", search);
  dialog.addEventListener("keydown", (event) => {
    // The editor behind must not react to what is typed here.
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      close(true);
    } else if (event.key === "Enter") {
      event.preventDefault();
      run(active);
    } else if (event.key === "Home" && results.length > 0) {
      event.preventDefault();
      setActive(0);
    } else if (event.key === "End" && results.length > 0) {
      event.preventDefault();
      setActive(results.length - 1);
    } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && results.length > 0) {
      event.preventDefault();
      setActive((active + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length);
    }
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) close(true);
  });

  return () => {
    if (dialog.open) return;
    returnFocus = typeof HTMLElement !== "undefined" && document.activeElement instanceof HTMLElement ? document.activeElement : null;
    commands = collect();
    input.value = "";
    dialog.showModal();
    search();
  };
}
