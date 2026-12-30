// The design tokens of the design.

import { walkNodes } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { m } from "../../paraglide/messages.js";
import { el } from "../../ui/dom.ts";
import { emptyState } from "../../ui/empty.ts";
import { hexOr, iconButton } from "../../ui/fields.ts";
import { stale } from "../../ui/stale.ts";

export function renderTokens(editor: Editor, container: HTMLElement): void {
  if (!stale(container, JSON.stringify([editor.doc.tokens, editor.doc.library?.tokens]), editor)) return;
  container.replaceChildren();
  const names = Object.keys(editor.doc.tokens).sort();
  const shared = Object.entries(editor.doc.library?.tokens ?? {})
    .filter(([name]) => editor.doc.tokens[name] === undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  if (names.length === 0 && shared.length === 0) {
    container.appendChild(emptyState("token", m.tokens_empty(), m.tokens_empty_text()));
    return;
  }
  for (const name of names) {
    const row = el("div", "token-row");
    const value = editor.doc.tokens[name];

    const swatch = document.createElement("input");
    swatch.type = "color";
    swatch.className = "token-swatch";
    swatch.value = hexOr(value, "#000000");
    swatch.setAttribute("aria-label", m.tokens_color_of({ name }));
    swatch.addEventListener("input", () => {
      editor.update((doc) => {
        doc.tokens[name] = swatch.value;
      });
    });
    row.appendChild(swatch);

    const nameEl = el("span", "token-name");
    nameEl.textContent = name;
    nameEl.title = m.tokens_rename_title();
    nameEl.addEventListener("dblclick", () => {
      const input = document.createElement("input");
      input.value = name;
      input.style.cssText = "border:none;background:var(--surface);font:inherit;font-size:12.5px;width:100%;border-radius:4px;padding:1px 3px;";
      nameEl.replaceWith(input);
      input.focus();
      input.select();
      const commit = (): void => {
        const next = input.value.trim().replace(/^@/, "").replace(/\s+/g, "-");
        if (!next || next === name || editor.doc.tokens[next] !== undefined) {
          editor.emit();
          return;
        }
        editor.update((doc) => {
          doc.tokens[next] = doc.tokens[name];
          delete doc.tokens[name];
          walkNodes(doc.root, (node) => {
            const rewrite = (value: string): string => (value === `@${name}` ? `@${next}` : value);
            node.fill = rewrite(node.fill);
            node.textColor = rewrite(node.textColor);
            if (node.border) node.border.color = rewrite(node.border.color);
          });
        });
      };
      input.addEventListener("blur", commit);
      input.addEventListener("keydown", (event) => {
        event.stopPropagation();
        if (event.key === "Enter") input.blur();
        if (event.key === "Escape") editor.emit();
      });
    });
    row.appendChild(nameEl);

    const valueEl = el("span", "token-value");
    valueEl.textContent = value;
    row.appendChild(valueEl);

    const del = iconButton("token-delete", m.tokens_delete({ name }), "×");
    del.addEventListener("click", () => {
      editor.update((doc) => {
        delete doc.tokens[name];
      });
    });
    row.appendChild(del);
    container.appendChild(row);
  }
  if (shared.length > 0) {
    const head = el("div", "token-shared-head");
    head.textContent = m.tokens_shared();
    container.appendChild(head);
    for (const [name, value] of shared) {
      const row = el("div", "token-row shared");
      const swatch = el("span", "token-swatch token-shared-swatch");
      swatch.style.background = hexOr(value, "#000000");
      const nameEl = el("span", "token-name");
      nameEl.textContent = name;
      const valueEl = el("span", "token-value");
      valueEl.textContent = value;
      row.append(swatch, nameEl, valueEl);
      container.appendChild(row);
    }
  }
}
