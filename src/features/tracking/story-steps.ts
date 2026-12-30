// The way through a story: a card for each screen, with what to do and to expect there.

import { createScreenPicture } from "../../canvas/screen-picture.ts";
import type { DesignDoc, DesignNode, Story, StoryStep } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { readFlow } from "../../core/flow/flow.ts";
import { screenIdOf, screenStateOf } from "../../core/flow/screens.ts";
import { describeWay, findStory, stepAt, stepFrame, stepName } from "../../core/flow/stories.ts";
import { m } from "../../paraglide/messages.js";
import { alertBox, type Toast } from "../../ui/alert.ts";
import { button, el } from "../../ui/dom.ts";
import { type Glyph, glyphButton } from "../../ui/glyphs.ts";

const PICTURE_WIDTH = 132;
const PICTURE_HEIGHT = 200;

const CARD =
  "relative flex flex-[0_0_172px] flex-col gap-1.5 after:content-['→'] after:absolute after:top-30 after:-right-5.5 after:text-muted after:text-lg [&_.alert]:py-1.5 [&_.alert]:px-2 [&_.alert]:gap-1.5 [&_.alert]:text-sm";
const PICTURE =
  "grid h-53 p-1.25 place-items-center border border-base-300 rounded-lg bg-base-200 cursor-pointer overflow-hidden hover:not-[:disabled]:border-line-strong";
const NUMBER = "grid size-5 mr-auto place-items-center rounded-full bg-base-content text-inverse text-xs";

export function changeStory(editor: Editor, { id }: Story, change: (story: Story, doc: DesignDoc) => void): void {
  editor.update((doc) => {
    const target = findStory(doc, id);
    if (target) change(target, doc);
  });
}

/** Sets a text, or takes it away when it is empty. */
export function put<T extends object, K extends keyof T>(target: T, key: K, value: string): void {
  if (value) target[key] = value as T[K];
  else delete target[key];
}

/** A text of a story; it is taken over when somebody leaves the field or presses Enter. */
export function storyField(value: string, label: string, placeholder: string, commit: (value: string) => void, isLong = false): HTMLElement {
  const input: HTMLInputElement | HTMLTextAreaElement = isLong ? el("textarea", "textarea textarea-sm") : el("input", "input input-sm");
  Object.assign(input, { value, placeholder, ...(isLong ? { rows: 2 } : {}) });
  input.setAttribute("aria-label", label);
  input.addEventListener("change", () => commit(input.value.trim()));
  input.addEventListener("keydown", ((event: KeyboardEvent) => {
    if (event.key === "Enter" && !event.shiftKey) input.blur();
  }) as EventListener);
  return input;
}

function screenChoice(doc: DesignDoc, step: StoryStep, choose: (step: StoryStep) => void): HTMLElement {
  const states = readFlow(doc).screens.flatMap(({ id, states }) =>
    states.map(({ name }): StoryStep => (name === "default" ? { screen: id } : { screen: id, state: name })),
  );
  const chosen = states.findIndex((state) => stepName(state) === stepName(step));
  const select = el("select", "select select-sm");
  select.setAttribute("aria-label", m.story_screen());
  select.append(...states.map((state, index) => new Option(stepName(state), String(index), false, index === chosen)));
  if (chosen < 0) select.append(new Option(m.story_screen_missing({ name: stepName(step) }), "", true, true));
  select.addEventListener("change", () => select.value && choose(states[Number(select.value)]));
  return select;
}

function stepPicture(editor: Editor, step: StoryStep, jump: (id: string) => void): HTMLElement {
  const frame = stepFrame(editor.doc, step);
  const picture = button(PICTURE, "", () => frame && jump(frame.id));
  picture.setAttribute("aria-label", m.story_go_to({ name: stepName(step) }));
  picture.disabled = !frame;
  if (!frame) {
    picture.append(el("span", "text-error text-sm", m.story_no_screen()));
    return picture;
  }
  const drawn = createScreenPicture();
  drawn.draw(editor.doc, frame, Math.min(PICTURE_WIDTH / frame.w, PICTURE_HEIGHT / frame.h), editor.look);
  picture.append(drawn.element);
  return picture;
}

/** The number of a step, with buttons to move and remove it. */
function stepHead(index: number, count: number, changeSteps: (change: (steps: StoryStep[]) => void) => void): HTMLElement {
  const step = String(index + 1);
  const move = (by: number): void =>
    changeSteps((steps) => {
      const [taken] = steps.splice(index, 1);
      steps.splice(index + by, 0, taken);
    });
  const action = (name: Glyph, label: string, hint: string, isPossible: boolean, run: () => void): HTMLElement =>
    Object.assign(glyphButton("btn btn-ghost btn-square btn-sm", name, label, hint, run), { disabled: !isPossible });
  const head = el("div", "flex items-center gap-0.5");
  head.append(
    el("b", NUMBER, step),
    action("back", m.story_step_earlier({ step }), m.story_earlier(), index > 0, () => move(-1)),
    action("next", m.story_step_later({ step }), m.story_later(), index < count - 1, () => move(1)),
    action("trash", m.story_step_remove({ step }), m.story_remove_step(), true, () => changeSteps((steps) => void steps.splice(index, 1))),
  );
  return head;
}

export function stepCard(editor: Editor, story: Story, index: number, gap: string | undefined, jump: (id: string) => void): HTMLElement {
  const step = story.steps[index];
  const number = String(index + 1);
  const changeSteps = (change: (steps: StoryStep[]) => void): void => changeStory(editor, story, ({ steps }) => change(steps));
  const chooseScreen = ({ screen, state }: StoryStep): void =>
    changeSteps((steps) => {
      const { state: _, ...rest } = steps[index];
      steps[index] = { ...rest, screen, ...(state ? { state } : {}) };
    });
  const text = (key: "expect" | "action", label: string, placeholder: string): HTMLElement =>
    storyField(step[key] ?? "", label, placeholder, (value) => changeSteps((steps) => put(steps[index], key, value)), true);
  const card = el("li", CARD);
  card.append(
    stepHead(index, story.steps.length, changeSteps),
    stepPicture(editor, step, jump),
    screenChoice(editor.doc, step, chooseScreen),
    text("expect", m.story_expect_at({ step: number }), m.story_expect()),
    text("action", m.story_do_at({ step: number }), m.story_do()),
  );
  if (gap) card.append(alertBox("warning", gap));
  return card;
}

/** The selected screen, else the one the last step leads to, else the one after it. */
function nextScreen({ doc, selection }: Editor, from: DesignNode | null): DesignNode | undefined {
  const frames = doc.root.filter((node) => node.type === "frame");
  const edge = from && readFlow(doc).edges.find((entry) => entry.from === screenIdOf(from) && entry.fromState === screenStateOf(from));
  const linked = edge ? stepFrame(doc, { screen: edge.to, state: edge.toState }) : null;
  return (
    frames.find((frame) => selection.has(frame.id) && frame !== from) ??
    linked ??
    (from ? frames[frames.indexOf(from) + 1] : undefined) ??
    frames.find((frame) => frame.screen?.start) ??
    frames[0]
  );
}

export function addStep(editor: Editor, story: Story, toast: Toast): void {
  const last = story.steps.at(-1);
  const from = last ? stepFrame(editor.doc, last) : null;
  const next = nextScreen(editor, from);
  if (!next) return toast(m.story_draw_first(), "warning");
  changeStory(editor, story, ({ steps }, doc) => {
    const before = steps.at(-1);
    const way = before && from ? describeWay(doc, from, next) : null;
    if (before && way) before.action ??= way;
    steps.push(stepAt(next));
  });
}
