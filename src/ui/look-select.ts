import { isLook, LOOKS, type Look } from "../core/components/looks.ts";
import { m } from "../paraglide/messages.js";
import { el } from "./dom.ts";

/** Chooses the UI library designs are shown in the look of; `unset` names what no choice means. */
export function lookSelect(value: Look | null, change: (look: Look | null) => void, unset: string | null = m.ui_look_unset()): HTMLSelectElement {
  const select = el("select", "select select-sm look-select max-w-42.5");
  for (const { id, label } of [...(unset === null ? [] : [{ id: "", label: unset }]), ...LOOKS]) {
    const option = el("option", "", id === "design" ? m.look_as_designed() : label);
    option.value = id;
    select.append(option);
  }
  select.value = value ?? "";
  select.addEventListener("change", () => change(isLook(select.value) ? select.value : null));
  return select;
}
