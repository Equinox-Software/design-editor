// The search for everything that can be run by name.

import type { Editor } from "../../core/editing/state.ts";
import { createPalette } from "../../ui/palette.ts";
import { keys } from "../../ui/shortcut-label.ts";
import { m } from "../base/i18n.ts";
import { $ } from "../base/page.ts";
import type { Looks } from "../settings/look.ts";
import type { Views } from "../shell/views.ts";
import type { Actions } from "./actions.ts";
import { collectCommands } from "./commands.ts";

/** The result opens it. */
export function createCommandSearch(editor: Editor, actions: Actions, views: Views, looks: Looks): () => void {
  const open = createPalette($<HTMLDialogElement>("#palette"), () => collectCommands(editor, actions, views, looks.framework()));
  const button = $<HTMLButtonElement>("#palette-open");
  button.title = `${m.search_commands()} (${keys("K")})`;
  button.addEventListener("click", open);
  return open;
}
