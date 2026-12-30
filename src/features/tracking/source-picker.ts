// A field to choose what a project tracks: it searches Jira and Confluence
// while somebody types, and also takes a key, a link or a JQL query.

import { type FoundSource, searchSources } from "../../api/atlassian.ts";
import { parseSource, sourceText } from "../../core/flow/tracking.ts";
import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import { el } from "../../ui/dom.ts";
import { type Glyph, glyph } from "../../ui/glyphs.ts";

const TYPING_PAUSE = 220;
const KINDS: Record<FoundSource["kind"] | "typed", Glyph> = { project: "folder", epic: "layers", story: "task", page: "page", typed: "plus" };

type Option = Omit<FoundSource, "kind"> & { kind: keyof typeof KINDS };

let ids = 0;

/** `pick` is given the source as a project keeps it. */
export function sourcePicker(pick: (source: string) => Promise<void> | void, tracked: () => readonly string[]): HTMLElement {
  const box = el("div", "source-picker");
  const field = el("input", "input input-sm");
  const list = el("ul", "source-options hidden");
  const status = el("p", "source-status");
  list.id = `source-options-${++ids}`;
  Object.assign(field, { type: "text", placeholder: m.track_find_placeholder(), spellcheck: false, autocomplete: "off" });
  for (const [name, value] of Object.entries({
    role: "combobox",
    "aria-label": m.track_find(),
    "aria-expanded": "false",
    "aria-controls": list.id,
    "aria-autocomplete": "list",
  }))
    field.setAttribute(name, value);
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", m.track_find());
  status.setAttribute("role", "status");

  let options: Option[] = [];
  let active = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: AbortController | null = null;

  const show = (isOpen: boolean): void => {
    list.classList.toggle("hidden", !isOpen);
    field.setAttribute("aria-expanded", String(isOpen));
    if (!isOpen) field.removeAttribute("aria-activedescendant");
  };
  const mark = (index: number): void => {
    active = index;
    [...list.children].forEach((option, at) => option.setAttribute("aria-selected", String(at === index)));
    const option = list.children[index];
    if (!option) return;
    field.setAttribute("aria-activedescendant", option.id);
    option.scrollIntoView?.({ block: "nearest" });
  };
  const stop = (): void => {
    clearTimeout(timer);
    running?.abort();
    running = null;
    box.classList.remove("is-busy");
  };
  const choose = async (option: Option): Promise<void> => {
    stop();
    show(false);
    field.value = "";
    status.textContent = "";
    await pick(option.source);
    field.focus();
  };

  /** What was typed when it is a source by itself. */
  const typedOption = (): Option[] => {
    const source = parseSource(field.value);
    if (!source) return [];
    const text = sourceText(source);
    const detail = { issue: m.track_typed_issue(), project: m.track_typed_project(), page: m.track_typed_page(), jql: "JQL" }[source.kind];
    return [{ source: text, kind: "typed", title: m.track_typed({ source: text }), detail }];
  };

  const draw = (found: readonly Option[]): void => {
    const typed = typedOption().filter(({ source }) => !found.some((entry) => entry.source === source));
    options = [...found, ...typed];
    const known = new Set(tracked());
    list.replaceChildren(
      ...options.map((option, index) => {
        const row = el("li");
        row.id = `${list.id}-${index}`;
        row.setAttribute("role", "option");
        const words = el("span", "source-words");
        words.append(el("span", "source-title", option.title), el("small", "", option.detail));
        row.append(glyph(KINDS[option.kind]), words);
        if (known.has(option.source)) row.append(el("span", "source-known", m.track_already()));
        // The press must not take the focus out of the field, which would close the list first.
        row.addEventListener("mousedown", (event) => event.preventDefault());
        row.addEventListener("click", () => void choose(option));
        return row;
      }),
    );
    show(options.length > 0);
    if (options.length > 0) mark(0);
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
      draw(found);
      status.textContent = options.length === 0 ? m.track_find_none({ query }) : "";
    } catch (cause) {
      if (running === request) status.textContent = errorMessage(cause);
    } finally {
      if (running === request) stop();
    }
  };

  field.addEventListener("input", () => {
    stop();
    status.textContent = "";
    draw([]);
    timer = setTimeout(() => void search(), TYPING_PAUSE);
  });
  field.addEventListener("focus", () => options.length > 0 && field.value && show(true));
  field.addEventListener("blur", () => show(false));
  field.addEventListener("keydown", (event) => {
    const isOpen = !list.classList.contains("hidden");
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && options.length > 0) {
      event.preventDefault();
      if (!isOpen) show(true);
      mark((active + (event.key === "ArrowDown" ? 1 : options.length - 1)) % options.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (isOpen) void choose(options[active]);
      else if (field.value.trim()) void search();
    } else if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      event.stopPropagation();
      show(false);
    }
  });

  box.append(glyph("search"), field, list, status);
  return box;
}
