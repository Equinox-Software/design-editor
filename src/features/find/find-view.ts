// The find and replace panel over the canvas.

import { m } from "../../paraglide/messages.js";
import { SUMMARY } from "../../ui/classes.ts";
import { el } from "../../ui/dom.ts";
import type { Toast } from "../../ui/alert.ts";
import type { Editor } from "../../core/editing/state.ts";
import {
  colorToToken,
  findMatches,
  normalColor,
  replaceMatches,
  replaceObstacle,
  type FindKind,
  type FindMatch,
  type FindQuery,
} from "../../core/editing/find.ts";
import { showGlyph } from "../../ui/glyphs.ts";
import { colorSwatches } from "./find-colors.ts";
import { resultRows } from "./find-results.ts";

export interface FindView {
  open(kind?: FindKind, find?: string): void;
  close(): void;
  /** Brings the results up to date after the design changed. */
  render(): void;
}

const KINDS: Array<{ id: FindKind; label: string; find: string; replace: string }> = [
  { id: "text", label: m.find_kind_text(), find: m.find_text(), replace: m.find_replace_with() },
  { id: "name", label: m.find_kind_names(), find: m.find_names(), replace: m.find_replace_with() },
  { id: "color", label: m.find_kind_colors(), find: m.find_color(), replace: m.find_new_color() },
  { id: "fontSize", label: m.find_kind_size(), find: "16", replace: m.find_new_size() },
];

export function createFindView(root: HTMLElement, editor: Editor, hooks: { toast: Toast; jump(id: string): void }): FindView {
  let kind: FindKind = "text";
  let drawnFor = "";

  const form = el("form");
  const kinds = el("select", "select select-sm");
  kinds.setAttribute("aria-label", m.find_kind());
  kinds.append(...KINDS.map((entry) => new Option(entry.label, entry.id)));
  const find = el("input", "input input-sm");
  const replacement = el("input", "input input-sm");
  for (const input of [find, replacement]) Object.assign(input, { type: "text", spellcheck: false });
  const options = el(
    "div",
    "flex flex-wrap gap-y-1 gap-x-3 text-sm text-muted [&_label]:flex [&_label]:items-center [&_label]:gap-1.25 [&_input]:m-0 [&.no-words]:[&_label:not(:last-child)]:hidden",
  );
  const toggle = (label: string): HTMLInputElement => {
    const wrap = el("label");
    const input = el("input");
    input.type = "checkbox";
    input.addEventListener("change", () => render());
    wrap.append(input, label);
    options.appendChild(wrap);
    return input;
  };
  const matchCase = toggle(m.find_match_case());
  const wholeWord = toggle(m.find_whole_words());
  const inSelection = toggle(m.find_in_selection());
  const colors = el("div", "flex flex-wrap gap-1");
  const status = el("span", SUMMARY);
  status.setAttribute("role", "status");
  const replaceAll = el("button", "btn btn-primary btn-sm", m.find_replace_all());
  replaceAll.type = "submit";
  const makeToken = el("button", "btn btn-outline btn-sm");
  makeToken.type = "button";
  showGlyph(makeToken, "token", m.find_make_token(), m.find_make_token_title());
  const close = el("button", "btn btn-ghost btn-sm max-sm:hidden");
  close.type = "button";
  close.id = "find-close";
  showGlyph(close, "close", m.find_close(), m.close());
  const results = el("div", "overflow-auto min-h-0 my-0 -mx-1");
  const head = el("div", "flex items-center gap-2 [&_.overview-summary]:flex-1");
  head.append(kinds, status, close);
  const actions = el("div", "flex justify-end gap-1.5");
  actions.append(makeToken, replaceAll);
  form.append(head, find, replacement, options, colors, actions, results);
  root.replaceChildren(form);

  const query = (): FindQuery => ({
    kind,
    find: find.value,
    matchCase: matchCase.checked,
    wholeWord: wholeWord.checked,
    ...(inSelection.checked ? { within: editor.selectedIds() } : {}),
  });

  const replace = (only?: FindMatch): void => {
    const obstacle = replaceObstacle(kind, replacement.value);
    if (obstacle) {
      hooks.toast(obstacle, "warning");
      replacement.focus();
      return;
    }
    let count = 0;
    editor.update((doc) => {
      count = replaceMatches(doc, query(), replacement.value, only);
    });
    hooks.toast(m.find_replaced({ count }), "success");
  };

  const pickColor = (color: string): void => {
    find.value = color;
    render();
  };

  const render = (): void => {
    if (root.classList.contains("hidden")) return;
    const key = JSON.stringify([editor.docRevision, query()]);
    if (key === drawnFor) return;
    drawnFor = key;
    const { find: findHint, replace: replaceHint } = KINDS.find((entry) => entry.id === kind)!;
    find.placeholder = findHint;
    find.setAttribute("aria-label", findHint);
    replacement.placeholder = replaceHint;
    replacement.setAttribute("aria-label", replaceHint);
    options.classList.toggle("no-words", kind === "color" || kind === "fontSize");
    inSelection.disabled = editor.selection.size === 0 && !inSelection.checked;
    colors.classList.toggle("hidden", kind !== "color");
    if (kind === "color") colors.replaceChildren(...colorSwatches(editor, find.value, pickColor));
    const matches = find.value ? findMatches(editor.doc, query()) : [];
    status.textContent = find.value ? m.find_matches({ count: matches.length }) : "";
    replaceAll.disabled = matches.length === 0;
    makeToken.classList.toggle("hidden", kind !== "color");
    makeToken.disabled = matches.length === 0 || find.value.trim().startsWith("@") || normalColor(find.value) === "none";
    results.replaceChildren(...resultRows(editor.doc, matches, { jump: hooks.jump, replace }));
  };

  const hide = (): void => {
    root.classList.add("hidden");
  };

  kinds.addEventListener("change", () => {
    kind = kinds.value as FindKind;
    find.value = "";
    replacement.value = "";
    render();
    find.focus();
  });
  find.addEventListener("input", render);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (document.activeElement !== find) replace();
  });
  makeToken.addEventListener("click", () => {
    let made = { name: "", count: 0 };
    editor.update((doc) => {
      made = colorToToken(doc, find.value, replacement.value);
    });
    find.value = `@${made.name}`;
    replacement.value = "";
    hooks.toast(m.find_made_token({ token: made.name, count: made.count }), "success");
    drawnFor = "";
    render();
  });
  close.addEventListener("click", hide);
  root.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Escape") hide();
  });

  return {
    open: (wanted, text) => {
      if (wanted) kind = wanted;
      kinds.value = kind;
      if (text !== undefined) find.value = text;
      root.classList.remove("hidden");
      drawnFor = "";
      render();
      find.focus();
      find.select();
    },
    close: hide,
    render,
  };
}
