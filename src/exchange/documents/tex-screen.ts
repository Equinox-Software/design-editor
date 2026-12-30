// The part of a printed report on one screen.

import { captionOf } from "./report.ts";
import { tex, mm, texLines } from "./tex-text.ts";
import { type PrintPicture, type PrintScreen, type PrintPictures, type PrintState, placePicture, stateFlowPicture, type PrintReport } from "./print-report.ts";
import { TEXT_WIDTH, drawnSize, image, mapImage } from "./tex-pictures.ts";
import { pill, type Places, placeOf, table, coverTable, noteList } from "./tex-parts.ts";
import type { StateChanges } from "./state-changes.ts";

const COLUMN_GAP = 6;

/** Phones share a row, tablets go in pairs, wider screens take all of it. */
const perRow = (w: number): number => (w <= 480 ? 3 : w <= 820 ? 2 : 1);

function changeLines(changes: StateChanges | null, base: string): string {
  if (!changes) return "";
  const lines = [
    ...changes.shown.map((text) => `\\shown{${tex(text)}}`),
    ...changes.hidden.map((text) => `\\hidden{${tex(text)}}`),
    ...changes.changed.map((text) => `\\changed{${tex(text)}}`),
  ];
  return lines.length > 0
    ? `\\\\[1.5mm]\\begin{minipage}{\\linewidth}\\raggedright\\footnotesize\\soft{Compared with ${tex(base)}:}\\par
${lines.join("\n")}\\end{minipage}`
    : "";
}

function stateRows(screen: PrintScreen, pictures: PrintPictures): { body: string; firstHeight: number } {
  const rows: PrintState[][] = [];
  for (const state of screen.states) {
    const last = rows.at(-1);
    if (last && last.length < perRow(state.w) && perRow(last[0].w) === perRow(state.w)) last.push(state);
    else rows.push([state]);
  }
  let firstHeight = 0;
  const body = rows.map((states, index) => {
    const columns = perRow(states[0].w);
    const width = (TEXT_WIDTH - COLUMN_GAP * (columns - 1)) / columns;
    const cells = states.map((state) => {
      const caption = captionOf(screen, state);
      const picture = pictures.get(state.frameId);
      const size = picture && drawnSize(picture, width - 0.4);
      if (index === 0) firstHeight = Math.max(firstHeight, size?.h ?? 0);
      return `\\begin{minipage}[t]{${mm(width)}}\\raggedright ${caption ? `${pill(caption, "state")}\\enspace ` : ""}{\\footnotesize\\color{soft}${Math.round(state.w)} × ${Math.round(state.h)}}\\\\[2mm]${picture && size ? `\\framed{${image(picture, size)}}` : "\\emph{The picture could not be drawn}"}${changeLines(state.changes, screen.states[0].name)}\\end{minipage}`;
    });
    return `\\noindent ${cells.join(`\\hspace{${mm(COLUMN_GAP)}}%\n`)}\\par\\vspace{5mm}`;
  });
  return { body: body.join("\n"), firstHeight };
}

/** What each layer does: the state only where it changes, state changes apart from ways to other screens. */
function behavior(screen: PrintScreen, places: Places): string {
  const hasStates = screen.states.length > 1;
  const hasConditions = screen.links.some((link) => link.when);
  const order = screen.states.map((state) => state.name);
  const links = [...screen.links].sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state));
  let state = "";
  let layer = "";
  const rows = links.map((link) => {
    const isSameState = link.state === state;
    const isSameLayer = isSameState && link.layer === layer;
    ({ state, layer } = link);
    const target = link.isStateChange
      ? `\\stays\\enspace ${pill(link.toState || order[0], "change")}`
      : `\\leads\\enspace ${placeOf(link.screen, places)}${link.toState ? `\\enspace ${pill(link.toState, "state")}` : ""}`;
    return [
      ...(hasStates ? [isSameState ? "" : pill(link.state, "state")] : []),
      isSameLayer ? "" : tex(link.layer),
      ...(hasConditions ? [link.when ? tex(link.when) : "{\\color{soft}always}"] : []),
      target,
    ];
  });
  const head = [...(hasStates ? ["In state"] : []), "Using", ...(hasConditions ? ["When"] : []), "Leads to"];
  const shares = hasStates ? (hasConditions ? [0.16, 0.24, 0.3, 0.3] : [0.2, 0.4, 0.4]) : hasConditions ? [0.3, 0.35, 0.35] : [0.5, 0.5];
  return table(head, rows, shares);
}

const PAGE_HEIGHT = 235;
const ROW = 8;
const HEADING = 18;
const PLACE_HEIGHT = 48;
const FLOW_HEIGHT = 90;

/** A picture with the size it gets on the page. */
interface Sized {
  picture: PrintPicture;
  size: { w: number; h: number };
}

function sized(picture: PrintPicture | undefined, maxHeight: number): Sized | null {
  return picture ? { picture, size: drawnSize(picture, TEXT_WIDTH, maxHeight) } : null;
}

/** Rough height of a screen's part, to keep it on one page when one is enough. */
function roomFor(screen: PrintScreen, firstHeight: number, place: Sized | null, flow: Sized | null): number {
  const least = firstHeight + 34 + (place ? place.size.h + 5 : 0);
  const notes = screen.states.flatMap((state) => state.notes);
  const changes = Math.max(0, ...screen.states.map(({ changes: all }) => (all ? all.shown.length + all.hidden.length + all.changed.length : 0)));
  const wanted =
    least +
    changes * 5 +
    (flow ? HEADING + flow.size.h : 0) +
    [screen.links, screen.covers, screen.tasks].reduce((sum, rows) => sum + (rows.length > 0 ? HEADING + (rows.length + 1) * ROW : 0), 0) +
    notes.reduce((sum, note) => sum + 12 + note.text.split("\n").length * 5, notes.length > 0 ? HEADING : 0);
  return wanted <= PAGE_HEIGHT ? wanted : least;
}

const storiesWith = (screen: PrintScreen, { stories }: PrintReport): string[] =>
  stories.flatMap((story) => {
    const steps = story.steps.flatMap((step, at) => (step.screen === screen.name ? [at + 1] : []));
    return steps.length > 0 ? [`\\emph{${tex(story.name)}}, ${steps.length === 1 ? "step" : "steps"} ${steps.join(", ")}`] : [];
  });

function reachedFrom(screen: PrintScreen, { screens }: PrintReport, places: Places): string[] {
  const before = screens.filter((other) => other !== screen && other.links.some((link) => link.screen === screen.name));
  return [...new Set(before.map(({ name }) => name))].map((name) => `\\hyperref[screen:${places.get(name)}]{\\color{ink}${tex(name)}}`);
}

/** The line under the name: the map says better what leads here, when there is one. */
function aboutLine(screen: PrintScreen, report: PrintReport, hasMap: boolean, places: Places): string[] {
  const from = hasMap ? [] : reachedFrom(screen, report, places);
  const stories = storiesWith(screen, report);
  const about = [...(from.length > 0 ? [`Reached from ${from.join(", ")}`] : []), ...(stories.length > 0 ? [`Part of ${stories.join("; ")}`] : [])];
  return about.length > 0 ? [`{\\small\\color{soft}${about.join("\\quad ")}\\par}\\vspace{3mm}`] : [];
}

const taskTable = (tasks: PrintScreen["tasks"]): string =>
  table(
    ["Layer", "Task"],
    tasks.map((task) => [tex(task.layer), texLines(task.text)]),
    [0.4, 0.6],
  );

export function screenPart(screen: PrintScreen, index: number, report: PrintReport, pictures: PrintPictures, places: Places): string {
  const firstFrame = screen.states[0]?.frameId ?? "";
  const place = sized(pictures.get(placePicture(firstFrame)), PLACE_HEIGHT);
  const flow = sized(pictures.get(stateFlowPicture(firstFrame)), FLOW_HEIGHT);
  const { body, firstHeight } = stateRows(screen, pictures);
  const name = tex(screen.name);
  const start = screen.isStart ? "\\enspace\\normalsize\\normalfont\\pill{start}{Start}" : "";
  const notes = screen.states.flatMap((state) => state.notes).sort((a, b) => a.number - b.number);
  const hasLinks = screen.links.length > 0;
  return [
    `\\Needspace{${mm(roomFor(screen, firstHeight, place, flow))}}\\section[${name}]{${name}${start}}\\label{screen:${index}}`,
    ...aboutLine(screen, report, place !== null, places),
    ...(place ? [`${mapImage(place.picture, place.size, places, screen.name)}\\par\\vspace{4mm}`] : []),
    body,
    ...(hasLinks && flow
      ? [`\\Needspace{${mm(flow.size.h + 12)}}\\heading{How its states change}`, `${image(flow.picture, flow.size)}\\par\\vspace{2mm}`]
      : []),
    ...(hasLinks ? ["\\heading{What happens}", behavior(screen, places)] : []),
    ...(screen.covers.length > 0 ? ["\\heading{Covers}", coverTable(screen.covers)] : []),
    ...(notes.length > 0 ? ["\\heading{Comments}", noteList(notes)] : []),
    ...(screen.tasks.length > 0 ? ["\\heading{Tasks}", taskTable(screen.tasks)] : []),
  ].join("\n");
}
