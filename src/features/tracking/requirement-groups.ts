// The requirements by epic and page, with a filter, a search and how many of them are designed.

import type { Editor } from "../../core/editing/state.ts";
import { isUngrouped } from "../../core/flow/requirements.ts";
import { type Coverage, coverageOf, groupItems, type Reference, type TrackedGroup, type TrackedItem } from "../../core/flow/tracking.ts";
import { m } from "../../paraglide/messages.js";
import { SEGMENTS } from "../../ui/classes.ts";
import { button, el } from "../../ui/dom.ts";
import { emptyState } from "../../ui/empty.ts";
import { skeleton } from "../../ui/skeleton.ts";
import { COUNT, FOLD, FOLD_NAME, FOLD_ROWS, FOLD_TITLE, REMARK } from "./looks.ts";
import type { RequirementEditor } from "./requirement-editor.ts";
import { requirementRow, type RowHooks, unknownRow } from "./requirement-row.ts";
import type { TrackedSources } from "./tracked-sources.ts";

/** With more items than this, groups start closed. */
const MANY = 150;
/** Groups and rows drawn at once; more of them are found with the search. */
const MOST_GROUPS = 200;
const MOST_ROWS = 300;

type Filter = "all" | "open" | "designed";
type Covered = Map<Reference, Coverage[]>;

const FILTERS: ReadonlyArray<[Filter, () => string]> = [
  ["all", m.req_all],
  ["open", m.req_open],
  ["designed", m.req_designed],
];

export interface RequirementGroups {
  element: HTMLElement;
  /** The filter and the search. */
  tools(): HTMLElement;
  render(): void;
}

function groupName(head: TrackedItem | null): string {
  if (!head) return m.req_no_epic();
  return isUngrouped(head) ? m.req_own() : head.title;
}

function groupTitle({ head, items, designed }: TrackedGroup): HTMLElement {
  const title = el("summary", FOLD_TITLE);
  title.append(el("span", "flex-none text-muted text-sm font-normal", head?.type ?? ""), el("span", FOLD_NAME, groupName(head)));
  if (items.length === 0) return title;
  const bar = el("progress", "flex-none w-18 h-1.25 ml-auto max-[601px]:hidden");
  Object.assign(bar, { max: items.length, value: designed });
  bar.setAttribute("aria-label", m.req_designed());
  title.append(bar, el("span", COUNT, `${designed} / ${items.length}`));
  return title;
}

export function createRequirementGroups(
  editor: Editor,
  tracked: TrackedSources,
  own: RequirementEditor,
  hooks: RowHooks,
  redraw: () => void,
): RequirementGroups {
  const element = el("div", "flex flex-col gap-2.5");
  let filter: Filter = "all";
  let search = "";
  /** Groups somebody opened or closed. */
  const opened = new Map<Reference | null, boolean>();

  const isWanted = ({ ref, title, status }: TrackedItem, coverage: Covered): boolean => {
    const wanted = search.trim().toLowerCase();
    const isInFilter = filter === "all" || coverage.has(ref) === (filter === "designed");
    return isInFilter && (!wanted || `${ref} ${title} ${status ?? ""}`.toLowerCase().includes(wanted));
  };

  /** A group draws its rows when it is opened; null when none of them is wanted. */
  const groupBox = (group: TrackedGroup, coverage: Covered, isLong: boolean): HTMLElement | null => {
    const { head, items } = group;
    const rows = (items.length > 0 || !head ? items : [head]).filter((item) => isWanted(item, coverage));
    if (rows.length === 0) return null;
    const key = head?.ref ?? null;
    const box = el("details", FOLD);
    box.open = opened.get(key) ?? (search.trim() !== "" || !isLong);
    const list = el("ul", FOLD_ROWS);
    const fill = (): void => {
      if (!box.open || list.childElementCount > 0) return;
      list.append(...rows.slice(0, MOST_ROWS).map((item) => requirementRow(editor, item, coverage.get(item.ref) ?? [], own, hooks)));
      if (rows.length > MOST_ROWS) list.append(el("li", REMARK, m.track_more({ count: String(rows.length - MOST_ROWS) })));
    };
    fill();
    const title = groupTitle(group);
    title.addEventListener("click", () => opened.set(key, !box.open));
    box.addEventListener("toggle", fill);
    box.append(title, list);
    return box;
  };

  const groupBoxes = (all: TrackedItem[], coverage: Covered): HTMLElement[] => {
    const boxes: HTMLElement[] = [];
    let left = 0;
    for (const group of groupItems(all, coverage)) {
      if (boxes.length >= MOST_GROUPS) left += 1;
      else boxes.push(...[groupBox(group, coverage, all.length > MANY) ?? []].flat());
    }
    if (left > 0) boxes.push(el("p", REMARK, m.track_more_groups({ count: String(left) })));
    return boxes;
  };

  /** References of layers that belong to no known requirement. */
  const unknownBox = (all: TrackedItem[], coverage: Covered): HTMLElement[] => {
    const known = new Set(all.map((item) => item.ref));
    const unknown = [...coverage].filter(([ref]) => !known.has(ref));
    if (unknown.length === 0 || filter === "open" || search) return [];
    const isConnected = tracked.state.connection?.connected === true;
    const box = el("details", FOLD);
    box.open = true;
    const title = el("summary", FOLD_TITLE);
    title.append(el("span", FOLD_NAME, m.req_only_here()));
    const list = el("ul", FOLD_ROWS);
    list.append(...unknown.map(([ref, covered]) => unknownRow(editor, ref, covered, isConnected, hooks.jump)));
    box.append(title, list);
    return [box];
  };

  const placeholder = (hasItems: boolean): HTMLElement => {
    if (tracked.state.isLoading) return skeleton("requirements");
    if (hasItems) return emptyState("search", m.req_none_fit());
    return tracked.state.sources.length > 0 ? emptyState("task", m.req_none_found()) : emptyState("task", m.req_none(), m.req_none_hint());
  };

  const render = (): void => {
    const coverage = coverageOf(editor.doc);
    const all = editor.requirements();
    const boxes = [...groupBoxes(all, coverage), ...unknownBox(all, coverage)];
    element.replaceChildren(...(boxes.length > 0 ? boxes : [placeholder(all.length > 0)]));
  };

  const filterButtons = (): HTMLElement => {
    const buttons = el("div", SEGMENTS);
    buttons.setAttribute("role", "group");
    buttons.setAttribute("aria-label", m.req_show());
    for (const [id, label] of FILTERS) {
      const choice = button(filter === id ? "active" : "", label(), () => {
        filter = id;
        redraw();
      });
      choice.setAttribute("aria-pressed", String(filter === id));
      buttons.append(choice);
    }
    return buttons;
  };

  const searchField = (): HTMLElement => {
    const field = el("input", "input input-sm flex-[0_1_220px]");
    Object.assign(field, { type: "search", placeholder: m.req_search(), value: search });
    field.setAttribute("aria-label", m.req_search_label());
    field.addEventListener("input", () => {
      search = field.value;
      render();
    });
    return field;
  };

  return {
    element,
    tools() {
      const bar = el("div", "flex flex-wrap items-center gap-1.5 justify-between [&_.seg_button]:py-0.75 [&_.seg_button]:px-2.5");
      bar.append(filterButtons(), searchField());
      return bar;
    },
    render,
  };
}
