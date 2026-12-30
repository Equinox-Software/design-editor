// The strip of canvas tools.

import type { Editor, Tool } from "../../core/editing/state.ts";
import { m } from "../base/i18n.ts";
import { $ } from "../base/page.ts";

const ICONS: Record<string, string> = {
  select: '<path d="M4 2.5l8.5 7.2-3.8.5 2.1 4.3-1.8.9-2.1-4.3L4 14z"/>',
  hand: '<path d="M5.5 10V5.2a1.1 1.1 0 0 1 2.2 0v4M7.7 9V3.6a1.1 1.1 0 0 1 2.2 0V9M9.9 9V4.8a1.1 1.1 0 0 1 2.2 0v6.4c0 2.4-1.9 4.3-4.3 4.3-1.5 0-2.6-.6-3.4-2l-1.2-2.3a1.1 1.1 0 0 1 1.9-1.1l1 1.6"/>',
  frame: '<rect x="4.5" y="4.5" width="7" height="7" rx="1.2"/><path d="M6 2.5v2M10 2.5v2M6 11.5v2M10 11.5v2M2.5 6h2M2.5 10h2M11.5 6h2M11.5 10h2"/>',
  rect: '<rect x="3" y="4" width="10" height="8" rx="1.8"/>',
  ellipse: '<circle cx="8" cy="8" r="5.2"/>',
  text: '<path d="M3.2 3.5h9.6M8 3.5v9M5.6 12.5h4.8"/>',
  icon: '<path d="M8 2.3l1.8 3.7 4 .6-2.9 2.8.7 4L8 11.5l-3.6 1.9.7-4-2.9-2.8 4-.6z"/>',
  image: '<rect x="2.5" y="3.5" width="11" height="9" rx="1.5"/><circle cx="6" cy="6.4" r="1.1"/><path d="M3.5 11l3-2.6 2.2 1.9 1.6-1.4 2.2 2.1"/>',
  comment: '<path d="M3 4.2h10v6.2H7.2L4.4 12.8v-2.4H3z"/>',
  tag: '<circle cx="8" cy="8" r="2.3"/><path d="M10.3 5.7v3.2a1.6 1.6 0 0 0 3.2 0V8A5.5 5.5 0 1 0 11 12.6"/>',
};

const TOOLS: Array<{ tool: Tool; label: () => string; shortcut: string }> = [
  { tool: "select", label: () => m.tool_select(), shortcut: "V" },
  { tool: "hand", label: () => m.tool_pan(), shortcut: "H" },
  { tool: "frame", label: () => m.tool_frame(), shortcut: "F" },
  { tool: "rect", label: () => m.tool_rect(), shortcut: "R" },
  { tool: "ellipse", label: () => m.tool_ellipse(), shortcut: "O" },
  { tool: "text", label: () => m.tool_text(), shortcut: "T" },
  { tool: "icon", label: () => m.tool_icon(), shortcut: "I" },
  { tool: "image", label: () => m.tool_image(), shortcut: "M" },
  { tool: "comment", label: () => m.tool_comment(), shortcut: "C" },
  { tool: "tag", label: () => m.tool_tag(), shortcut: "A" },
];

/** Fills the toolbar; the result shows the active tool there and on the canvas. */
export function createToolbar(editor: Editor, viewport: HTMLElement): () => void {
  const toolbar = $("#toolbar");

  for (const [index, entry] of TOOLS.entries()) {
    if (index === 2) {
      const separator = document.createElement("div");
      separator.className = "w-px h-5 bg-base-300 my-0 mx-0.75";
      toolbar.appendChild(separator);
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className =
      "tool-btn size-8 bg-transparent rounded-lg grid place-items-center text-base-content hover:bg-base-200 [&.active]:bg-base-content [&.active]:text-inverse [&_svg]:size-4 [&_svg]:fill-none [&_svg]:stroke-current [&_svg]:stroke-[1.5] [&_svg]:[stroke-linecap:round] [&_svg]:[stroke-linejoin:round] pointer-coarse:size-10 control-motion press";
    button.dataset.tool = entry.tool;
    const label = entry.label();
    button.title = `${label} (${entry.shortcut})`;
    button.setAttribute("aria-label", label);
    button.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true">${ICONS[entry.tool]}</svg>`;
    button.addEventListener("click", () => {
      editor.tool = entry.tool;
      editor.emit();
    });
    button.classList.toggle("active", entry.tool === editor.tool);
    button.setAttribute("aria-keyshortcuts", entry.shortcut);
    button.tabIndex = index === 0 ? 0 : -1;
    toolbar.appendChild(button);
  }

  // The toolbar is one Tab stop; arrow keys move between tools.
  const toolButtons = [...toolbar.querySelectorAll<HTMLButtonElement>(".tool-btn")];
  for (const button of toolButtons) {
    button.addEventListener("focus", () => {
      for (const other of toolButtons) other.tabIndex = other === button ? 0 : -1;
    });
  }
  toolbar.addEventListener("keydown", (event) => {
    const index = toolButtons.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    const last = toolButtons.length - 1;
    let next: number | null = null;
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = index === 0 ? last : index - 1;
    else if (event.key === "ArrowRight" || event.key === "ArrowDown") next = index === last ? 0 : index + 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    if (next === null) return;
    event.preventDefault();
    toolButtons[next].focus();
  });

  let shownTool: Tool | null = null;
  function renderTool(): void {
    if (shownTool === editor.tool) return;
    viewport.classList.remove(`tool-${shownTool}`);
    viewport.classList.add(`tool-${editor.tool}`);
    shownTool = editor.tool;
    for (const button of toolbar.querySelectorAll<HTMLElement>(".tool-btn")) {
      button.classList.toggle("active", button.dataset.tool === editor.tool);
    }
  }
  return renderTool;
}
