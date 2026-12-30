// The stories and requirements the selected layers cover, and a search to link more.

import type { DesignDoc, DesignNode } from "../../core/design/model.ts";
import { addRequirements, findItems, ownItems } from "../../core/flow/requirements.ts";
import type { Editor } from "../../core/editing/state.ts";
import { addReference, coverageOf, isReference, parseSource, type Reference, removeReference, sourceText, type TrackedItem } from "../../core/flow/tracking.ts";
import { CHIP, CHIP_NAME, CHIP_REMOVE, SOURCE_LINK } from "../../ui/classes.ts";
import { createCombobox, optionList } from "../../ui/combobox.ts";
import { button, el } from "../../ui/dom.ts";
import { m } from "../../paraglide/messages.js";
import { findNode } from "../../core/design/tree.ts";

const MAX_SHOWN = 30;
const OPTIONS = "track-options w-full max-h-55 m-0 p-1 overflow-auto border border-base-300 rounded-lg bg-base-100 list-none";
const OPTION = "flex gap-1.5 py-1.25 px-1.5 rounded-lg cursor-pointer text-sm hover:bg-primary-soft aria-selected:bg-primary-soft";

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

function choiceRow({ key, title, isCovered }: Choice): HTMLElement {
  const row = el("li", OPTION);
  row.title = isCovered ? m.inspector_track_covered({ title }) : title;
  row.append(el("span", SOURCE_LINK, key), el("span", `track-title flex-1 min-w-0 truncate ${isCovered ? "text-muted" : ""}`, title));
  return row;
}

function trackedChip(ref: Reference, item: TrackedItem | undefined, unlink: () => void): HTMLElement {
  const name = item ? `${keyOf(item)} ${item.title}` : ref;
  const label = el(item?.url ? "a" : "span", `${CHIP_NAME} [color:inherit]`, name);
  if (item?.url) Object.assign(label, { href: item.url, target: "_blank", rel: "noreferrer" });
  label.title = item?.status ? `${name} · ${item.status}` : name;
  const remove = button(CHIP_REMOVE, "×", unlink);
  remove.setAttribute("aria-label", m.inspector_track_remove({ ref }));
  const chip = el("span", CHIP);
  chip.append(label, remove);
  return chip;
}

/** Chips of what the layers cover, and a search to link more or to write a new requirement. */
export function trackingField(editor: Editor, ids: readonly string[]): HTMLElement {
  const chips = el("div", "flex flex-wrap gap-1 max-w-full empty:hidden");
  const field = el("input", "input input-sm track-pick w-full");
  field.placeholder = m.inspector_track_placeholder();
  const list = optionList("track-options", OPTIONS);

  const layersOf = (doc: DesignDoc): DesignNode[] => ids.flatMap((id) => findNode(doc.root, id) ?? []);
  const linkedRefs = (): Set<Reference> => new Set(layersOf(editor.doc).flatMap((node) => node.tracks ?? []));

  const unlink = (ref: Reference): void => {
    editor.update((doc) => layersOf(doc).forEach((node) => removeReference(node, ref)));
    drawChips();
  };
  const drawChips = (): void => {
    const items = new Map([...ownItems(editor.doc), ...editor.tracked].map((item) => [item.ref, item]));
    chips.replaceChildren(...[...linkedRefs()].map((ref) => trackedChip(ref, items.get(ref), () => unlink(ref))));
  };

  const choose = (choice: Choice): void => {
    editor.update((doc) => {
      const ref = choice.refOf(doc);
      if (ref) addReference(layersOf(doc), ref);
    });
    field.value = "";
    drawChips();
    combobox.close();
  };
  const combobox = createCombobox<Choice>({
    field,
    list,
    label: m.inspector_track_label(),
    listLabel: m.inspector_requirements(),
    row: choiceRow,
    choose,
  });
  const offer = (): void => combobox.offer(choicesFor(editor, field.value, linkedRefs()));

  field.addEventListener("click", offer);
  field.addEventListener("input", offer);
  field.addEventListener("blur", combobox.close);
  field.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (combobox.isOpen()) combobox.move(event.key === "ArrowDown" ? 1 : -1);
      else offer();
    } else if (event.key === "Enter" && combobox.isOpen()) {
      event.preventDefault();
      choose(combobox.marked());
    } else if (event.key === "Escape" && combobox.isOpen()) {
      event.stopPropagation();
      combobox.close();
    }
  });

  drawChips();
  const box = el("div", "track-field-box flex flex-col items-start gap-1.25 relative");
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
