// The font in the settings: the one that comes with Slate, or files of one's own.

import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import type { Toast } from "../../ui/alert.ts";
import { el } from "../../ui/dom.ts";
import { ownFont, readFontFiles, setOwnFont, type FontFile, type FontRole } from "../../core/design/fonts.ts";
import { glyphButton } from "../../ui/glyphs.ts";

const ROLE_NAMES: Record<FontRole, () => string> = {
  regular: m.settings_font_regular,
  bold: m.settings_font_bold,
  italic: m.settings_font_italic,
  boldItalic: m.settings_font_bold_italic,
};

export function createFontControl(changed: () => void, toast: Toast): HTMLElement {
  const box = el("div", "flex items-center flex-wrap justify-end gap-2");
  const render = (): void => {
    const files = ownFont();
    const input = el("input");
    Object.assign(input, { type: "file", accept: ".ttf,.otf", multiple: true, hidden: true });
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
    const name = el("span", "max-w-45 truncate text-muted text-sm", files.length > 0 ? files[0].name : "Inter");
    name.title = files.map((file) => `${ROLE_NAMES[file.role]()}: ${file.name}`).join("\n");
    box.replaceChildren(name, input);
    if (files.length > 0)
      box.append(glyphButton("btn btn-outline btn-xs", "restore", m.settings_font_default(), m.settings_font_default(), () => void use(async () => [])));
    box.append(glyphButton("btn btn-outline btn-xs", "upload", m.settings_font_choose(), m.settings_font_choose(), () => input.click()));
  };
  render();
  return box;
}
