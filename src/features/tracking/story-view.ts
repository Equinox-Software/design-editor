// The user stories of a design, on top of the Requirements tab: who wants what,
// and the screens on the way as pictures, with what to do and to expect on each.

import type { Story } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { createStory, storyGaps } from "../../core/flow/stories.ts";
import { m } from "../../paraglide/messages.js";
import type { Toast } from "../../ui/alert.ts";
import { SOURCE_LINK } from "../../ui/classes.ts";
import { ask } from "../../ui/dialog.ts";
import { button, el } from "../../ui/dom.ts";
import { type Glyph, glyph, glyphButton, showGlyph } from "../../ui/glyphs.ts";
import { COUNT, FOLD, FOLD_NAME, FOLD_TITLE, REMARK } from "./looks.ts";
import { addStep, changeStory, put, stepCard, storyField } from "./story-steps.ts";

export interface StoryHooks {
  toast: Toast;
  jump(id: string): void;
  play(id: string): void;
  record(id: string): void;
  /** Opens a story or page elsewhere, when its address is known. */
  address(ref: string): string | null;
}

export interface StoryView {
  element: HTMLElement;
  render(): void;
  /** Adds a story, opened for writing. */
  add(name: string, partial?: Partial<Story>): void;
}

const TEXTS = [
  ["name", m.story_name, m.story_name_hint],
  ["as", m.story_as, m.story_as_hint],
  ["want", m.story_want, m.story_want_hint],
  ["so", m.story_so, m.story_so_hint],
] as const;
type TextKey = (typeof TEXTS)[number][0];

type Gaps = ReturnType<typeof storyGaps>;

const counted = (count: number, one: () => string, many: (values: { count: string }) => string): string =>
  count === 1 ? one() : many({ count: String(count) });

async function deleteStory(editor: Editor, { id, name }: Story): Promise<void> {
  const answer = await ask(m.story_delete_ask(), m.story_delete_text({ name }), [{ id: "delete", label: m.story_delete_confirm(), kind: "danger" }]);
  if (answer === "delete") editor.update((doc) => void (doc.stories = doc.stories?.filter((story) => story.id !== id)));
}

function sourceLink(ref: string, url: string | null): HTMLElement {
  const key = el(url ? "a" : "span", SOURCE_LINK, ref);
  return url ? Object.assign(key, { href: url, target: "_blank", rel: "noreferrer" }) : key;
}

function storyActions(editor: Editor, story: Story, hooks: StoryHooks): HTMLElement {
  const action = (name: Glyph, label: string, hint: string, run: () => void): HTMLButtonElement => {
    const node = glyphButton("btn btn-link btn-xs", name, label, hint, run);
    // Inside of a summary, a click would open or close the box too.
    node.addEventListener("click", (event) => event.preventDefault());
    return node;
  };
  const play = action("play", m.story_play(), m.story_play_hint(), () => hooks.play(story.id));
  play.disabled = story.steps.length === 0;
  const actions = el("span", "flex gap-2");
  actions.append(
    play,
    action("record", m.story_record(), m.story_record_hint(), () => hooks.record(story.id)),
    action("trash", m.story_delete(), m.story_delete_hint(), () => void deleteStory(editor, story)),
  );
  return actions;
}

function storyTitle(editor: Editor, story: Story, gaps: Gaps, hooks: StoryHooks): HTMLElement {
  const count = gaps.length > 0 ? counted(gaps.length, m.story_gap, m.story_gaps) : counted(story.steps.length, m.story_step, m.story_steps);
  const title = el("summary", FOLD_TITLE);
  title.append(
    el("span", FOLD_NAME, story.name),
    ...(story.tracks ?? []).map((ref) => sourceLink(ref, hooks.address(ref))),
    el("span", gaps.length > 0 ? `${COUNT} warning` : COUNT, count),
    storyActions(editor, story, hooks),
  );
  return title;
}

function storyBody(editor: Editor, story: Story, gaps: Gaps, hooks: StoryHooks, commit: (key: TextKey, value: string) => void): HTMLElement {
  const who = el("div", "grid grid-cols-[repeat(auto-fit,minmax(210px,1fr))] gap-y-2 gap-x-3 mb-3.5");
  for (const [key, label, placeholder] of TEXTS) {
    const row = el("label", "flex flex-col gap-0.75 text-muted text-xs");
    row.append(
      el("span", "", label()),
      storyField(story[key] ?? "", label(), placeholder(), (value) => commit(key, value)),
    );
    who.append(row);
  }
  const add = button("btn btn-outline btn-sm", "", () => addStep(editor, story, hooks.toast));
  showGlyph(add, "plus", m.story_add_step(), m.story_add_step_hint());
  const more = el("li", "flex flex-none items-center");
  more.append(add);
  const strip = el("ol", "story-strip flex gap-7.5 my-0 -mx-3.5 pt-1 pb-2.5 px-3.5 overflow-x-auto list-none");
  strip.append(...story.steps.map((_, index) => stepCard(editor, story, index, gaps.find((gap) => gap.step === index)?.message, hooks.jump)), more);
  const body = el("div", "story-body pt-1 pb-3.5 px-3.5 [&_input]:w-full [&_select]:w-full [&_textarea]:w-full");
  body.append(who, strip);
  return body;
}

export function createStoryView(editor: Editor, hooks: StoryHooks): StoryView {
  const element = el("section", "stories flex flex-col gap-2 mb-5.5");
  /** Kept by name, as ids change whenever the design is read again. */
  const open = new Set<string>();
  let shown = -1;

  const rename = (story: Story, name: string): void => {
    if (!name) return render(true);
    if (open.delete(story.name)) open.add(name);
    changeStory(editor, story, (target) => void (target.name = name));
  };

  const storyBox = (story: Story): HTMLElement => {
    const gaps = storyGaps(editor.doc, story);
    const commit = (key: TextKey, value: string): void =>
      key === "name" ? rename(story, value) : changeStory(editor, story, (target) => put(target, key, value));
    const box = el("details", `story ${FOLD}`);
    box.open = open.has(story.name);
    box.append(storyTitle(editor, story, gaps, hooks));
    const fill = (): void => {
      if (box.open && !box.querySelector(".story-body")) box.append(storyBody(editor, story, gaps, hooks, commit));
    };
    fill();
    box.addEventListener("toggle", () => {
      if (box.open) open.add(story.name);
      else open.delete(story.name);
      fill();
    });
    return box;
  };

  const add = (name: string, partial: Partial<Story> = {}): void => {
    const names = new Set(editor.doc.stories?.map((story) => story.name));
    let free = name;
    for (let count = 2; names.has(free); count += 1) free = `${name} ${count}`;
    open.add(free);
    editor.update((doc) => void (doc.stories = [...(doc.stories ?? []), createStory(free, partial)]));
  };

  const head = (): HTMLElement => {
    const create = button("btn btn-outline btn-sm", "", () => add(m.story_new()));
    create.append(glyph("plus"), m.story_new());
    const row = el("div", "flex items-center justify-between gap-3 mb-2");
    row.append(el("h3", "m-0 text-base", m.story_title()), create);
    return row;
  };

  const render = (isForced = false): void => {
    if (!isForced && shown === editor.docRevision) return;
    shown = editor.docRevision;
    const stories = editor.doc.stories ?? [];
    const scrolled = [...element.querySelectorAll(".story-strip")].map((strip) => strip.scrollLeft);
    element.replaceChildren(head(), ...(stories.length > 0 ? stories.map(storyBox) : [el("p", REMARK, m.story_none())]));
    element.querySelectorAll(".story-strip").forEach((strip, index) => (strip.scrollLeft = scrolled[index] ?? 0));
  };

  return { element, render: () => render(), add };
}
