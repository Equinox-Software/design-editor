// Writing the requirements of the design: a line to add them, and fields to change one.

import type { Requirement } from "../../core/design/model.ts";
import { addRequirements, changeRequirement, removeRequirement } from "../../core/flow/requirements.ts";
import type { Editor } from "../../core/editing/state.ts";
import { m } from "../../paraglide/messages.js";
import { button, el } from "../../ui/dom.ts";
import { glyphButton, showGlyph } from "../../ui/glyphs.ts";

export interface RequirementEditor {
  /** The line that adds requirements. */
  composer: HTMLElement;
  title(requirement: Requirement): HTMLElement;
  actions(requirement: Requirement): HTMLElement[];
  /** Details and group, while they are unfolded. */
  details(requirement: Requirement): HTMLElement | null;
}

/** Runs a change that the fields already show. */
export type QuietUpdate = (run: () => void) => void;

const GROUPS = "requirement-groups";

export function createRequirementEditor(editor: Editor, redraw: () => void, quietly: QuietUpdate): RequirementEditor {
  const unfolded = new Set<string>();

  const groups = el("datalist");
  groups.id = GROUPS;

  const composer = el("form", "track-compose flex flex-wrap gap-1.5 [&_input]:flex-[1_1_280px]");
  const text = el("input", "input input-sm");
  Object.assign(text, { type: "text", placeholder: m.req_add_placeholder(), autocomplete: "off" });
  text.setAttribute("aria-label", m.req_new());
  const group = el("input", "input input-sm flex-[0_1_170px]!");
  Object.assign(group, { type: "text", placeholder: m.req_group_optional(), autocomplete: "off" });
  group.setAttribute("aria-label", m.req_group_new());
  group.setAttribute("list", GROUPS);
  const add = el("button", "btn btn-primary btn-sm");
  add.type = "submit";
  showGlyph(add, "plus", m.req_add());
  composer.append(text, group, add, groups);

  const submit = (written: string): void => {
    if (!written.trim()) return;
    editor.update((doc) => void addRequirements(doc, written, group.value));
    text.value = "";
    groups.replaceChildren(...[...new Set(editor.doc.requirements?.flatMap((entry) => entry.group ?? []))].map((name) => new Option(name, name)));
    redraw();
    text.focus();
  };
  composer.addEventListener("submit", (event) => {
    event.preventDefault();
    submit(text.value);
  });
  text.addEventListener("paste", (event) => {
    const pasted = event.clipboardData?.getData("text/plain") ?? "";
    if (!/\n./.test(pasted.trim())) return;
    event.preventDefault();
    submit(pasted);
  });

  const change = (id: string, values: Partial<Omit<Requirement, "id">>): void => editor.update((doc) => changeRequirement(doc, id, values));

  return {
    composer,
    title({ id, title }) {
      const field = el(
        "input",
        "track-title flex-[1_1_200px] min-w-0 py-0.75 px-1.5 border border-transparent rounded-lg bg-transparent text-base-content [font:inherit] hover:border-base-300 hover:bg-base-200 focus:border-base-300 focus:bg-base-200",
      );
      field.value = title;
      field.setAttribute("aria-label", m.req_title_of({ id }));
      field.addEventListener("keydown", (event) => {
        if (event.key === "Enter") field.blur();
      });
      field.addEventListener("change", () => {
        if (field.value.trim()) quietly(() => change(id, { title: field.value }));
        else field.value = title;
      });
      return field;
    },
    actions({ id, details }) {
      const isUnfolded = unfolded.has(id);
      const fold = glyphButton("btn btn-link btn-xs", "pencil", m.req_details(), details ?? m.req_details_hint(), () => {
        if (!unfolded.delete(id)) unfolded.add(id);
        redraw();
      });
      fold.setAttribute("aria-expanded", String(isUnfolded));
      const remove = button("btn btn-ghost btn-square btn-sm", "", () => editor.update((doc) => removeRequirement(doc, id)), m.req_delete_hint());
      showGlyph(remove, "trash");
      remove.setAttribute("aria-label", m.req_delete({ id }));
      return [fold, remove];
    },
    details({ id, group: name = "", details = "" }) {
      if (!unfolded.has(id)) return null;
      const box = el(
        "div",
        "flex flex-[1_0_100%] flex-wrap items-start gap-1.5 pl-19.5 [&_textarea]:flex-[1_1_280px] [&_textarea]:[font-family:inherit] [&_textarea]:resize-y [&_input]:flex-[0_1_170px]! max-[601px]:pl-0",
      );
      const words = el("textarea", "textarea textarea-sm");
      Object.assign(words, { value: details, rows: 3, placeholder: m.req_done_when() });
      words.setAttribute("aria-label", m.req_details_of({ id }));
      words.addEventListener("change", () => quietly(() => change(id, { details: words.value })));
      const place = el("input", "input input-sm");
      Object.assign(place, { type: "text", value: name, placeholder: m.req_group() });
      place.setAttribute("aria-label", m.req_group_of({ id }));
      place.setAttribute("list", GROUPS);
      place.addEventListener("change", () => {
        change(id, { group: place.value });
        redraw();
      });
      box.append(words, place);
      return box;
    },
  };
}
