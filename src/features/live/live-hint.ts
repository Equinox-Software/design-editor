// What to do when the opened page is on another origin.

import { showGlyph } from "../../ui/glyphs.ts";

export function showBridgeHint(hint: HTMLElement, copyText: (text: string, label: string) => void): void {
  const scriptUrl = new URL("api/live/bridge.js", document.baseURI).href;
  const snippet = `<script src="${scriptUrl}" data-slate-origin="${location.origin}"></script>`;
  hint.replaceChildren();
  const title = document.createElement("div");
  title.className = "live-hint-title";
  title.textContent = "This page is on another origin";
  const note = document.createElement("div");
  note.textContent = "Add the bridge script to the project (or any page you want to edit), then open it again:";
  const code = document.createElement("code");
  code.className = "live-snippet";
  code.textContent = snippet;
  const actions = document.createElement("div");
  actions.className = "live-hint-actions";
  const copy = document.createElement("button");
  copy.type = "button";
  copy.className = "btn btn-outline btn-sm";
  showGlyph(copy, "copy", "Copy script");
  copy.addEventListener("click", () => copyText(snippet, "bridge script"));
  const warning = document.createElement("span");
  warning.className = "hint";
  warning.textContent = "If the page stays blank it may refuse to be embedded (X-Frame-Options).";
  actions.append(copy, warning);
  hint.append(title, note, code, actions);
  hint.classList.remove("hidden");
}
