// What to do when the opened page is on another origin.

import { m } from "../../paraglide/messages.js";
import { showGlyph } from "../../ui/glyphs.ts";

export function showBridgeHint(hint: HTMLElement, copyText: (text: string, label: string) => void): void {
  const scriptUrl = new URL("api/live/bridge.js", document.baseURI).href;
  const snippet = `<script src="${scriptUrl}" data-slate-origin="${location.origin}"></script>`;
  hint.replaceChildren();
  const title = document.createElement("div");
  title.className = "live-hint-title";
  title.textContent = m.live_bridge_title();
  const note = document.createElement("div");
  note.textContent = m.live_bridge_text();
  const code = document.createElement("code");
  code.className = "live-snippet";
  code.textContent = snippet;
  const actions = document.createElement("div");
  actions.className = "live-hint-actions";
  const copy = document.createElement("button");
  copy.type = "button";
  copy.className = "btn btn-outline btn-sm";
  showGlyph(copy, "copy", m.live_bridge_copy());
  copy.addEventListener("click", () => copyText(snippet, m.live_bridge_script()));
  const warning = document.createElement("span");
  warning.className = "hint";
  warning.textContent = m.live_bridge_blank();
  actions.append(copy, warning);
  hint.append(title, note, code, actions);
  hint.classList.remove("hidden");
}
