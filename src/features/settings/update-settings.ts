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
}

export function updateControl({ state, detail, check, open }: UpdateSettings): HTMLElement {
  const box = el("div", "claude-control");
  const words = { unknown: m.update_state_unknown(), checking: m.update_checking(), current: m.update_state_current(), available: m.update_state_available() };
  if (state === "failed") {
    const problem = el("p", "claude-status");
    say(problem, detail, "warning");
    box.append(button("btn btn-outline btn-sm", m.update_check(), check), problem);
    return box;
  }
  const status = el("span", `settings-state${state === "current" ? " on" : ""}`, words[state]);
  status.title = detail;
  const act = state === "available" ? button("btn btn-primary btn-sm", m.update_show(), open) : button("btn btn-outline btn-sm", m.update_check(), check);
  act.disabled = state === "checking";
  box.append(status, act);
  return box;
}

export function updateSourceControl({ original, chosen, choose }: UpdateSettings): HTMLElement {
  const box = el("div", "update-source");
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
