// The font in the settings: the one that comes with Slate, or files of one's own.

import { errorMessage } from "../../shared/text.ts";
import type { Toast } from "../../ui/alert.ts";
import { ownFont, readFontFiles, setOwnFont, type FontFile, type FontRole } from "../../core/fonts.ts";

const ROLE_NAMES: Record<FontRole, string> = { regular: "Regular", bold: "Bold", italic: "Italic", boldItalic: "Bold italic" };

export function createFontRow(changed: () => void, toast: Toast): HTMLElement {
  const row = document.createElement("div");
  row.className = "settings-row";
  const render = (): void => {
    const files = ownFont();
    const label = document.createElement("span");
    label.className = "settings-label";
    label.textContent = "Font of the editor and of exported PDFs";
    const hint = document.createElement("small");
    hint.textContent =
      files.length > 0
        ? files.map(({ role, name }) => `${ROLE_NAMES[role]}: ${name}`).join(", ")
        : "Inter. To use your own, choose its .ttf or .otf files, all styles at once.";
    label.append(hint);
    const input = document.createElement("input");
    Object.assign(input, { type: "file", accept: ".ttf,.otf", multiple: true, hidden: true });
    const actions = document.createElement("span");
    actions.className = "font-actions";
    const button = (text: string, run: () => void): void => {
      const made = document.createElement("button");
      Object.assign(made, { type: "button", className: "ghost-btn small", textContent: text });
      made.addEventListener("click", run);
      actions.append(made);
    };
    const use = async (read: () => Promise<FontFile[]>): Promise<void> => {
      try {
        await setOwnFont(await read());
        changed();
      } catch (cause) {
        toast(errorMessage(cause), "error");
      }
      render();
    };
    input.addEventListener("change", () => input.files?.length && void use(() => readFontFiles(input.files!)));
    if (files.length > 0) button("Use Inter", () => void use(async () => []));
    button("Choose files", () => input.click());
    actions.append(input);
    row.replaceChildren(label, actions);
  };
  render();
  return row;
}
