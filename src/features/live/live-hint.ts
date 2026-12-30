// What to do when the opened page is on another origin.

import { m } from "../../paraglide/messages.js";
import { showGlyph } from "../../ui/glyphs.ts";

export function showBridgeHint(hint: HTMLElement, copyText: (text: string, label: string) => void): void {
  const scriptUrl = new URL("api/live/bridge.js", document.baseURI).href;
  const snippet = `<script src="${scriptUrl}" data-slate-origin="${location.origin}"></script>`;
  hint.replaceChildren();
  const title = document.createElement("div");
  title.className = "text-base-content font-semibold";
  title.textContent = m.live_bridge_title();
  const note = document.createElement("div");
  note.textContent = m.live_bridge_text();
  const code = document.createElement("code");
  code.className = "block py-1.5 px-2 rounded-lg bg-base-200 font-mono text-xs wrap-anywhere";
  code.textContent = snippet;
  const actions = document.createElement("div");
  actions.className = "flex items-center gap-2 flex-wrap";
  const copy = document.createElement("button");
  copy.type = "button";
  copy.className = "btn btn-outline btn-sm";
  showGlyph(copy, "copy", m.live_bridge_copy());
  copy.addEventListener("click", () => copyText(snippet, m.live_bridge_script()));
  const warning = document.createElement("span");
  warning.className = "hint flex-1 min-w-0 truncate text-xs text-muted";
  warning.textContent = m.live_bridge_blank();
  actions.append(copy, warning);
  hint.append(title, note, code, actions);
  hint.classList.remove("hidden");
}
