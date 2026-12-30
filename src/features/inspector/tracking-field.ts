// The stories and requirements the selected layers cover, and a search to link more.

import type { DesignDoc, DesignNode } from "../../core/design/model.ts";
import { addRequirements, findItems, ownItems } from "../../core/flow/requirements.ts";
import type { Editor } from "../../core/editing/state.ts";
import { addReference, coverageOf, isReference, parseSource, type Reference, removeReference, sourceText, type TrackedItem } from "../../core/flow/tracking.ts";
import { CHIP, SOURCE_LINK } from "../../ui/classes.ts";
import { button, el } from "../../ui/dom.ts";
import { m } from "../../paraglide/messages.js";
import { findNode } from "../../core/design/tree.ts";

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
  const box = el("div", "track-field-box flex flex-col items-start gap-1.25 [&_a]:[color:inherit] [&_input]:w-full relative");
  const chips = el("div", "flex flex-wrap gap-1 max-w-full empty:hidden");
  const field = el("input", "input input-sm track-pick");
  const list = el(
    "ul",
    "track-options hidden w-full max-h-55 m-0 p-1 overflow-auto border border-base-300 rounded-lg bg-base-100 list-none [&_li]:flex [&_li]:gap-1.5 [&_li]:py-1.25 [&_li]:px-1.5 [&_li]:rounded-lg [&_li]:cursor-pointer [&_li]:text-sm [&_.track-title]:flex-1 [&_.track-title]:overflow-hidden [&_.track-title]:text-ellipsis [&_.track-title]:whitespace-nowrap [&_li]:hover:bg-primary-soft [&_li[aria-selected=true]]:bg-primary-soft",
  );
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
        const chip = el("span", CHIP);
        const label = item?.url
          ? el("a", "agent-tag-name min-w-0 py-0.5 px-1.5 truncate", name)
          : el("span", "agent-tag-name min-w-0 py-0.5 px-1.5 truncate", name);
        if (item?.url) Object.assign(label, { href: item.url, target: "_blank", rel: "noreferrer" });
        label.title = item?.status ? `${name} · ${item.status}` : name;
        const remove = button("min-w-6 min-h-6 -my-0.75 p-0", "×", () => {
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
        const option = el("li", choice.isCovered ? "covered [.track-options_&]:[&_.track-title]:text-muted" : "");
        option.id = `track-option-${index}`;
        option.setAttribute("role", "option");
        option.title = choice.isCovered ? m.inspector_track_covered({ title: choice.title }) : choice.title;
        option.append(el("span", SOURCE_LINK, choice.key), el("span", "track-title flex-[1_1_200px] min-w-0", choice.title));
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
