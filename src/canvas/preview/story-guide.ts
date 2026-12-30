// Walks through a user story in the preview, or records one from what is clicked.

import type { DesignDoc, DesignNode, Story } from "../../core/design/model.ts";
import { screenIdOf, screenStateOf } from "../../core/flow/screens.ts";
import { findStory, stepAt, stepFrame, stepName, type StoryGap, storyGaps, wayThrough } from "../../core/flow/stories.ts";
import { m } from "../../paraglide/messages.js";
import { button, el } from "../../ui/dom.ts";
import { glyphButton } from "../../ui/glyphs.ts";
import type { PreviewSession } from "./session.ts";

export interface StoryHost {
  session: PreviewSession;
  /** The design in the language that is shown. */
  design(): DesignDoc;
  update(change: (doc: DesignDoc) => void): void;
  /** Shows the preview, opening it if needed. */
  open(): void;
  render(): void;
}

export interface StoryGuide {
  /** Walks through a story from its first step. */
  play(id: string): void;
  /** Adds every screen that is visited from now on to a story. */
  record(id: string): void;
  /** Keeps up with a link that was followed: the story goes on, or gets another step. */
  advance(from: DesignNode | null, by: DesignNode, when: string | undefined): void;
  leave(): void;
  render(): void;
}

function gapText({ steps }: Story, { kind, step }: StoryGap): string {
  const name = stepName(steps[step]);
  return kind === "missing" ? m.preview_story_no_screen({ name }) : m.preview_story_no_way({ from: name, to: stepName(steps[step + 1]) });
}

export function createStoryGuide(box: HTMLElement, { session, design, update, open, render }: StoryHost): StoryGuide {
  let current: { id: string; step: number; mode: "play" | "record" } | null = null;

  const shownFrame = (): DesignNode | null => session.frame(design());

  const toStep = (step: number): void => {
    const story = current && findStory(design(), current.id);
    if (!current || !story) return;
    current.step = Math.min(Math.max(0, step), story.steps.length - 1);
    const frame = story.steps.length > 0 ? stepFrame(design(), story.steps[current.step]) : null;
    if (frame) session.go(design(), screenIdOf(frame), screenStateOf(frame));
    open();
  };

  const leaveButton = (label: string): HTMLButtonElement =>
    button("btn btn-outline btn-xs", label, () => {
      current = null;
      render();
    });

  const show = (text: HTMLElement[], actions: HTMLElement[]): void => {
    const told = el("div", "flex flex-wrap items-baseline gap-y-1 gap-x-3 min-w-0");
    told.append(...text);
    const controls = el("div", "flex flex-none gap-1.5");
    controls.append(...actions);
    box.replaceChildren(told, controls);
  };

  const showRecording = ({ name, steps }: Story): void =>
    show(
      [
        el("strong", "text-error", m.preview_recording()),
        el("span", "", `${name} · ${steps.length === 1 ? m.story_step() : m.story_steps({ count: steps.length })}`),
        el("span", "text-muted", m.preview_record_hint()),
      ],
      [leaveButton(m.ui_done())],
    );

  /** What to do and to expect at a step, and what is missing to get further. */
  const stepText = (story: Story, at: number): HTMLElement[] => {
    const step = story.steps[at];
    const text: HTMLElement[] = [];
    if (stepFrame(design(), step) !== shownFrame()) text.push(el("span", "text-muted", m.preview_story_elsewhere({ name: stepName(step) })));
    else {
      if (step.expect) text.push(el("span", "story-expect before:content-['✓_'] before:text-primary", step.expect));
      if (step.action) text.push(el("span", "story-action before:content-['→_'] before:text-primary", step.action));
    }
    const gap = storyGaps(design(), story).find((entry) => entry.step === at);
    if (gap) text.push(el("span", "", gapText(story, gap)));
    return text;
  };

  const showStep = (story: Story, at: number): void => {
    const count = story.steps.length;
    const name = el("strong", "", story.name);
    if (count === 0) {
      show([name, el("span", "text-muted", m.preview_story_empty())], [leaveButton(m.close())]);
      return;
    }
    const previous = glyphButton("btn btn-outline btn-sm", "back", m.preview_step_before(), m.preview_step_before(), () => toStep(at - 1));
    previous.disabled = at === 0;
    const next = glyphButton("btn btn-outline btn-sm", "next", m.preview_step_next(), m.preview_step_next(), () => toStep(at + 1));
    next.disabled = at === count - 1;
    const place = el("span", "text-muted", m.preview_story_place({ step: at + 1, count }));
    show([name, place, ...stepText(story, at)], [previous, next, leaveButton(m.preview_story_end())]);
  };

  /** Adds the shown screen as a step, and to the step before it how it was left. */
  const recordStep = (id: string, frame: DesignNode, from: DesignNode | null, by: DesignNode, when: string | undefined): void =>
    update((doc) => {
      const steps = findStory(doc, id)?.steps;
      if (!steps) return;
      const last = steps.at(-1);
      if (last && from && stepFrame(doc, last)?.id === from.id) last.action ??= wayThrough(by.id === from.id ? null : by, when);
      steps.push(stepAt(frame));
    });

  return {
    play(id) {
      const story = findStory(design(), id);
      if (!story) return;
      current = { id, step: 0, mode: "play" };
      session.restart();
      if (story.steps.length > 0) toStep(0);
      else open();
    },
    record(id) {
      const story = findStory(design(), id);
      if (!story) return;
      current = { id, step: 0, mode: "record" };
      session.restart();
      const last = story.steps.at(-1);
      const frame = last ? stepFrame(design(), last) : shownFrame();
      if (frame) session.enter(frame.id);
      if (!last && frame) update((doc) => void findStory(doc, id)?.steps.push(stepAt(frame)));
      open();
    },
    advance(from, by, when) {
      const story = current && findStory(design(), current.id);
      const frame = shownFrame();
      if (!current || !story || !frame) return;
      if (current.mode === "record") {
        recordStep(current.id, frame, from, by, when);
        return;
      }
      const next = story.steps[current.step + 1];
      if (next && stepFrame(design(), next) === frame) current.step += 1;
    },
    leave() {
      current = null;
    },
    render() {
      const story = current && findStory(design(), current.id);
      box.classList.toggle("hidden", !story);
      if (!current || !story) current = null;
      else if (current.mode === "record") showRecording(story);
      else showStep(story, Math.min(current.step, story.steps.length - 1));
    },
  };
}
