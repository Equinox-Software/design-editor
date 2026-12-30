// The design as a document: every screen with pictures of its states, the
// comments pinned to them, where it leads and what is left to do. Pure data;
// report-tex.ts writes it down.

import type { Comment, DesignDoc, DesignNode } from "../../core/design/model.ts";
import { layerChanges } from "../../core/editing/compare.ts";
import { readFlow } from "../../core/flow/flow.ts";
import { screenMapOf, type ScreenMap } from "../diagrams/screen-map.ts";
import { stepFrame, storySentence } from "../../core/flow/stories.ts";
import { layerPath } from "../../core/flow/agent-tags.ts";
import { computeLayout } from "../../core/geometry/layout.ts";
import { renderMockImage, type MockImage } from "../image/export-image.ts";
import type { TextWidth } from "../../core/design/text-metrics.ts";
import type { Look } from "../../core/components/looks.ts";
import { ownItems } from "../../core/flow/requirements.ts";
import type { TrackedItem } from "../../core/flow/tracking.ts";
import { resolveColor } from "../../core/design/tokens.ts";
import { walkNodes } from "../../core/design/tree.ts";
import { DEFAULT_STATE } from "../../core/flow/screens.ts";

export interface ReportOptions {
  comments: "all" | "open" | "none";
  flow: boolean;
  stories: boolean;
  tasks: boolean;
  tokens: boolean;
  /** Only the screens these layers are on; all of them when left out. */
  frames?: string[];
}

export interface ReportNote {
  /** The number its pin has on the canvas. */
  number: number;
  author: string;
  /** Markdown. */
  text: string;
  isResolved: boolean;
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

/** How a state differs from the first one of its screen. */
export interface StateChanges {
  shown: string[];
  hidden: string[];
  changed: string[];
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
}

export interface ReportContext {
  file?: string | null;
  look?: Look;
  textWidth?: TextWidth;
  /** Titles of the stories and requirements the design refers to. */
  tracked?: TrackedItem[];
}

/** Pins may hang over the edge of the screen they are about. */
const PIN_MARGIN = 24;

/** The screen a comment is about: the one it is on, else the nearest one it hangs over the edge of. */
function frameOfComment(frames: DesignNode[], { x, y }: Comment): DesignNode | null {
  let nearest: DesignNode | null = null;
  let best = PIN_MARGIN;
  for (const frame of frames) {
    const dx = Math.max(frame.x - x, 0, x - (frame.x + frame.w));
    const dy = Math.max(frame.y - y, 0, y - (frame.y + frame.h));
    const distance = Math.hypot(dx, dy);
    if (distance === 0) return frame;
    if (distance <= best) [nearest, best] = [frame, distance];
  }
  return nearest;
}

const MOST_CHANGES = 8;

/** What a reader sees differently in another state: texts by their words, other layers by name. */
function changesBetween(before: DesignNode, after: DesignNode): StateChanges {
  const found: StateChanges = { shown: [], hidden: [], changed: [] };
  const nameOf = (node: DesignNode): string => (node.type === "text" && node.text.trim() ? `“${node.text.trim()}”` : node.name);
  const put = (list: string[], text: string): void => void (!list.includes(text) && list.push(text));
  for (const { kind, before: was, after: is } of layerChanges(before, after)) {
    if (kind === "added") {
      if (is!.visible) put(found.shown, nameOf(is!));
    } else if (kind === "removed") {
      if (was!.visible) put(found.hidden, nameOf(was!));
    } else if (was!.visible !== is!.visible) put(is!.visible ? found.shown : found.hidden, nameOf(is!));
    else if (was!.text !== is!.text) put(found.changed, `${nameOf(was!)} → ${nameOf(is!)}`);
    else if (was!.fill !== is!.fill || was!.textColor !== is!.textColor) put(found.changed, `${nameOf(is!)}: color`);
  }
  for (const list of [found.shown, found.hidden, found.changed])
    if (list.length > MOST_CHANGES) list.splice(MOST_CHANGES, list.length, `and ${list.length - MOST_CHANGES} more`);
  return found;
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

export function buildReport(doc: DesignDoc, options: ReportOptions, context: ReportContext = {}): Report {
  const layout = computeLayout(doc);
  const frames = doc.root.filter((node) => node.type === "frame" && node.visible);
  const wanted = options.frames ? new Set(options.frames) : null;

  const notes = new Map<string | null, Array<ReportNote & { x: number; y: number }>>();
  (doc.comments ?? []).forEach((comment, index) => {
    if (options.comments === "none" || (options.comments === "open" && comment.resolved)) return;
    const frame = frameOfComment(frames, comment);
    const key = frame?.id ?? null;
    notes.set(key, [
      ...(notes.get(key) ?? []),
      { number: index + 1, author: comment.author, text: comment.text, isResolved: comment.resolved, x: comment.x, y: comment.y },
    ]);
  });

  const tracked = new Map([...ownItems(doc), ...(context.tracked ?? [])].map((item) => [item.ref, item]));
  const coverOf = (ref: string): ReportCover => {
    const item = tracked.get(ref);
    return { key: item?.kind === "requirement" ? item.type : ref, title: item?.title ?? "", status: item?.status ?? "", url: item?.url || null };
  };
  const flow = readFlow(doc);
  const byId = new Map(frames.map((frame) => [frame.id, frame]));
  const screens = flow.screens.flatMap((screen): ReportScreen[] => {
    const shown = screen.states.flatMap((state) =>
      state.frameIds.flatMap((id) => (byId.has(id) && (!wanted || wanted.has(id)) ? [{ state, frame: byId.get(id)! }] : [])),
    );
    if (shown.length === 0) return [];
    const shownIds = new Set(shown.map(({ frame }) => frame.id));

    const states = shown.map(({ state, frame }, index): ReportState => {
      const pinned = notes.get(frame.id) ?? [];
      const picture = renderMockImage(doc, [{ frameId: frame.id }], {
        padding: 0,
        background: "none",
        look: context.look,
        textWidth: context.textWidth,
        layout,
        pins: pinned.map(({ number, x, y, isResolved }) => ({ x, y, label: String(number), isMuted: isResolved })),
      });
      return {
        name: state.name,
        frameId: frame.id,
        w: frame.w,
        h: frame.h,
        picture,
        notes: pinned,
        changes: index === 0 ? null : changesBetween(shown[0].frame, frame),
      };
    });

    const seen = new Set<string>();
    const links = screen.outgoing.flatMap((edge): ReportLink[] => {
      if (!screen.states.some((state) => state.name === edge.fromState && state.frameIds.some((id) => shownIds.has(id)))) return [];
      const link = {
        state: edge.fromState,
        layer: edge.path.length > 1 ? edge.nodeName : "On its own",
        when: edge.when ?? "",
        screen: edge.to,
        toState: edge.toState ?? "",
        isStateChange: edge.to === screen.id,
      };
      const key = JSON.stringify(link);
      return seen.has(key) ? [] : (seen.add(key), [link]);
    });

    const tasks: ReportScreen["tasks"] = [];
    if (options.tasks)
      for (const { frame } of shown) walkNodes([frame], (node) => void (node.task && tasks.push({ layer: layerPath(doc, node.id), text: node.task })));

    const refs = new Set<string>();
    for (const { frame } of shown) walkNodes([frame], (node) => node.tracks?.forEach((ref) => refs.add(ref)));
    const covers = [...refs].map(coverOf);

    return [
      {
        name: screen.id,
        isStart: flow.start === screen.id,
        states,
        links,
        stateFlow: options.flow
          ? stateFlow(
              states.map((state) => state.name),
              links,
            )
          : null,
        tasks,
        covers,
      },
    ];
  });

  const shownScreens = new Set(screens.flatMap((screen) => screen.states.map((state) => state.frameId)));
  const stories = (options.stories ? (doc.stories ?? []) : []).map((story): ReportStory => ({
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
  }));

  return {
    title: doc.name || "Design",
    file: context.file ?? null,
    // With only some screens chosen, just the stories that pass one of them.
    stories: wanted ? stories.filter((story) => story.steps.some((step) => step.frameId && shownScreens.has(step.frameId))) : stories,
    screens,
    otherNotes: wanted ? [] : (notes.get(null) ?? []),
    map: options.flow && flow.edges.some((edge) => edge.from !== edge.to) ? screenMapOf(flow, doc) : null,
    isPartial: wanted !== null,
    tokens: options.tokens
      ? Object.keys(doc.tokens)
          .sort()
          .map((name) => ({ name, color: resolveColor(doc, `@${name}`) }))
      : [],
  };
}

const count = (amount: number, word: string): string => `${amount} ${word}${amount === 1 ? "" : "s"}`;

/** One line on what the document holds. */
export function reportSummary(report: Report): string {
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
export function captionOf(screen: ReportScreen, state: ReportState): string {
  return screen.states.length > 1 || state.name !== DEFAULT_STATE ? state.name : "";
}
