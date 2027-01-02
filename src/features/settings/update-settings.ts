// The lines of the settings about newer versions of the page.

import type { UpdateHelper } from "../../core/product/update-helper.ts";
import type { UpdateSource } from "../../core/product/updates.ts";
import { m } from "../../paraglide/messages.js";
import { say } from "../../ui/alert.ts";
import { chooseFiles } from "../../ui/choose-files.ts";
import { button, el } from "../../ui/dom.ts";

export interface UpdateSettings {
  /** The version of the page, in words. */
  version: string;
  /** For a repository that only gives the page to people who signed in; null for one that Slate reads itself. */
  signedIn: {
    host: string;
    folder: string;
    knownFolder: string;
    setFolder(path: string): void;
    take(file: File): void;
    helper: UpdateHelper | null;
    setDaily(isDaily: boolean): Promise<void>;
  } | null;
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

const BOX = "flex flex-wrap items-center justify-end gap-y-2 gap-x-2.5 max-sm:justify-start";

const problemLine = (text: string): HTMLElement => {
  const problem = el("p", "empty:hidden basis-full m-0 text-sm");
  say(problem, text, "warning");
  return problem;
};

export function updateControl(settings: UpdateSettings): HTMLElement {
  const { state, detail, check, open, signedIn } = settings;
  const box = el("div", BOX);
  const words = {
    unknown: m.update_state_unknown(),
    checking: signedIn ? m.update_waiting() : m.update_checking(),
    current: m.update_state_current(),
    available: m.update_state_available(),
  };
  if (state === "failed") {
    if (signedIn) {
      const choose = (): void => chooseFiles({ accept: ".html" }, ([file]) => file && signedIn.take(file));
      box.append(button("btn btn-ghost btn-sm", m.update_choose_file(), choose));
    }
    box.append(button("btn btn-outline btn-sm", m.update_check(), check), problemLine(detail));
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

export function downloadFolderControl({ folder, knownFolder, setFolder }: NonNullable<UpdateSettings["signedIn"]>): HTMLElement {
  const input = el("input", "input input-sm w-90 max-w-full");
  Object.assign(input, { value: folder, placeholder: knownFolder || "C:\\Users\\me\\Downloads", spellcheck: false, autocomplete: "off" });
  input.setAttribute("aria-label", m.update_folder());
  input.addEventListener("change", () => setFolder(input.value.trim()));
  return input;
}

type SignedIn = NonNullable<UpdateSettings["signedIn"]>;

export function dailyUpdateHint({ helper }: SignedIn): string {
  if (!helper) return m.update_daily_setup();
  if (helper.problem) return m.update_daily_problem({ problem: helper.problem });
  return helper.fetchedAt ? m.update_daily_last({ time: helper.fetchedAt }) : m.update_daily_hint();
}

/** A switch where a link can reach the helper, otherwise the command that does the same. */
export function dailyUpdateControl({ helper, setDaily }: SignedIn): HTMLElement {
  if (!helper?.hasLink) return el("code", "select-all text-sm", helper ? `bun run updates ${helper.isDaily ? "off" : "on"}` : "bun run setup");
  const input = el("input", "toggle toggle-sm");
  Object.assign(input, { type: "checkbox", checked: helper.isDaily });
  input.setAttribute("role", "switch");
  input.setAttribute("aria-label", m.update_daily());
  input.addEventListener("change", () => {
    input.disabled = true;
    void setDaily(input.checked);
  });
  return input;
}
