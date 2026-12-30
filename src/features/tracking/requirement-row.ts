// A requirement with the screens that cover it, and what can be done about it.

import { findNode } from "../../core/design/tree.ts";
import type { Editor } from "../../core/editing/state.ts";
import { findRequirement, isOwnRequirement } from "../../core/flow/requirements.ts";
import { addScreen } from "../../core/flow/screens.ts";
import { addReference, type Coverage, type Reference, removeReference, type TrackedItem } from "../../core/flow/tracking.ts";
import { m } from "../../paraglide/messages.js";
import type { Toast } from "../../ui/alert.ts";
import { CHIP, CHIP_NAME, CHIP_REMOVE, SOURCE_LINK } from "../../ui/classes.ts";
import { button, el } from "../../ui/dom.ts";
import { type Glyph, glyphButton } from "../../ui/glyphs.ts";
import { ROW, ROW_TITLE } from "./looks.ts";
import type { RequirementEditor } from "./requirement-editor.ts";

const STATUS = "py-px px-1.75 rounded-lg bg-base-200 text-muted text-xs whitespace-nowrap [&.doing]:bg-primary-soft [&.doing]:text-primary";
const LONGEST_NAME = 48;

export interface RowHooks {
  toast: Toast;
  jump(id: string): void;
  /** Lets the user click the layers that cover a requirement. */
  linkOnCanvas(ref: Reference): void;
  /** Starts a story for a requirement. */
  writeSteps(item: TrackedItem): void;
}

/** Screens keep short names; the whole title stays in Jira. */
const screenName = (title: string): string => (title.length > LONGEST_NAME ? `${title.slice(0, LONGEST_NAME - 1).trimEnd()}…` : title);

function linkSelection(editor: Editor, ref: Reference, toast: Toast): void {
  const ids = editor.selectedIds();
  editor.update((doc) => {
    const layers = ids.flatMap((id) => findNode(doc.root, id) ?? []);
    addReference(layers, ref);
  });
  toast(ids.length === 1 ? m.req_covered_one({ ref }) : m.req_covered_many({ ref, count: String(ids.length) }), "success");
}

function designScreen(editor: Editor, { title, ref }: TrackedItem, { jump, toast }: RowHooks): void {
  let created: string | null = null;
  editor.update((doc) => {
    const frame = addScreen(doc, screenName(title));
    if (!frame) return;
    addReference([frame], ref);
    created = frame.id;
  });
  if (created) jump(created);
  else toast(m.req_screen_exists({ name: screenName(title) }), "warning");
}

/** The screens and layers that cover a requirement. */
function places(editor: Editor, ref: Reference, covered: Coverage[], jump: (id: string) => void): HTMLElement {
  const list = el("span", "track-places flex flex-[1_0_100%] flex-wrap gap-1 pl-19.5 max-[601px]:pl-0");
  for (const { id, name, story } of covered) {
    const chip = el("span", CHIP);
    chip.append(button(CHIP_NAME, name, () => jump(id), story ? m.req_story_step({ name }) : name));
    if (!story) {
      const remove = button(CHIP_REMOVE, "×", () =>
        editor.update((doc) => {
          const node = findNode(doc.root, id);
          if (node) removeReference(node, ref);
        }),
      );
      remove.setAttribute("aria-label", m.req_unlink({ name, ref }));
      chip.append(remove);
    }
    list.append(chip);
  }
  return list;
}

function keyOf({ kind, type, ref, url }: TrackedItem): HTMLElement {
  const key = el(url ? "a" : "span", SOURCE_LINK, kind === "requirement" ? type : ref);
  if (!url) return key;
  const title = m.req_open_in({ type, place: ref.startsWith("page:") ? "Confluence" : "Jira" });
  return Object.assign(key, { href: url, target: "_blank", rel: "noreferrer", title });
}

function rowActions(editor: Editor, item: TrackedItem, isCovered: boolean, hooks: RowHooks): HTMLElement {
  const action = (name: Glyph, label: string, hint: string, run: () => void): HTMLElement => glyphButton("btn btn-link btn-xs", name, label, hint, run);
  const hasStory = editor.doc.stories?.some((story) => story.tracks?.includes(item.ref));
  const actions = el("span", "flex gap-2");
  actions.append(action("pointer", m.req_link_canvas(), m.req_link_canvas_hint(), () => hooks.linkOnCanvas(item.ref)));
  if (editor.selection.size > 0)
    actions.append(action("link", m.req_link_selection(), m.req_link_selection_hint(), () => linkSelection(editor, item.ref, hooks.toast)));
  if (item.kind === "story" && !hasStory) actions.append(action("task", m.req_write_steps(), m.req_write_steps_hint(), () => hooks.writeSteps(item)));
  if (!isCovered) actions.append(action("screen", m.req_new_screen(), m.req_new_screen_hint(), () => designScreen(editor, item, hooks)));
  return actions;
}

export function requirementRow(editor: Editor, item: TrackedItem, covered: Coverage[], own: RequirementEditor, hooks: RowHooks): HTMLElement {
  const isCovered = covered.length > 0;
  const mine = isOwnRequirement(item.ref) ? findRequirement(editor.doc, item.ref) : undefined;
  const title = mine ? own.title(mine) : el("span", ROW_TITLE, item.title);
  title.title = item.title;
  const actions = rowActions(editor, item, isCovered, hooks);
  if (mine) actions.append(...own.actions(mine));

  const row = el("li", isCovered ? `${ROW} covered` : ROW);
  row.append(keyOf(item), title);
  if (item.status) row.append(el("span", `${STATUS} ${item.progress ?? ""}`, item.status));
  row.append(actions);
  const details = mine && own.details(mine);
  if (details) row.append(details);
  if (isCovered) row.append(places(editor, item.ref, covered, hooks.jump));
  return row;
}

/** A key that layers name, but that nothing is known about. */
export function unknownRow(editor: Editor, ref: Reference, covered: Coverage[], isConnected: boolean, jump: (id: string) => void): HTMLElement {
  const reason = isConnected ? m.req_not_found() : m.req_connect_for_title();
  const row = el("li", `${ROW} covered`);
  row.append(el("span", SOURCE_LINK, ref), el("span", ROW_TITLE, isOwnRequirement(ref) ? m.req_gone() : reason), places(editor, ref, covered, jump));
  return row;
}
