// The stories and requirements the selected layers cover, and a search to link more.

import { type DesignDoc, type DesignNode, findNode } from "../../core/design/model.ts";
import { addRequirements, findItems, ownItems } from "../../core/flow/requirements.ts";
import type { Editor } from "../../core/editing/state.ts";
import { addReference, coverageOf, isReference, parseSource, type Reference, removeReference, sourceText, type TrackedItem } from "../../core/flow/tracking.ts";
import { button, el } from "../../ui/dom.ts";
import { m } from "../../paraglide/messages.js";

const MAX_SHOWN = 30;

interface Choice {
  key: string;
  title: string;
  isCovered?: boolean;
  /** Links the layers; gets the reference where it still has to be made. */
  refOf(doc: DesignDoc): Reference | undefined;
}

const keyOf = (item: TrackedItem): string => (item.kind === "requirement" ? item.type : item.ref);

/** What fits the search, and what else the typed text can mean: a key Slate does not know yet, or a new requirement. */
function choicesFor(editor: Editor, query: string, linked: ReadonlySet<Reference>): Choice[] {
  const text = query.trim();
  const coverage = coverageOf(editor.doc);
  const items = editor.requirements();
  const found = findItems(items, text, coverage).filter(({ ref }) => !linked.has(ref));
  const choices = found
    .slice(0, MAX_SHOWN)
    .map((item): Choice => ({ key: keyOf(item), title: item.title, isCovered: coverage.has(item.ref), refOf: () => item.ref }));
  if (!text) return choices;
  const source = parseSource(text);
  const ref = source ? sourceText(source) : text;
  if (isReference(ref)) {
    if (!linked.has(ref) && !items.some((item) => item.ref === ref)) choices.push({ key: ref, title: m.inspector_track_key(), refOf: () => ref });
  } else choices.push({ key: m.inspector_track_new(), title: text, refOf: (doc) => addRequirements(doc, text)[0] });
  return choices;
}

/** Chips of what the layers cover, and a search to link more or to write a new requirement. */
export function trackingField(editor: Editor, ids: readonly string[]): HTMLElement {
  const box = el("div", "track-field-box");
  const chips = el("div", "track-chips");
  const field = el("input", "track-pick");
  const list = el("ul", "track-options hidden");
  Object.assign(field, { type: "text", placeholder: m.inspector_track_placeholder(), spellcheck: false, autocomplete: "off" });
  for (const [name, value] of Object.entries({
    role: "combobox",
    "aria-label": m.inspector_track_label(),
    "aria-expanded": "false",
    "aria-controls": "track-options",
    "aria-autocomplete": "list",
  }))
    field.setAttribute(name, value);
  list.id = "track-options";
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", m.inspector_requirements());

  const layersOf = (doc: DesignDoc): DesignNode[] => ids.flatMap((id) => findNode(doc.root, id) ?? []);
  const linkedRefs = (): Set<Reference> => new Set(layersOf(editor.doc).flatMap((node) => node.tracks ?? []));

  const drawChips = (): void => {
    const items = new Map([...ownItems(editor.doc), ...editor.tracked].map((item) => [item.ref, item]));
    chips.replaceChildren(
      ...[...linkedRefs()].map((ref) => {
        const item = items.get(ref);
        const name = item ? `${keyOf(item)} ${item.title}` : ref;
        const chip = el("span", "agent-tag");
        const label = item?.url ? el("a", "agent-tag-name", name) : el("span", "agent-tag-name", name);
        if (item?.url) Object.assign(label, { href: item.url, target: "_blank", rel: "noreferrer" });
        label.title = item?.status ? `${name} · ${item.status}` : name;
        const remove = button("agent-tag-remove", "×", () => {
          editor.update((doc) => layersOf(doc).forEach((node) => removeReference(node, ref)));
          drawChips();
        });
        remove.setAttribute("aria-label", m.inspector_track_remove({ ref }));
        chip.append(label, remove);
        return chip;
      }),
    );
  };

  let choices: Choice[] = [];
  let active = 0;

  const close = (): void => {
    list.classList.add("hidden");
    field.setAttribute("aria-expanded", "false");
    field.removeAttribute("aria-activedescendant");
  };

  const mark = (index: number): void => {
    active = index;
    [...list.children].forEach((option, at) => option.setAttribute("aria-selected", String(at === index)));
    const option = list.children[index];
    if (!option) return;
    field.setAttribute("aria-activedescendant", option.id);
    option.scrollIntoView?.({ block: "nearest" });
  };

  const pick = (choice: Choice): void => {
    editor.update((doc) => {
      const ref = choice.refOf(doc);
      if (ref) addReference(layersOf(doc), ref);
    });
    field.value = "";
    drawChips();
    close();
  };

  const open = (): void => {
    choices = choicesFor(editor, field.value, linkedRefs());
    list.replaceChildren(
      ...choices.map((choice, index) => {
        const option = el("li", choice.isCovered ? "covered" : "");
        option.id = `track-option-${index}`;
        option.setAttribute("role", "option");
        option.title = choice.isCovered ? m.inspector_track_covered({ title: choice.title }) : choice.title;
        option.append(el("span", "track-key", choice.key), el("span", "track-title", choice.title));
        // The press must not take the focus out of the field, which would close the list first.
        option.addEventListener("mousedown", (event) => event.preventDefault());
        option.addEventListener("click", () => pick(choice));
        return option;
      }),
    );
    list.classList.toggle("hidden", choices.length === 0);
    field.setAttribute("aria-expanded", String(choices.length > 0));
    if (choices.length > 0) mark(0);
  };

  field.addEventListener("click", open);
  field.addEventListener("input", open);
  field.addEventListener("blur", close);
  field.addEventListener("keydown", (event) => {
    const isOpen = !list.classList.contains("hidden");
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) open();
      else mark((active + (event.key === "ArrowDown" ? 1 : choices.length - 1)) % choices.length);
    } else if (event.key === "Enter" && isOpen) {
      event.preventDefault();
      pick(choices[active]);
    } else if (event.key === "Escape" && isOpen) {
      event.stopPropagation();
      close();
    }
  });

  drawChips();
  box.append(chips, field, list);
  return box;
}

/** Puts the cursor into the search for requirements and shows what there is. */
export function openTrackingField(inspector: HTMLElement): void {
  const field = inspector.querySelector<HTMLInputElement>(".track-pick");
  const section = field?.closest("details");
  if (section) section.open = true;
  field?.scrollIntoView({ block: "center" });
  field?.focus();
  field?.click();
}
