// The find and replace panel over the canvas.

import type { Editor } from "./state.ts";
import { resolveColor } from "./model.ts";
import { colorToToken, findMatches, isInCopy, normalColor, replaceMatches, replaceObstacle, type FindKind, type FindMatch, type FindQuery } from "./find.ts";

export interface FindView {
  open(kind?: FindKind, find?: string): void;
  close(): void;
  /** Brings the results up to date after the design changed. */
  render(): void;
}

const KINDS: Array<{ id: FindKind; label: string; find: string; replace: string }> = [
  { id: "text", label: "Text", find: "Find text", replace: "Replace with" },
  { id: "name", label: "Layer names", find: "Find in layer names", replace: "Replace with" },
  { id: "color", label: "Colors", find: "#4f6bf0 or @token", replace: "New color or @token" },
  { id: "fontSize", label: "Font size", find: "16", replace: "New size" },
];
const FIELD_LABELS: Record<FindMatch["field"], string> = {
  text: "Text",
  name: "Name",
  fill: "Fill",
  textColor: "Text color",
  border: "Border",
  fontSize: "Font size",
  token: "Color token",
  label: "Form label",
};
const MAX_ROWS = 300;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

export function createFindView(root: HTMLElement, editor: Editor, hooks: { toast(message: string): void; jump(id: string): void }): FindView {
  let kind: FindKind = "text";
  let drawnFor = "";

  const form = el("form");
  const kinds = el("select");
  kinds.setAttribute("aria-label", "What to find");
  kinds.append(...KINDS.map((entry) => new Option(entry.label, entry.id)));
  const find = el("input");
  const replacement = el("input");
  for (const input of [find, replacement]) Object.assign(input, { type: "text", spellcheck: false });
  const options = el("div", "find-options");
  const toggle = (label: string): HTMLInputElement => {
    const wrap = el("label");
    const input = el("input");
    input.type = "checkbox";
    input.addEventListener("change", () => render());
    wrap.append(input, label);
    options.appendChild(wrap);
    return input;
  };
  const matchCase = toggle("Match case");
  const wholeWord = toggle("Whole words");
  const inSelection = toggle("In selection");
  const colors = el("div", "find-colors");
  const status = el("span", "overview-summary");
  status.setAttribute("role", "status");
  const replaceAll = el("button", "primary-btn", "Replace all");
  replaceAll.type = "submit";
  const makeToken = el("button", "ghost-btn", "Make it a token");
  makeToken.type = "button";
  makeToken.title = "Defines a color token under the name in the second field and uses it everywhere";
  const close = el("button", "icon-btn", "×");
  close.type = "button";
  close.setAttribute("aria-label", "Close find and replace");
  const results = el("div", "find-results");
  const head = el("div", "find-head");
  head.append(kinds, status, close);
  const actions = el("div", "find-actions");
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
      hooks.toast(obstacle);
      replacement.focus();
      return;
    }
    let count = 0;
    editor.update((doc) => {
      count = replaceMatches(doc, query(), replacement.value, only);
    });
    hooks.toast(count === 1 ? "Replaced 1 value" : `Replaced ${count} values`);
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
          const swatch = el("button", "find-swatch");
          swatch.type = "button";
          swatch.title = `${value}, used ${uses} times`;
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
    status.textContent = find.value ? (matches.length === 1 ? "1 match" : `${matches.length} matches`) : "";
    replaceAll.disabled = matches.length === 0;
    makeToken.classList.toggle("hidden", kind !== "color");
    makeToken.disabled = matches.length === 0 || find.value.trim().startsWith("@") || normalColor(find.value) === "none";
    results.replaceChildren(
      ...matches.slice(0, MAX_ROWS).map((match) => {
        const row = el("div", "find-row");
        const go = el("button", "find-match");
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
        const one = el("button", "ghost-btn small", "Replace");
        one.type = "button";
        one.disabled = isInCopy(editor.doc, match);
        if (one.disabled) one.title = "Names inside a copy follow the main version";
        one.addEventListener("click", () => replace(match));
        row.append(go, one);
        return row;
      }),
    );
    if (matches.length > MAX_ROWS) results.appendChild(el("p", "empty-note", `and ${matches.length - MAX_ROWS} more`));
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
    hooks.toast(`@${made.name} is now used in ${made.count} places`);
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
