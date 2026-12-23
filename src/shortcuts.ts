// The keyboard shortcut sheet (opened with "?" or the dock's Keys button):
// one catalog of every shortcut, grouped by what the keys act on.

export interface Shortcut {
  keys: string;
  label: string;
}

export interface ShortcutGroup {
  title: string;
  shortcuts: Shortcut[];
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: "Tools",
    shortcuts: [
      { keys: "V", label: "Select" },
      { keys: "H", label: "Pan" },
      { keys: "F", label: "Frame" },
      { keys: "R", label: "Rectangle" },
      { keys: "O", label: "Ellipse" },
      { keys: "T", label: "Text" },
      { keys: "I", label: "Icon" },
      { keys: "C", label: "Comment" },
      { keys: "L", label: "Link the selection to a screen" },
    ],
  },
  {
    title: "Edit",
    shortcuts: [
      { keys: "⌘ Z", label: "Undo" },
      { keys: "⇧ ⌘ Z", label: "Redo" },
      { keys: "⌘ D", label: "Duplicate" },
      { keys: "⌘ A", label: "Select all" },
      { keys: "⌫", label: "Delete" },
      { keys: "← ↑ → ↓", label: "Nudge 1px (⇧ 10px)" },
      { keys: "⌘ ]", label: "Bring forward" },
      { keys: "⌘ [", label: "Send backward" },
    ],
  },
  {
    title: "View",
    shortcuts: [
      { keys: "Space + drag", label: "Pan" },
      { keys: "⌘ scroll", label: "Zoom to the cursor" },
      { keys: "⌘ + / −", label: "Zoom in / out" },
      { keys: "1", label: "Zoom to 100%" },
      { keys: "0", label: "Fit the design" },
      { keys: "Two fingers", label: "Pinch to zoom (touch)" },
    ],
  },
  {
    title: "Text",
    shortcuts: [
      { keys: "Enter", label: "Edit the selected text layer" },
      { keys: "Enter", label: "Commit while editing" },
      { keys: "⇧ Enter", label: "Line break while editing" },
      { keys: "Esc", label: "Cancel while editing" },
    ],
  },
  {
    title: "Files",
    shortcuts: [
      { keys: "⌘ S", label: "Save" },
      { keys: "⌘ O", label: "Open a file" },
      { keys: "⌘ J", label: "Agent" },
    ],
  },
  {
    title: "General",
    shortcuts: [
      { keys: "?", label: "This shortcut sheet" },
      { keys: "Esc", label: "Close a dialog, reset the tool, deselect" },
    ],
  },
];

export interface ShortcutsSheet {
  open(): void;
  close(): void;
  toggle(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Builds the sheet on demand and removes it again on close. */
export function createShortcutsSheet(): ShortcutsSheet {
  let root: HTMLElement | null = null;

  const close = (): void => {
    root?.remove();
    root = null;
  };

  const open = (): void => {
    close();
    const backdrop = el("div", "keys-backdrop");
    const panel = el("div", "keys-panel");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-label", "Keyboard shortcuts");

    const head = el("header", "keys-head");
    head.appendChild(el("h2", "keys-title", "Keyboard shortcuts"));
    const closeButton = el("button", "icon-btn keys-close", "×");
    closeButton.type = "button";
    closeButton.setAttribute("aria-label", "Close");
    closeButton.addEventListener("click", close);
    head.appendChild(closeButton);

    const body = el("div", "keys-body");
    for (const group of SHORTCUT_GROUPS) {
      const section = el("section", "keys-group");
      section.appendChild(el("h3", "keys-group-title", group.title));
      for (const shortcut of group.shortcuts) {
        const row = el("div", "keys-row");
        row.append(el("span", "keys-label", shortcut.label), el("kbd", "keys-combo", shortcut.keys));
        section.appendChild(row);
      }
      body.appendChild(section);
    }

    panel.append(head, body, el("div", "keys-note", "⌘ is Ctrl on Windows and Linux."));
    backdrop.appendChild(panel);
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) close();
    });
    backdrop.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    });
    document.body.appendChild(backdrop);
    root = backdrop;
    closeButton.focus();
  };

  return { open, close, toggle: () => (root ? close() : open()) };
}
