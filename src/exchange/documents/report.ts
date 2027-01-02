// The design as a document: every screen with pictures of its states, the
// comments pinned to them, where it leads and what is left to do. Pure data;
// report-tex.ts writes it down.

import type { DesignDoc, DesignNode, Story } from "../../core/design/model.ts";
import type { FlowScreen } from "../../core/flow/flow-report.ts";
import { readFlow } from "../../core/flow/flow.ts";
import { screenMapOf, type ScreenMap } from "../diagrams/screen-map.ts";
import { stepFrame, storySentence } from "../../core/flow/stories.ts";
import { layerPath } from "../../core/flow/agent-tags.ts";
import { computeLayout } from "../../core/geometry/layout.ts";
import { renderMockImage, type MockImage } from "../image/export-image.ts";
import type { TextWidth } from "../../core/design/text-metrics.ts";
import type { Look } from "../../core/components/looks.ts";
import { type CoverageReport, reportCoverage } from "../../core/flow/coverage-report.ts";
import { ownItems } from "../../core/flow/requirements.ts";
import type { TrackedItem } from "../../core/flow/tracking.ts";
import { resolveColor } from "../../core/design/tokens.ts";
import { walkNodes } from "../../core/design/tree.ts";
import { DEFAULT_STATE } from "../../core/flow/screens.ts";
import { notesByFrame, type ReportNote } from "./report-notes.ts";
import { type StateChanges, changesBetween } from "./state-changes.ts";

export interface ReportOptions {
  comments: "all" | "open" | "none";
  flow: boolean;
  stories: boolean;
  tasks: boolean;
  tokens: boolean;
  /** Which requirements are designed; told unless this is false. */
  coverage?: boolean;
  /** Only the screens these layers are on; all of them when left out. */
  frames?: string[];
}

/** What happens when somebody uses a layer. */
export interface ReportLink {
  /** State of the screen the layer is in. */
  state: string;
  layer: string;
  /** Condition it happens under; empty when it always does. */
  when: string;
  screen: string;
  /** State it leads to, when the design names one. */
  toState: string;
  /** Stays on the screen and only changes its state. */
  isStateChange: boolean;
}

export interface ReportStep {
  screen: string;
  state: string;
  frameId: string | null;
  action: string;
  expect: string;
}

export interface ReportStory {
  name: string;
  sentence: string;
  covers: ReportCover[];
  steps: ReportStep[];
}

export interface ReportCover {
  key: string;
  title: string;
  status: string;
  url: string | null;
}

export interface ReportState {
  name: string;
  frameId: string;
  w: number;
  h: number;
  picture: MockImage;
  notes: ReportNote[];
  /** Null for the first state, which the others are compared with. */
  changes: StateChanges | null;
}

export interface ReportScreen {
  name: string;
  isStart: boolean;
  states: ReportState[];
  links: ReportLink[];
  /** Mermaid source of the ways between its states; null when there are none. */
  stateFlow: string | null;
  tasks: Array<{ layer: string; text: string }>;
  /** Stories and requirements it covers. */
  covers: ReportCover[];
}

export interface Report {
  title: string;
  /** The file the design is kept in. */
  file: string | null;
  stories: ReportStory[];
  screens: ReportScreen[];
  /** Comments beside the screens. */
  otherNotes: ReportNote[];
  /** The ways between all screens of the design. */
  map: ScreenMap | null;
  /** Only some of the screens are in it. */
  isPartial: boolean;
  tokens: Array<{ name: string; color: string }>;
  /** Null without requirements, and for a part of the design. */
  coverage?: CoverageReport | null;
}

export interface ReportContext {
  file?: string | null;
  look?: Look;
  textWidth?: TextWidth;
  /** Titles of the stories and requirements the design refers to. */
  tracked?: TrackedItem[];
}

/** The states of one screen and what leads from one to another. */
function stateFlow(states: string[], links: ReportLink[]): string | null {
  const names = [...new Set(states)];
  const ways = links.filter((link) => link.isStateChange);
  if (names.length < 2 || ways.length === 0) return null;
  const clean = (text: string): string => text.replace(/["|]/g, "'");
  const idOf = (name: string): string => `s${names.indexOf(name)}`;
  return [
    "flowchart LR",
    ...names.map((name) => `  ${idOf(name)}(["${clean(name)}"])`),
    ...ways.flatMap(({ state, layer, when, toState }) =>
      names.includes(toState || names[0])
        ? [`  ${idOf(state)} -->|"${clean(layer)}${when ? `<br/>when ${clean(when)}` : ""}"| ${idOf(toState || names[0])}`]
        : [],
    ),
  ].join("\n");
}

/** Tells what a story or a requirement is about by the reference to it. */
function coverReader(doc: DesignDoc, tracked: TrackedItem[] = []): (ref: string) => ReportCover {
  const items = new Map([...ownItems(doc), ...tracked].map((item) => [item.ref, item]));
  return (ref) => {
    const item = items.get(ref);
    return { key: item?.kind === "requirement" ? item.type : ref, title: item?.title ?? "", status: item?.status ?? "", url: item?.url || null };
  };
}

/** What happens on a screen in the states that are shown, each once. */
function linksOf(screen: FlowScreen, shownIds: ReadonlySet<string>): ReportLink[] {
  const shownStates = new Set(screen.states.filter((state) => state.frameIds.some((id) => shownIds.has(id))).map((state) => state.name));
  const links = new Map<string, ReportLink>();
  for (const edge of screen.outgoing) {
    if (!shownStates.has(edge.fromState)) continue;
    const link = {
      state: edge.fromState,
      layer: edge.path.length > 1 ? edge.nodeName : "On its own",
      when: edge.when ?? "",
      screen: edge.to,
      toState: edge.toState ?? "",
      isStateChange: edge.to === screen.id,
    };
    const key = JSON.stringify(link);
    if (!links.has(key)) links.set(key, link);
  }
  return [...links.values()];
}

function tasksIn(doc: DesignDoc, frames: DesignNode[]): ReportScreen["tasks"] {
  const tasks: ReportScreen["tasks"] = [];
  walkNodes(frames, (node) => {
    if (node.task) tasks.push({ layer: layerPath(doc, node.id), text: node.task });
  });
  return tasks;
}

function refsIn(frames: DesignNode[]): string[] {
  const refs = new Set<string>();
  walkNodes(frames, (node) => node.tracks?.forEach((ref) => refs.add(ref)));
  return [...refs];
}

const reportStory = (doc: DesignDoc, story: Story, coverOf: (ref: string) => ReportCover): ReportStory => ({
  name: story.name,
  sentence: storySentence(story),
  covers: (story.tracks ?? []).map(coverOf),
  steps: story.steps.map((step) => ({
    screen: step.screen,
    state: step.state ?? "",
    frameId: stepFrame(doc, step)?.id ?? null,
    action: step.action ?? "",
    expect: step.expect ?? "",
  })),
});

export function buildReport(doc: DesignDoc, options: ReportOptions, context: ReportContext = {}): Report {
  const layout = computeLayout(doc);
  const frames = doc.root.filter((node) => node.type === "frame" && node.visible);
  const wanted = options.frames ? new Set(options.frames) : null;
  const shownFrames = new Map(frames.filter(({ id }) => !wanted || wanted.has(id)).map((frame) => [frame.id, frame]));
  const notes = notesByFrame(doc, frames, options.comments);
  const coverOf = coverReader(doc, context.tracked);
  const flow = readFlow(doc);

  const pictureOf = (frame: DesignNode): MockImage =>
    renderMockImage(doc, [{ frameId: frame.id }], {
      padding: 0,
      background: "none",
      look: context.look,
      textWidth: context.textWidth,
      layout,
      pins: notes.get(frame.id)?.map(({ number, x, y, isResolved }) => ({ x, y, label: String(number), isMuted: isResolved })) ?? [],
    });

  const screens = flow.screens.flatMap((screen): ReportScreen[] => {
    const shown = screen.states.flatMap(({ name, frameIds }) =>
      frameIds.flatMap((id) => {
        const frame = shownFrames.get(id);
        return frame ? [{ name, frame }] : [];
      }),
    );
    if (shown.length === 0) return [];
    const ownFrames = shown.map(({ frame }) => frame);
    const links = linksOf(screen, new Set(ownFrames.map(({ id }) => id)));
    const states = shown.map(({ name, frame }, index): ReportState => ({
      name,
      frameId: frame.id,
      w: frame.w,
      h: frame.h,
      picture: pictureOf(frame),
      notes: notes.get(frame.id) ?? [],
      changes: index === 0 ? null : changesBetween(ownFrames[0], frame),
    }));
    const names = states.map((state) => state.name);
    return [
      {
        name: screen.id,
        isStart: flow.start === screen.id,
        states,
        links,
        stateFlow: options.flow ? stateFlow(names, links) : null,
        tasks: options.tasks ? tasksIn(doc, ownFrames) : [],
        covers: refsIn(ownFrames).map(coverOf),
      },
    ];
  });

  const shownIds = new Set(screens.flatMap((screen) => screen.states.map((state) => state.frameId)));
  const stories = (options.stories ? (doc.stories ?? []) : []).map((story) => reportStory(doc, story, coverOf));
  const tokens = options.tokens ? Object.keys(doc.tokens).sort() : [];
  const coverage = reportCoverage(doc, { items: context.tracked ?? [], notes: [] });
  return {
    title: doc.name || "Design",
    file: context.file ?? null,
    // With only some screens chosen, just the stories that pass one of them.
    stories: wanted ? stories.filter((story) => story.steps.some((step) => step.frameId && shownIds.has(step.frameId))) : stories,
    screens,
    otherNotes: wanted ? [] : (notes.get(null) ?? []),
    map: options.flow && flow.edges.some((edge) => edge.from !== edge.to) ? screenMapOf(flow, doc) : null,
    isPartial: wanted !== null,
    coverage: options.coverage !== false && !wanted && coverage.groups.length > 0 ? coverage : null,
    tokens: tokens.map((name) => ({ name, color: resolveColor(doc, `@${name}`) })),
  };
}

const count = (amount: number, word: string): string => `${amount} ${word}${amount === 1 ? "" : "s"}`;

/** What the summary counts; the pictures of the states do not matter for it. */
type Counted = Pick<Report, "stories" | "otherNotes"> & {
  screens: Array<Pick<ReportScreen, "tasks"> & { states: Array<Pick<ReportState, "notes">> }>;
};

/** One line on what the document holds. */
export function reportSummary(report: Counted): string {
  const states = report.screens.reduce((sum, screen) => sum + screen.states.length, 0);
  const notes = [...report.screens.flatMap((screen) => screen.states.flatMap((state) => state.notes)), ...report.otherNotes];
  const open = notes.filter((note) => !note.isResolved).length;
  const tasks = report.screens.reduce((sum, screen) => sum + screen.tasks.length, 0);
  return [
    ...(report.stories.length > 0 ? [report.stories.length === 1 ? "1 user story" : `${report.stories.length} user stories`] : []),
    count(report.screens.length, "screen"),
    ...(states > report.screens.length ? [count(states, "state")] : []),
    ...(notes.length > 0 ? [`${count(notes.length, "comment")}${open === notes.length ? "" : `, ${open} open`}`] : []),
    ...(tasks > 0 ? [count(tasks, "task")] : []),
  ].join(" · ");
}

/** Whether the state of a screen is worth a caption. */
export function captionOf(screen: { states: unknown[] }, state: Pick<ReportState, "name">): string {
  return screen.states.length > 1 || state.name !== DEFAULT_STATE ? state.name : "";
}
