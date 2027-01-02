// A name field with a button that adds something.

import { el } from "../../ui/dom.ts";
import { showGlyph } from "../../ui/glyphs.ts";

/** `add` returns an error to show, or null. */
export function addForm(className: string, placeholder: string, buttonLabel: string, add: (name: string) => string | null): HTMLFormElement {
  const form = el("form", `flex items-center gap-1.5 ${className}`);
  const input = el("input", "input input-sm");
  input.placeholder = placeholder;
  input.setAttribute("aria-label", placeholder);
  input.addEventListener("input", () => input.setCustomValidity(""));
  const submit = el("button", "btn btn-outline btn-sm");
  submit.type = "submit";
  showGlyph(submit, "plus", buttonLabel);
  form.append(input, submit);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const error = add(input.value.trim());
    if (!error) return;
    input.setCustomValidity(error);
    input.reportValidity();
  });
  return form;
}
