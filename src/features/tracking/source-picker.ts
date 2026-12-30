// A field to choose what a project tracks: it searches Jira and Confluence
// while somebody types, and also takes a key, a link or a JQL query.

import { type FoundSource, searchSources } from "../../api/atlassian.ts";
import { parseSource, sourceText } from "../../core/flow/tracking.ts";
import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import { createCombobox, optionList } from "../../ui/combobox.ts";
import { el } from "../../ui/dom.ts";
import { type Glyph, glyph } from "../../ui/glyphs.ts";

const TYPING_PAUSE = 220;
const KINDS: Record<FoundSource["kind"] | "typed", Glyph> = { project: "folder", epic: "layers", story: "task", page: "page", typed: "plus" };

type Option = Omit<FoundSource, "kind"> & { kind: keyof typeof KINDS };

let ids = 0;

const BOX =
  "relative flex-[1_1_260px] [&>svg]:absolute [&>svg]:z-1 [&>svg]:top-2.25 [&>svg]:left-2.5 [&>svg]:text-muted [&>svg]:pointer-events-none [&.is-busy]:[&>svg]:animate-[loading-pulse_1s_ease-in-out_infinite] [.connect_&]:flex-none";
const LIST =
  "absolute z-5 top-[calc(100%_+_4px)] right-0 left-0 max-h-75 m-0 p-1 overflow-auto border border-base-300 rounded-lg bg-base-100 shadow-island list-none [&_svg]:flex-none [&_svg]:text-muted [.connect_&]:static [.connect_&]:max-h-60 [.connect_&]:mt-1";
const ROW = "flex items-center gap-2.25 py-1.5 px-2 rounded-lg cursor-pointer aria-selected:bg-primary-soft hover:bg-primary-soft";

/** What was typed when it is a source by itself. */
function typedOption(text: string): Option[] {
  const parsed = parseSource(text);
  if (!parsed) return [];
  const source = sourceText(parsed);
  const detail = { issue: m.track_typed_issue(), project: m.track_typed_project(), page: m.track_typed_page(), jql: "JQL" }[parsed.kind];
  return [{ source, kind: "typed", title: m.track_typed({ source }), detail }];
}

function optionRow({ kind, title, detail }: Option, isTracked: boolean): HTMLElement {
  const words = el("span", "grid flex-1 min-w-0");
  words.append(el("span", "truncate text-base", title), el("small", "truncate text-muted text-sm", detail));
  const row = el("li", ROW);
  row.append(glyph(KINDS[kind]), words);
  if (isTracked) row.append(el("span", "text-muted text-sm", m.track_already()));
  return row;
}

/** `pick` is given the source as a project keeps it. */
export function sourcePicker(pick: (source: string) => Promise<void> | void, tracked: () => readonly string[]): HTMLElement {
  const box = el("div", BOX);
  const field = el("input", "input input-sm w-full pl-8");
  field.placeholder = m.track_find_placeholder();
  const list = optionList(`source-options-${++ids}`, LIST);
  const status = el("p", "empty:hidden mt-1.5 mb-0 mx-0 text-muted text-sm");
  status.setAttribute("role", "status");

  let count = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: AbortController | null = null;

  const stop = (): void => {
    clearTimeout(timer);
    running?.abort();
    running = null;
    box.classList.remove("is-busy");
  };

  const choose = async ({ source }: Option): Promise<void> => {
    stop();
    combobox.close();
    field.value = "";
    status.textContent = "";
    await pick(source);
    field.focus();
  };

  const combobox = createCombobox<Option>({
    field,
    list,
    label: m.track_find(),
    listLabel: m.track_find(),
    row: (option) => optionRow(option, tracked().includes(option.source)),
    choose: (option) => void choose(option),
  });

  const offer = (found: readonly Option[]): void => {
    const typed = typedOption(field.value).filter(({ source }) => !found.some((entry) => entry.source === source));
    count = found.length + typed.length;
    combobox.offer([...found, ...typed]);
  };

  const search = async (): Promise<void> => {
    const query = field.value.trim();
    if (query.length < 2) return;
    const request = new AbortController();
    running = request;
    box.classList.add("is-busy");
    try {
      const found = await searchSources(query, request.signal);
      if (running !== request) return;
      offer(found);
      status.textContent = count === 0 ? m.track_find_none({ query }) : "";
    } catch (cause) {
      if (running === request) status.textContent = errorMessage(cause);
    } finally {
      if (running === request) stop();
    }
  };

  field.addEventListener("input", () => {
    stop();
    status.textContent = "";
    offer([]);
    timer = setTimeout(() => void search(), TYPING_PAUSE);
  });
  field.addEventListener("focus", () => count > 0 && field.value && combobox.open());
  field.addEventListener("blur", combobox.close);
  field.addEventListener("keydown", (event) => {
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && count > 0) {
      event.preventDefault();
      if (!combobox.isOpen()) combobox.open();
      combobox.move(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (combobox.isOpen()) void choose(combobox.marked());
      else if (field.value.trim()) void search();
    } else if (event.key === "Escape" && combobox.isOpen()) {
      event.preventDefault();
      event.stopPropagation();
      combobox.close();
    }
  });

  box.append(glyph("search"), field, list, status);
  return box;
}
