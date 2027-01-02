// A screen with its states, and the ways that lead out of it and in.

import type { Editor } from "../../core/editing/state.ts";
import type { FlowReport } from "../../core/flow/flow-report.ts";
import { addScreenState } from "../../core/flow/screens.ts";
import { m } from "../../paraglide/messages.js";
import { button, el } from "../../ui/dom.ts";
import { glyphButton } from "../../ui/glyphs.ts";
import { addForm } from "./add-form.ts";

type Screen = FlowReport["screens"][number];
type State = Screen["states"][number];

export interface ExportedFrame {
  frameId: string;
  title?: string;
}

export interface CardHooks {
  /** Shows a layer on the canvas. */
  jump(id: string): void;
  exportImages(frames: ExportedFrame[], name: string): void;
}

const TITLE = "screen-title min-h-6 bg-transparent p-0 font-semibold text-base text-left truncate hover:text-primary";
const STATE = "min-h-6 border border-base-300 bg-base-100 rounded-xl py-px px-2 text-xs font-mono hover:border-primary hover:text-primary";
const EXPORT_STATE =
  "inline-grid flex-none place-items-center [&_.glyph]:size-3.5 min-h-6 min-w-6.5 border border-base-300 bg-transparent text-muted rounded-xl py-px px-1.5 text-xs font-mono hover:border-primary hover:text-primary";
const ADD_STATE = "add-state [&_input]:w-21 [&_input]:py-px [&_input]:px-2 [&_input]:rounded-xl [&_input]:text-xs [&_input]:min-h-6";
const WAY =
  "screen-link min-h-6 flex items-center gap-1.5 bg-transparent py-0.5 px-1 -ml-1 rounded-sm text-sm text-left min-w-0 hover:bg-base-100 hover:text-primary";

const isDefault = ({ name }: State): boolean => name === "default";
const ownTitle = ({ name, frameIds }: State, index: number): string => (frameIds.length > 1 ? `${name} ${index + 1}` : name);

/** The frames of a state. They have titles when the screen has more than one picture. */
const framesOf = ({ states }: Screen, state: State): ExportedFrame[] =>
  state.frameIds.map((frameId, index) => ({ frameId, title: states.length > 1 || state.frameIds.length > 1 ? ownTitle(state, index) : undefined }));

function cardHead(screen: Screen, { jump, exportImages }: CardHooks): HTMLElement {
  const head = el("div", "flex items-center gap-2");
  head.append(
    button(TITLE, `${screen.start ? "▶ " : ""}${screen.id}`, () => jump(screen.frames[0])),
    glyphButton("btn btn-outline btn-sm ml-auto", "image", m.screens_export_image(), m.screens_export_image_title(), () =>
      exportImages(
        screen.states.flatMap((state) => framesOf(screen, state)),
        screen.id,
      ),
    ),
  );
  return head;
}

function stateChip(screen: Screen, state: State, { jump, exportImages }: CardHooks): HTMLElement {
  const count = state.frameIds.length;
  const names = { screen: screen.id, state: state.name };
  const exportLabel = m.screens_state_export(names);
  const row = el("span", "state-row inline-flex items-center gap-0.75");
  row.append(
    button(
      `${STATE}${isDefault(state) ? " text-muted" : ""}`,
      `${state.name}${count > 1 ? ` ×${count}` : ""}`,
      () => jump(state.frameIds[0]),
      m.screens_state_show(names),
    ),
    glyphButton(EXPORT_STATE, "image", exportLabel, exportLabel, () => exportImages(framesOf(screen, state), `${screen.id} ${state.name}`)),
  );
  return row;
}

function addStateForm(editor: Editor, screen: Screen): HTMLElement {
  return addForm(ADD_STATE, m.screens_add_state_name(), m.screens_add_state(), (state) => {
    if (!state) return m.screens_state_missing();
    if (screen.states.some((entry) => entry.name === state)) return m.screens_state_exists({ screen: screen.id, state });
    let created = "";
    editor.update((doc) => {
      created = addScreenState(doc, screen.frames[0], state)?.id ?? "";
    });
    editor.select([created]);
    return null;
  });
}

interface Way {
  target: string;
  detail: string;
  nodeId: string;
}

/** One row for all layers that lead the same way; it goes to the first of them. */
function wayRows(arrow: string, ways: Way[], jump: (id: string) => void): HTMLElement[] {
  const alike = Map.groupBy(ways, ({ target, detail }) => JSON.stringify([target, detail]));
  return [...alike.values()].map(([way, ...others]) => {
    const row = button(WAY, "", () => jump(way.nodeId));
    row.append(
      el("span", "text-muted flex-none", arrow),
      el("span", "font-medium flex-none", way.target),
      el("span", "text-muted truncate", others.length > 0 ? `${way.detail} ×${others.length + 1}` : way.detail),
    );
    return row;
  });
}

function waysOf({ outgoing, incoming }: Screen, jump: (id: string) => void): HTMLElement[] {
  const out = outgoing.map(({ to, toState, nodeName, nodeId }) => ({ target: `${to}${toState ? ` · ${toState}` : ""}`, detail: nodeName, nodeId }));
  const back = incoming.map(({ from, nodeName, nodeId }) => ({ target: from, detail: nodeName, nodeId }));
  return [...wayRows("→", out, jump), ...wayRows("←", back, jump)];
}

export function screenCard(editor: Editor, screen: Screen, hooks: CardHooks): HTMLElement {
  const states = el("div", "flex flex-wrap gap-1.25 pt-1.75 pb-1 px-0");
  states.append(...screen.states.map((state) => stateChip(screen, state, hooks)), addStateForm(editor, screen));
  const card = el("div", "screen-card border border-base-300 rounded-xl bg-base-200 py-2.5 px-3 min-w-0");
  card.dataset.frame = screen.frames[0];
  card.append(cardHead(screen, hooks), states);
  const ways = waysOf(screen, hooks.jump);
  if (ways.length > 0) {
    const links = el("div", "flex flex-col gap-0.5 pt-1");
    links.append(...ways);
    card.append(links);
  }
  return card;
}
