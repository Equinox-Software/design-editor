// A report as it goes to print: its pictures and fonts are files beside it.

import type { ReportState, ReportScreen, Report } from "./report.ts";
import type { MapArea } from "../diagrams/screen-map-picture.ts";
import type { FontRole } from "../../core/design/fonts.ts";

export type PrintState = Omit<ReportState, "picture">;
export type PrintScreen = Omit<ReportScreen, "states"> & { states: PrintState[] };
/** A report whose pictures are files beside it. */
export type PrintReport = Omit<Report, "screens" | "map"> & { screens: PrintScreen[] };

/** What every page is marked with. */
export interface PageMarks {
  project: string;
  /** The short hash, or that there is none. */
  version: string;
  /** What the version is about, for the first page. */
  versionNote: string;
  exported: string;
}

export interface PrintPicture {
  file: string;
  /** Size it was drawn at, in pixels of the design. */
  w: number;
  h: number;
  /** The screens on a map, which lead to their pages. */
  areas?: MapArea[];
}

/** Pictures by frame id, and the navigation under `FLOW_PICTURE`. */
export type PrintPictures = ReadonlyMap<string, PrintPicture>;
export const FLOW_PICTURE = "flow";
/** Name of the picture of a screen's states, by the frame of its first one. */
/** Name of the picture of where a screen sits, by the same frame. */
export const placePicture = (frameId: string): string => `place-${frameId}`;
export const stateFlowPicture = (frameId: string): string => `states-${frameId}`;

/** Font files beside the document, by style; only the regular one has to be there. */
export type PrintFonts = Partial<Record<FontRole, string>> & { regular: string; mono: string };
