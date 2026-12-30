// The lines of the settings about newer versions of the page.

import type { UpdateSource } from "../../core/product/updates.ts";
import { m } from "../../paraglide/messages.js";
import { say } from "../../ui/alert.ts";
import { button, el } from "../../ui/dom.ts";

export interface UpdateSettings {
  /** The version of the page, in words. */
  version: string;
  state: "unknown" | "checking" | "current" | "available" | "failed";
  /** What the state is about: the newer version, the problem, or when it was checked. */
  detail: string;
  /** Where the page comes from unless something else is set. */
  original: UpdateSource;
  /** What is set; empty for the original. */
  chosen: UpdateSource;
  choose(source: UpdateSource): void;
  check(): void;
  open(): void;
  /** What can be done while the page comes from the browser instead of the file; null when it does not. */
  kept: { save(): void; drop(): void } | null;
}

export function updateControl({ state, detail, check, open }: UpdateSettings): HTMLElement {
  const box = el("div", "flex flex-wrap items-center justify-end gap-y-2 gap-x-2.5 max-sm:justify-start");
  const words = { unknown: m.update_state_unknown(), checking: m.update_checking(), current: m.update_state_current(), available: m.update_state_available() };
  if (state === "failed") {
    const problem = el("p", "empty:hidden basis-full m-0 text-sm");
    say(problem, detail, "warning");
    box.append(button("btn btn-outline btn-sm", m.update_check(), check), problem);
    return box;
  }
  const status = el(
    "span",
    `inline-flex items-center gap-1.75 text-muted text-sm before:size-1.75 before:rounded-full before:bg-line-strong [&.on]:before:bg-success${state === "current" ? " on" : ""}`,
    words[state],
  );
  status.title = detail;
  const act = state === "available" ? button("btn btn-primary btn-sm", m.update_show(), open) : button("btn btn-outline btn-sm", m.update_check(), check);
  act.disabled = state === "checking";
  box.append(status, act);
  return box;
}

export function keptPageControl({ save, drop }: NonNullable<UpdateSettings["kept"]>): HTMLElement {
  const box = el("div", "flex flex-wrap justify-end gap-2 max-sm:justify-start");
  box.append(button("btn btn-outline btn-sm", m.update_kept_save(), save), button("btn btn-ghost btn-sm", m.update_kept_drop(), drop));
  return box;
}

export function updateSourceControl({ original, chosen, choose }: UpdateSettings): HTMLElement {
  const box = el("div", "grid grid-cols-[minmax(0,260px)_90px] gap-2 max-sm:grid-cols-[minmax(0,1fr)_90px]");
  const field = (key: keyof UpdateSource, label: string): HTMLInputElement => {
    const input = el("input", "input input-sm");
    Object.assign(input, { value: chosen[key], placeholder: original[key], spellcheck: false, autocomplete: "off" });
    input.setAttribute("aria-label", label);
    input.addEventListener("change", () => choose({ url: url.value.trim(), branch: branch.value.trim() }));
    return input;
  };
  const url = field("url", m.update_source_url());
  const branch = field("branch", m.update_source_branch());
  box.append(url, branch);
  return box;
}
