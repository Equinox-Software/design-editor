// The design tokens of the design.

import { renameToken } from "./rename-token.ts";
import type { Editor } from "../../core/editing/state.ts";
import { m } from "../../paraglide/messages.js";
import { hexOr } from "../../ui/colors.ts";
import { button, el } from "../../ui/dom.ts";
import { emptyState } from "../../ui/empty.ts";
import { stale } from "../../ui/stale.ts";

const ROW = "token-row flex items-center gap-2.5 py-2 px-2.5 border border-base-300 rounded-lg text-base hover:bg-base-200 control-motion";
const SWATCH =
  "size-7 rounded-lg border border-hairline flex-none p-0 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded-lg";
const NAME = "flex-1 overflow-hidden text-ellipsis";
const VALUE = "font-mono text-xs text-muted";
const DELETE = "bg-transparent text-muted text-sm py-0 px-0.5 opacity-0 rounded-sm focus-visible:opacity-80 [.token-row:hover_&]:opacity-80";
const SHARED_HEAD = "mt-3 mb-1 mx-1 text-base-content text-sm font-semibold [#tokens-list>&]:col-span-full";
const RENAME_STYLE = "border:none;background:var(--surface);font:inherit;font-size:12.5px;width:100%;border-radius:4px;padding:1px 3px;";

/** Puts an input in place of the name; what is entered counts when the input is left. */
function editName(editor: Editor, label: HTMLElement, name: string): void {
  const input = el("input");
  input.value = name;
  input.style.cssText = RENAME_STYLE;
  label.replaceWith(input);
  input.focus();
  input.select();
  input.addEventListener("blur", () => {
    const next = input.value.trim().replace(/^@/, "").replace(/\s+/g, "-");
    if (!next || next === name || editor.doc.tokens[next] !== undefined) editor.emit();
    else editor.update((doc) => renameToken(doc, name, next));
  });
  input.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Enter") input.blur();
    if (event.key === "Escape") editor.emit();
  });
}

function tokenRow(editor: Editor, name: string): HTMLElement {
  const value = editor.doc.tokens[name];
  const swatch = el("input", `${SWATCH} cursor-pointer`);
  swatch.type = "color";
  swatch.value = hexOr(value, "#000000");
  swatch.setAttribute("aria-label", m.tokens_color_of({ name }));
  swatch.addEventListener("input", () =>
    editor.update((doc) => {
      doc.tokens[name] = swatch.value;
    }),
  );
  const label = el("span", NAME, name);
  label.title = m.tokens_rename_title();
  label.addEventListener("dblclick", () => editName(editor, label, name));
  const remove = button(
    DELETE,
    "×",
    () =>
      editor.update((doc) => {
        delete doc.tokens[name];
      }),
    m.tokens_delete({ name }),
  );
  remove.setAttribute("aria-label", m.tokens_delete({ name }));
  const row = el("div", ROW);
  row.append(swatch, label, el("span", VALUE, value), remove);
  return row;
}

/** A token of a shared library, which can only be changed there. */
function sharedRow([name, value]: [string, string]): HTMLElement {
  const swatch = el("span", `${SWATCH} cursor-default`);
  swatch.style.background = hexOr(value, "#000000");
  const row = el("div", `${ROW} shared opacity-85`);
  row.append(swatch, el("span", NAME, name), el("span", VALUE, value));
  return row;
}

export function renderTokens(editor: Editor, container: HTMLElement): void {
  const { tokens, library } = editor.doc;
  if (!stale(container, JSON.stringify([tokens, library?.tokens]), editor)) return;
  const names = Object.keys(tokens).sort();
  const shared = Object.entries(library?.tokens ?? {})
    .filter(([name]) => tokens[name] === undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  if (names.length === 0 && shared.length === 0) {
    container.replaceChildren(emptyState("token", m.tokens_empty(), m.tokens_empty_text()));
    return;
  }
  container.replaceChildren(
    ...names.map((name) => tokenRow(editor, name)),
    ...(shared.length > 0 ? [el("div", SHARED_HEAD, m.tokens_shared())] : []),
    ...shared.map(sharedRow),
  );
}
