// What the server gets to make a document from: the report, its pictures and the fonts.

import { ownFont } from "../../core/design/fonts.ts";
import { estimateTextWidth, type TextWidth } from "../../core/design/text-metrics.ts";
import type { Editor } from "../../core/editing/state.ts";
import { serializeDesign } from "../../core/format/serialize.ts";
import type { MapArea } from "../../exchange/diagrams/screen-map-picture.ts";
import { FLOW_PICTURE, placePicture, type PrintReport, stateFlowPicture } from "../../exchange/documents/print-report.ts";
import { buildReport, type Report } from "../../exchange/documents/report.ts";
import { mapDiagram, navigationDiagram, placeDiagram } from "../../exchange/documents/report-diagram.ts";
import { rasterize } from "../../platform/rasterize.ts";
import type { DocumentChoice } from "./document-choice.ts";

/** Measures text the way the page draws it. */
function browserTextWidth(): TextWidth {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return estimateTextWidth;
  const family = getComputedStyle(document.body).fontFamily;
  return (text, size, weight) => {
    context.font = `${weight} ${size}px ${family}`;
    return context.measureText(text).width;
  };
}

/** Sharp in print, without making a design of many screens a huge file. */
const pictureScale = (count: number): number => (count > 60 ? 1 : count > 20 ? 1.5 : 2);
const FLOW_SCALE = 3;

interface Picture {
  svg: string;
  w: number;
  h: number;
  scale: number;
  areas?: MapArea[];
}

function picturesOf(report: Report, textWidth: TextWidth): Map<string, Picture> {
  const states = report.screens.flatMap((screen) => screen.states);
  const scale = pictureScale(states.length);
  const found = new Map<string, Picture>(states.map(({ frameId, picture }) => [frameId, { svg: picture.svg, w: picture.width, h: picture.height, scale }]));
  const { map } = report;
  if (map && !report.isPartial) found.set(FLOW_PICTURE, { ...mapDiagram(map, textWidth), scale: FLOW_SCALE });
  for (const screen of report.screens) {
    const place = map && placeDiagram(map, screen.name, textWidth);
    if (place) found.set(placePicture(screen.states[0].frameId), { ...place, scale: FLOW_SCALE });
    const ways = screen.stateFlow && navigationDiagram(screen.stateFlow, textWidth);
    if (ways) found.set(stateFlowPicture(screen.states[0].frameId), { ...ways, scale: FLOW_SCALE });
  }
  return found;
}

/** Keeps the pixels of drawn pictures, for the next change of an option. */
function pictureMaker(): (picture: Picture) => Promise<Blob | null> {
  const made = new Map<string, Promise<Blob | null>>();
  return ({ svg, w, h, scale }) => {
    const known = made.get(svg) ?? rasterize(svg, w, h, scale).catch(() => null);
    made.set(svg, known);
    return known;
  };
}

export interface DocumentContent {
  /** What the document says. Without `frames` it is about all screens. */
  reportOf(choice: DocumentChoice, frames?: readonly string[]): Report;
  /** Everything the server needs for the report; null when it was aborted. */
  bodyOf(report: Report, signal: AbortSignal): Promise<FormData | null>;
}

export function createDocumentContent(editor: Editor): DocumentContent {
  const { doc } = editor;
  const textWidth = browserTextWidth();
  const makePicture = pictureMaker();

  const describe = (report: Report, drawn: Map<string, Picture>): string => {
    const printed: PrintReport = {
      ...report,
      screens: report.screens.map((screen) => ({ ...screen, states: screen.states.map(({ picture: _, ...state }) => state) })),
    };
    return JSON.stringify({
      report: { ...printed, map: undefined },
      source: editor.file && { project: editor.file.project, path: editor.file.path },
      text: serializeDesign(doc),
      pictures: Object.fromEntries([...drawn].map(([key, { w, h, areas }]) => [key, { w, h, areas }])),
    });
  };

  return {
    reportOf: (choice, frames) =>
      buildReport(
        doc,
        { ...choice, ...(frames ? { frames: [...frames] } : {}) },
        { file: editor.file?.path ?? null, look: editor.look, textWidth, tracked: editor.tracked },
      ),
    async bodyOf(report, signal) {
      const drawn = picturesOf(report, textWidth);
      const body = new FormData();
      for (const [key, picture] of drawn) {
        const png = await makePicture(picture);
        if (signal.aborted) return null;
        if (png) body.append(key, png);
      }
      for (const { role, data } of ownFont()) body.append(`font-${role}`, new Blob([data]));
      body.append("report", describe(report, drawn));
      return body;
    },
  };
}
