// The stories and requirements the selected layer covers.

import { findNode } from "../../core/model.ts";
import type { Editor } from "../../core/state.ts";
import { addReference, isReference, parseSource, removeReference, sourceText } from "../../core/tracking.ts";
import { button, el } from "../../ui/dom.ts";

/** Chips of what a layer covers, and a field to add more. */
export function trackingField(editor: Editor, id: string): HTMLElement {
  const box = el("div", "track-field-box");
  const node = findNode(editor.doc.root, id);
  const titles = new Map(editor.tracked.map((item) => [item.ref, item]));
  for (const ref of node?.tracks ?? []) {
    const item = titles.get(ref);
    const chip = el("span", "agent-tag");
    const name = item ? `${item.kind === "requirement" ? item.type : ref} ${item.title}` : ref;
    const label = item ? el("a", "agent-tag-name", name) : el("span", "agent-tag-name", name);
    if (item) Object.assign(label, { href: item.url, target: "_blank", rel: "noreferrer" });
    label.title = item?.status ? `${name} · ${item.status}` : name;
    const remove = button("agent-tag-remove", "×", () => editor.update((doc) => {
      const target = findNode(doc.root, id);
      if (target) removeReference(target, ref);
    }));
    remove.setAttribute("aria-label", `Does not cover ${ref}`);
    chip.append(label, remove);
    box.append(chip);
  }
  const field = el("input");
  Object.assign(field, { type: "text", placeholder: "Story, e.g. SHOP-12", spellcheck: false });
  field.setAttribute("aria-label", "Add an epic, story or requirement");
  const list = el("datalist");
  list.id = "tracked-items";
  list.append(...editor.tracked.map((item) => {
    const option = el("option", "", item.title);
    option.value = item.ref;
    return option;
  }));
  field.setAttribute("list", list.id);
  field.addEventListener("change", () => {
    const source = parseSource(field.value);
    const ref = titles.has(field.value.trim()) ? field.value.trim() : source ? sourceText(source) : field.value.trim();
    field.classList.toggle("invalid", ref !== "" && !isReference(ref));
    if (!isReference(ref)) return;
    editor.update((doc) => addReference([findNode(doc.root, id)].flatMap((target) => target ?? []), ref));
  });
  box.append(field, list);
  return box;
}
