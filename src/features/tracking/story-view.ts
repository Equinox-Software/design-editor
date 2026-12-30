// The user stories of a design, on top of the Requirements tab: who wants what,
// and the screens on the way as pictures, with what to do and to expect on each.

import { m } from "../../paraglide/messages.js";
import { SOURCE_LINK } from "../../ui/classes.ts";
import { el } from "../../ui/dom.ts";
import { alertBox, type Toast } from "../../ui/alert.ts";
import type { DesignDoc, DesignNode, Story, StoryStep } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { readFlow } from "../../core/flow/flow.ts";
import { glyph, glyphButton, showGlyph } from "../../ui/glyphs.ts";
import { createScreenPicture } from "../../canvas/screen-picture.ts";
import { createStory, describeWay, findStory, stepAt, stepFrame, stepName, storyGaps } from "../../core/flow/stories.ts";
import { ask } from "../../ui/dialog.ts";
import { screenIdOf, screenStateOf } from "../../core/flow/screens.ts";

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

const counted = (count: number, one: () => string, many: (values: { count: string }) => string): string =>
  count === 1 ? one() : many({ count: String(count) });

const PICTURE_WIDTH = 132;
const PICTURE_HEIGHT = 200;

export function createStoryView(editor: Editor, hooks: StoryHooks): StoryView {
  const element = el("section", "stories flex flex-col gap-2 mb-5.5");
  /** Kept by name, as ids change whenever the design is read again. */
  const open = new Set<string>();

  const change = (story: Story, run: (story: Story, doc: DesignDoc) => void): void =>
    editor.update((doc) => {
      const target = findStory(doc, story.id);
      if (target) run(target, doc);
    });

  const field = (value: string, label: string, placeholder: string, run: (value: string) => void, isLong = false): HTMLElement => {
    const input = el(isLong ? "textarea" : "input", isLong ? "textarea textarea-sm" : "input input-sm");
    Object.assign(input, { value, placeholder });
    if (input instanceof HTMLTextAreaElement) input.rows = 2;
    input.setAttribute("aria-label", label);
    input.addEventListener("change", () => run(input.value.trim()));
    input.addEventListener("keydown", ((event: KeyboardEvent) => {
      if (event.key === "Enter" && !event.shiftKey) input.blur();
    }) as EventListener);
    return input;
  };

  const put = <T extends object, K extends keyof T>(target: T, key: K, value: string): void => {
    if (value) target[key] = value as T[K];
    else delete target[key];
  };

  const screenChoice = (step: StoryStep, run: (step: StoryStep) => void): HTMLElement => {
    const select = el("select", "select select-sm");
    select.setAttribute("aria-label", m.story_screen());
    const states = readFlow(editor.doc).screens.flatMap((screen) =>
      screen.states.map((state): StoryStep => ({ screen: screen.id, ...(state.name === "default" ? {} : { state: state.name }) })),
    );
    const chosen = states.findIndex((state) => stepName(state) === stepName(step));
    select.append(...states.map((state, index) => new Option(stepName(state), String(index), false, index === chosen)));
    if (chosen < 0) select.append(new Option(m.story_screen_missing({ name: stepName(step) }), "", true, true));
    select.addEventListener("change", () => select.value && run(states[Number(select.value)]));
    return select;
  };

  const stepCard = (story: Story, step: StoryStep, index: number, gap: string | undefined): HTMLElement => {
    const card = el(
      "li",
      "relative flex flex-[0_0_172px] flex-col gap-1.5 after:content-['→'] after:absolute after:top-30 after:-right-5.5 after:text-muted after:text-lg [&_.alert]:py-1.5 [&_.alert]:px-2 [&_.alert]:gap-1.5 [&_.alert]:text-sm",
    );
    const frame = stepFrame(editor.doc, step);
    const picture = el(
      "button",
      "grid h-53 p-1.25 place-items-center border border-base-300 rounded-lg bg-base-200 cursor-pointer overflow-hidden hover:not-[:disabled]:border-line-strong",
    );
    picture.type = "button";
    picture.setAttribute("aria-label", m.story_go_to({ name: stepName(step) }));
    if (frame) {
      const drawn = createScreenPicture();
      drawn.draw(editor.doc, frame, Math.min(PICTURE_WIDTH / frame.w, PICTURE_HEIGHT / frame.h), editor.look);
      picture.append(drawn.element);
      picture.addEventListener("click", () => hooks.jump(frame.id));
    } else {
      picture.append(el("span", "text-error text-sm", m.story_no_screen()));
      picture.disabled = true;
    }
    const head = el("div", "flex items-center gap-0.5");
    const move = (by: number): void =>
      change(story, ({ steps }) => {
        const [taken] = steps.splice(index, 1);
        steps.splice(index + by, 0, taken);
      });
    const left = glyphButton("btn btn-ghost btn-square btn-sm", "back", m.story_step_earlier({ step: String(index + 1) }), m.story_earlier(), () => move(-1));
    left.disabled = index === 0;
    const right = glyphButton("btn btn-ghost btn-square btn-sm", "next", m.story_step_later({ step: String(index + 1) }), m.story_later(), () => move(1));
    right.disabled = index === story.steps.length - 1;
    head.append(
      el("b", "grid size-5 mr-auto place-items-center rounded-full bg-base-content text-inverse text-xs", String(index + 1)),
      left,
      right,
      glyphButton("btn btn-ghost btn-square btn-sm", "trash", m.story_step_remove({ step: String(index + 1) }), m.story_remove_step(), () =>
        change(story, ({ steps }) => void steps.splice(index, 1)),
      ),
    );
    card.append(
      head,
      picture,
      screenChoice(step, ({ screen, state }) =>
        change(story, ({ steps }) => {
          const { state: _, ...rest } = steps[index];
          steps[index] = { ...rest, screen, ...(state ? { state } : {}) };
        }),
      ),
      field(
        step.expect ?? "",
        m.story_expect_at({ step: String(index + 1) }),
        m.story_expect(),
        (value) => change(story, ({ steps }) => put(steps[index], "expect", value)),
        true,
      ),
      field(
        step.action ?? "",
        m.story_do_at({ step: String(index + 1) }),
        m.story_do(),
        (value) => change(story, ({ steps }) => put(steps[index], "action", value)),
        true,
      ),
    );
    if (gap) card.append(alertBox("warning", gap));
    return card;
  };

  /** Adds the selected screen, else the one the last step leads to. */
  const addStep = (story: Story): void => {
    const { doc } = editor;
    const frames = doc.root.filter((node) => node.type === "frame");
    const last = story.steps.at(-1);
    const from = last ? stepFrame(doc, last) : null;
    const edge = from && readFlow(doc).edges.find((entry) => entry.from === screenIdOf(from) && entry.fromState === screenStateOf(from));
    const linked = edge ? stepFrame(doc, { screen: edge.to, state: edge.toState }) : null;
    const next: DesignNode | undefined =
      frames.find((frame) => editor.selection.has(frame.id) && frame !== from) ??
      linked ??
      (from ? frames[frames.indexOf(from) + 1] : undefined) ??
      frames.find((frame) => frame.screen?.start) ??
      frames[0];
    if (!next) return hooks.toast(m.story_draw_first(), "warning");
    change(story, ({ steps }) => {
      const before = steps.at(-1);
      if (before && from) {
        const way = describeWay(doc, from, next);
        if (way) before.action ??= way;
      }
      steps.push(stepAt(next));
    });
  };

  const storyBox = (story: Story): HTMLElement => {
    const box = el(
      "details",
      "story border border-base-300 rounded-lg [&_summary]:flex [&_summary]:items-center [&_summary]:gap-2 [&_summary]:py-2 [&_summary]:px-3 [&_summary]:cursor-pointer [&_summary]:text-base [&_summary]:font-semibold [&_summary]:before:flex-none [&_summary]:before:size-1.25 [&_summary]:before:my-0 [&_summary]:before:mr-0.75 [&_summary]:before:ml-px [&_summary]:before:border-r-[1.5px] [&_summary]:before:border-r-muted [&_summary]:before:border-b-[1.5px] [&_summary]:before:border-b-muted [&_summary]:before:-rotate-45 open:[&_summary]:before:rotate-45 [&_progress]:flex-none [&_progress]:w-18 [&_progress]:h-1.25 [&_progress]:ml-auto [&_ul]:m-0 [&_ul]:p-0 [&_ul]:list-none [&_summary_.track-title]:flex-initial max-[601px]:[&_progress]:hidden",
    );
    box.open = open.has(story.name);
    const gaps = storyGaps(editor.doc, story);
    const title = el("summary");
    title.append(el("span", "track-title flex-[1_1_200px] min-w-0", story.name));
    for (const ref of story.tracks ?? []) {
      const url = hooks.address(ref);
      const key = el(url ? "a" : "span", SOURCE_LINK, ref);
      if (url) Object.assign(key, { href: url, target: "_blank", rel: "noreferrer" });
      title.append(key);
    }
    title.append(
      el(
        "span",
        `flex-none text-muted text-sm font-normal [&.warning]:text-warning track-count${gaps.length > 0 ? " warning" : ""}`,
        gaps.length > 0 ? counted(gaps.length, m.story_gap, m.story_gaps) : counted(story.steps.length, m.story_step, m.story_steps),
      ),
    );
    const actions = el("span", "flex gap-2");
    const act = (button: HTMLButtonElement): HTMLButtonElement => {
      // Inside of a summary, a click would open or close the box too.
      button.addEventListener("click", (event) => event.preventDefault());
      return button;
    };
    const play = act(glyphButton("btn btn-link btn-xs", "play", m.story_play(), m.story_play_hint(), () => hooks.play(story.id)));
    play.disabled = story.steps.length === 0;
    actions.append(
      play,
      act(glyphButton("btn btn-link btn-xs", "record", m.story_record(), m.story_record_hint(), () => hooks.record(story.id))),
      act(
        glyphButton("btn btn-link btn-xs", "trash", m.story_delete(), m.story_delete_hint(), () => {
          void ask(m.story_delete_ask(), m.story_delete_text({ name: story.name }), [{ id: "delete", label: m.story_delete_confirm(), kind: "danger" }]).then(
            (answer) => {
              if (answer === "delete") editor.update((doc) => void (doc.stories = doc.stories?.filter(({ id }) => id !== story.id)));
            },
          );
        }),
      ),
    );
    title.append(actions);
    box.append(title);
    const fill = (): void => {
      const body = el("div", "story-body pt-1 pb-3.5 px-3.5 [&_input]:w-full [&_select]:w-full [&_textarea]:w-full");
      const who = el("div", "grid grid-cols-[repeat(auto-fit,minmax(210px,1fr))] gap-y-2 gap-x-3 mb-3.5");
      for (const [key, label, placeholder] of [
        ["name", m.story_name(), m.story_name_hint()],
        ["as", m.story_as(), m.story_as_hint()],
        ["want", m.story_want(), m.story_want_hint()],
        ["so", m.story_so(), m.story_so_hint()],
      ] as const) {
        const row = el("label", "flex flex-col gap-0.75 text-muted text-xs");
        row.append(
          el("span", "", label),
          field(story[key] ?? "", label, placeholder, (value) => {
            if (key === "name") {
              if (!value) return render(true);
              if (open.delete(story.name)) open.add(value);
              change(story, (target) => void (target.name = value));
            } else change(story, (target) => put(target, key, value));
          }),
        );
        who.append(row);
      }
      const strip = el("ol", "story-strip flex gap-7.5 my-0 -mx-3.5 pt-1 pb-2.5 px-3.5 overflow-x-auto list-none");
      strip.append(...story.steps.map((step, index) => stepCard(story, step, index, gaps.find((gap) => gap.step === index)?.message)));
      const more = el("li", "flex flex-none items-center");
      const add = el("button", "btn btn-outline btn-sm");
      add.type = "button";
      showGlyph(add, "plus", m.story_add_step(), m.story_add_step_hint());
      add.addEventListener("click", () => addStep(story));
      more.append(add);
      strip.append(more);
      body.append(who, strip);
      box.append(body);
    };
    if (box.open) fill();
    box.addEventListener("toggle", () => {
      if (box.open) open.add(story.name);
      else open.delete(story.name);
      if (box.open && !box.querySelector(".story-body")) fill();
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

  let shown = -1;
  const render = (isForced = false): void => {
    if (!isForced && shown === editor.docRevision) return;
    shown = editor.docRevision;
    const stories = editor.doc.stories ?? [];
    const head = el("div", "flex items-center justify-between gap-3 mb-2 [&_h3]:m-0 [&_h3]:text-base");
    const create = el("button", "btn btn-outline btn-sm");
    create.type = "button";
    create.append(glyph("plus"), m.story_new());
    create.addEventListener("click", () => add(m.story_new()));
    head.append(el("h3", "", m.story_title()), create);
    const parts: HTMLElement[] = [head, ...stories.map(storyBox)];
    if (stories.length === 0) parts.push(el("p", "track-note m-0 text-muted text-sm leading-[1.5] [&_a]:text-primary", m.story_none()));
    const strips = [...element.querySelectorAll(".story-strip")].map((strip) => strip.scrollLeft);
    element.replaceChildren(...parts);
    element.querySelectorAll(".story-strip").forEach((strip, index) => (strip.scrollLeft = strips[index] ?? 0));
  };

  return { element, render: () => render(), add };
}
