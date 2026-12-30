// User stories: who wants what, and the way through the screens that gives it
// to them. A story can stand for one in Jira, or only live in the design.
// Pure data, no DOM.

import type { DesignDoc, DesignNode, Story, StoryStep } from "../design/model.ts";
import { nextId } from "../design/model.ts";
import { readFlow } from "./flow.ts";
import { DEFAULT_STATE, findScreenFrame, screenIdOf, screenStateOf } from "./screens.ts";
import { linksOf } from "./links.ts";

export function createStory(name: string, partial: Partial<Story> = {}): Story {
  return { id: nextId(), name, steps: [], ...partial };
}

export const findStory = (doc: DesignDoc, id: string): Story | undefined => doc.stories?.find((story) => story.id === id);

/** "As a customer, I want to pay by card, so that it is quick." */
export function storySentence({ as, want, so }: Story): string {
  const parts = [
    as && `As ${/^(?:an?|the)\s/i.test(as) ? "" : /^[aeiou]/i.test(as) ? "an " : "a "}${as}`,
    want && `I want ${want}`,
    so && `so that ${so}`,
  ].filter(Boolean);
  const sentence = parts.join(", ");
  return sentence && `${sentence[0].toUpperCase()}${sentence.slice(1)}${/[.!?]$/.test(sentence) ? "" : "."}`;
}

export const stepFrame = (doc: DesignDoc, step: StoryStep): DesignNode | null => {
  const frame = findScreenFrame(doc, step.screen, step.state);
  return frame && (step.state === undefined || screenStateOf(frame) === step.state) ? frame : null;
};

export const stepName = ({ screen, state }: StoryStep): string => `${screen}${state && state !== DEFAULT_STATE ? ` · ${state}` : ""}`;

export function stepAt(frame: DesignNode): StoryStep {
  const state = screenStateOf(frame);
  return { screen: screenIdOf(frame), ...(state === DEFAULT_STATE ? {} : { state }) };
}

export interface StoryGap {
  /** Index of the step the way ends at. */
  step: number;
  kind: "missing" | "unlinked";
  message: string;
}

/** Where a story cannot be walked: screens that are not there, or that nothing leads to. */
export function storyGaps(doc: DesignDoc, story: Story): StoryGap[] {
  const gaps: StoryGap[] = [];
  const frames = story.steps.map((step) => stepFrame(doc, step));
  const { edges } = readFlow(doc);
  frames.forEach((frame, step) => {
    if (!frame) return void gaps.push({ step, kind: "missing", message: `There is no screen "${stepName(story.steps[step])}"` });
    const next = frames[step + 1];
    if (!next || next === frame) return;
    const from = stepAt(frame);
    const isLinked = edges.some(
      (edge) => edge.from === from.screen && edge.fromState === (from.state ?? DEFAULT_STATE) && findScreenFrame(doc, edge.to, edge.toState) === next,
    );
    if (!isLinked)
      gaps.push({
        step,
        kind: "unlinked",
        message: `No layer of "${stepName(from)}" leads to "${stepName(story.steps[step + 1])}". Link the screen itself if it goes on alone`,
      });
  });
  return gaps;
}

/** What a person does to get from one step to the next, as the links between them tell it. */
export function describeWay(doc: DesignDoc, from: DesignNode, to: DesignNode): string {
  const way = (nodes: DesignNode[]): string => {
    for (const node of nodes) {
      const link = linksOf(node).find((outcome) => findScreenFrame(doc, outcome.screen, outcome.state) === to);
      if (link) return wayThrough(node === from ? null : node, link.when);
      const below = way(node.children);
      if (below) return below;
    }
    return "";
  };
  return way([from]);
}

/** Null stands for a screen that goes on by itself, such as one that only shows that something loads. */
export const wayThrough = (node: DesignNode | null, when?: string): string =>
  node ? `Press ${node.name}${when ? `, when ${when}` : ""}` : `Wait${when ? ` until ${when}` : ""}`;
