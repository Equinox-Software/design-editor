// The find and replace panel over the canvas.

import { m } from "../../paraglide/messages.js";
import { SUMMARY } from "../../ui/classes.ts";
import { el } from "../../ui/dom.ts";
import type { Toast } from "../../ui/alert.ts";
import type { Editor } from "../../core/editing/state.ts";
import {
  colorToToken,
  findMatches,
  isInCopy,
  normalColor,
  replaceMatches,
  replaceObstacle,
  type FindKind,
  type FindMatch,
  type FindQuery,
} from "../../core/editing/find.ts";
import { glyphButton, showGlyph } from "../../ui/glyphs.ts";
import { resolveColor } from "../../core/design/tokens.ts";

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
const FIELD_LABELS: Record<FindMatch["field"], string> = {
  text: m.find_kind_text(),
  name: m.find_field_name(),
  fill: m.find_field_fill(),
  textColor: m.find_field_text_color(),
  border: m.find_field_border(),
  fontSize: m.find_kind_size(),
  token: m.find_field_token(),
  label: m.find_field_label(),
};
const MAX_ROWS = 300;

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

  /** Every color of the design, the most used first, to pick from. */
  const renderColors = (): void => {
    colors.classList.toggle("hidden", kind !== "color");
    if (kind !== "color") return;
    const counts = new Map<string, number>();
    const count = (value: string): void => void (value !== "none" && counts.set(normalColor(value), (counts.get(normalColor(value)) ?? 0) + 1));
    for (const { node } of editor.layout().values()) {
      count(node.fill);
      if (node.type === "text" || node.type === "icon") count(node.textColor);
      if (node.border) count(node.border.color);
    }
    colors.replaceChildren(
      ...[...counts]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 24)
        .map(([value, uses]) => {
          const swatch = el(
            "button",
            "size-5 p-0 border border-hairline rounded-sm aria-pressed:outline-2 aria-pressed:outline-primary aria-pressed:outline-offset-1",
          );
          swatch.type = "button";
          swatch.title = m.find_color_uses({ color: value, count: uses });
          swatch.setAttribute("aria-label", swatch.title);
          swatch.setAttribute("aria-pressed", String(normalColor(find.value) === value));
          swatch.style.background = resolveColor(editor.doc, value);
          swatch.addEventListener("click", () => {
            find.value = value;
            render();
          });
          return swatch;
        }),
    );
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
    renderColors();
    const matches = find.value ? findMatches(editor.doc, query()) : [];
    status.textContent = find.value ? m.find_matches({ count: matches.length }) : "";
    replaceAll.disabled = matches.length === 0;
    makeToken.classList.toggle("hidden", kind !== "color");
    makeToken.disabled = matches.length === 0 || find.value.trim().startsWith("@") || normalColor(find.value) === "none";
    results.replaceChildren(
      ...matches.slice(0, MAX_ROWS).map((match) => {
        const row = el("div", "flex items-center gap-1.5 py-0 px-1 rounded-lg hover:bg-base-200");
        const go = el(
          "button",
          "flex-1 min-w-0 py-1 px-0 bg-transparent text-left text-base [&_span]:block [&_span]:overflow-hidden [&_span]:text-ellipsis [&_span]:whitespace-nowrap [&_small]:block [&_small]:overflow-hidden [&_small]:text-ellipsis [&_small]:whitespace-nowrap [&_small]:text-muted [&_small]:text-xs",
        );
        go.type = "button";
        go.append(
          el(
            "span",
            "",
            match.field === "text" || match.field === "name" || match.field === "label" ? match.value : `${FIELD_LABELS[match.field]} ${match.value}`,
          ),
          el("small", "", match.path),
        );
        go.disabled = match.id === null;
        go.addEventListener("click", () => match.id && hooks.jump(match.id));
        const isFixed = isInCopy(editor.doc, match);
        const one = glyphButton("btn btn-outline btn-xs", "replace", m.find_replace_one(), isFixed ? m.find_replace_fixed() : m.find_replace_one_title(), () =>
          replace(match),
        );
        one.disabled = isFixed;
        row.append(go, one);
        return row;
      }),
    );
    if (matches.length > MAX_ROWS)
      results.appendChild(el("p", "empty-note pt-0.5 pb-1.5 px-1.5 text-muted text-sm leading-[1.5]", m.find_more({ count: matches.length - MAX_ROWS })));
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
