// The fields of the dialog that creates and imports projects.

import { m } from "../../paraglide/messages.js";
import { el } from "../../ui/dom.ts";

export const WIZARD_INPUT = "wizard-input pointer-coarse:text-lg pointer-coarse:leading-5.5";
export const WIZARD_LABEL = "text-base-content text-sm font-semibold";

export function wizardField(label: string, control: HTMLElement): HTMLElement {
  const field = el("label", "[.wizard-more>&]:mt-2 flex flex-col gap-1.5 text-sm text-muted");
  field.append(el("span", WIZARD_LABEL, label), control);
  return field;
}

export function textInput(settings: { id: string; name?: string; value?: string; placeholder: string }): HTMLInputElement {
  return Object.assign(el("input", `input ${WIZARD_INPUT}`), { spellcheck: false, ...settings });
}

export const nameInput = (id: string, value = ""): HTMLInputElement => textInput({ id, name: "name", value, placeholder: m.project_wizard_name() });
