// The part of a printed report on one user story.

import { TEXT_WIDTH, drawnSize, image } from "./tex-pictures.ts";
import type { ReportCover, ReportStep, ReportStory } from "./report.ts";
import type { PrintPictures } from "./print-report.ts";
import { type Places, pill } from "./tex-parts.ts";
import { tex, mm, link } from "./tex-text.ts";

const STEPS_PER_ROW = 4;
const STEP_GAP = 8;
const STEP_WIDTH = (TEXT_WIDTH - STEP_GAP * (STEPS_PER_ROW - 1)) / STEPS_PER_ROW;
const STEP_HEIGHT = 68;

/** A step of a story as a column: its screen, the picture, and what is done and expected there. */
function stepCell(step: ReportStep, number: number, hasStates: boolean, pictures: PrintPictures, places: Places): { h: number; body: string } {
  const picture = step.frameId ? pictures.get(step.frameId) : undefined;
  const size = picture && drawnSize(picture, STEP_WIDTH - 0.4, STEP_HEIGHT);
  const place = places.get(step.screen);
  const name = place === undefined ? tex(step.screen) : `\\hyperref[screen:${place}]{${tex(step.screen)}}`;
  const state = hasStates ? `[1mm]${step.state ? pill(step.state, "state") : "\\strut"}\\\\[2mm]` : "[2mm]";
  const drawn = picture && size ? `\\framed{${image(picture, size)}}` : "{\\color{soft}No picture}";
  const doing = `${step.expect ? `\\expect{${tex(step.expect)}}` : ""}${step.action ? `\\action{${tex(step.action)}}` : ""}`;
  return {
    h: size?.h ?? 0,
    body: `\\begin{minipage}[t]{${mm(STEP_WIDTH)}}\\raggedright\\pin{${number}}{accentsoft}\\enspace\\textbf{${name}}\\\\${state}${drawn}\\\\[2mm]\\begin{minipage}{\\linewidth}\\raggedright\\footnotesize ${doing}\\end{minipage}\\end{minipage}`,
  };
}

function coverLine({ key, title, status, url }: ReportCover): string {
  const name = `\\textbf{${tex(key)}}`;
  return `${url ? link(url, name) : name} ${tex(title)}${status ? `\\enspace{\\color{soft}${tex(status)}}` : ""}`;
}

const arrow = (sign: string): string => `\\raisebox{-32mm}[0pt][0pt]{\\color{accent}$\\${sign}$}`;

export function storyPart(story: ReportStory, pictures: PrintPictures, places: Places): string {
  const hasStates = story.steps.some((step) => step.state);
  const cells = story.steps.map((step, index) => stepCell(step, index + 1, hasStates, pictures, places));
  const rows = Array.from({ length: Math.ceil(cells.length / STEPS_PER_ROW) }, (_, row) => cells.slice(row * STEPS_PER_ROW, (row + 1) * STEPS_PER_ROW));
  const firstHeight = Math.max(0, ...(rows[0] ?? []).map((cell) => cell.h));
  const between = `\\makebox[${mm(STEP_GAP)}]{${arrow("rightarrow")}}%\n`;
  return [
    `\\Needspace{${mm(firstHeight + 45)}}\\subsection{${tex(story.name)}}`,
    ...(story.sentence ? [`{\\color{soft}${tex(story.sentence)}\\par}`] : []),
    ...(story.covers.length > 0 ? [`{\\small ${story.covers.map(coverLine).join("\\\\")}\\par}`] : []),
    "\\vspace{3mm}",
    ...rows.map((row, at) => {
      const goesOn = at < rows.length - 1 ? `\\hfill${arrow("hookleftarrow")}` : "";
      return `\\noindent ${row.map((cell) => cell.body).join(between)}${goesOn}\\par\\vspace{5mm}`;
    }),
  ].join("\n");
}
