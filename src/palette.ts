// The command palette: one search field over commands, screens and layers.

import { searchCommands, type Command } from "./commands.ts";

/** Opens the palette; the commands are collected when it opens, so they match the design. */
export function createPalette(dialog: HTMLDialogElement, collect: () => Command[]): () => void {
  const input = dialog.querySelector("input")!;
  const list = dialog.querySelector<HTMLElement>("[role=listbox]")!;
  let commands: Command[] = [];
  let results: Command[] = [];
  let active = 0;

  const run = (index: number): void => {
    const command = results[index];
    if (!command) return;
    dialog.close();
    command.run();
  };

  const setActive = (index: number): void => {
    active = index;
    [...list.children].forEach((option, at) => option.setAttribute("aria-selected", String(at === index)));
    const option = list.children[index];
    if (option?.id) input.setAttribute("aria-activedescendant", option.id);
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
        detail.className = "palette-detail";
        detail.textContent = command.detail;
        option.append(title, detail);
        if (command.shortcut) {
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
      none.className = "empty-note";
      none.textContent = "Nothing found";
      list.append(none);
    }
    setActive(0);
  };

  input.addEventListener("input", search);
  dialog.addEventListener("keydown", (event) => {
    // The editor behind must not react to what is typed here.
    event.stopPropagation();
    if (event.key === "Enter") {
      event.preventDefault();
      run(active);
    } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && results.length > 0) {
      event.preventDefault();
      setActive((active + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length);
    }
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });

  return () => {
    if (dialog.open) return;
    commands = collect();
    input.value = "";
    dialog.showModal();
    search();
  };
}
