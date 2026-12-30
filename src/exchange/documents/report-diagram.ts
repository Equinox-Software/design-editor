// Diagrams for a printed page: the map of the screens, where one of them sits, and
// how states change.

import type { TextWidth } from "../../core/design/text-metrics.ts";
import { FONT_STACK } from "../../core/design/fonts.ts";
import { renderMermaid } from "../diagrams/mermaid.ts";
import type { ScreenMap } from "../diagrams/screen-map.ts";
import { fitScreenMap, placeOnMap, type MapPicture } from "../diagrams/screen-map-picture.ts";

/** The colors of diagrams on paper; the editor's own follow its theme. */
const DIAGRAM_CSS = `
.mm-shape { fill: #fff; stroke: #c3bfb5; stroke-width: 1.2; }
.mm-stadium .mm-shape, .mm-circle .mm-shape { fill: #e6e9fc; stroke: #b9c3f8; }
.mm-diamond .mm-shape { fill: #fbf0d8; stroke: #e2c684; }
.mm-label { fill: #1b1b1a; font: 500 12px ${FONT_STACK}; }
.mm-edge { fill: none; stroke: #a19d93; stroke-width: 1.5; }
.mm-thick { stroke-width: 2.6; }
.mm-dashed { stroke-dasharray: 5 4; }
.mm-arrow-head { fill: #a19d93; }
.mm-edge-label rect { fill: #fff; }
.mm-edge-text { fill: #55534d; font: 11px ${FONT_STACK}; }
.mm-when { fill: #96650c; font-style: italic; }
.map-box { fill: #fff; stroke: #cfcbc1; stroke-width: 1.2; }
.map-tile { fill: #e6e9fc; }
.map-icon { fill: none; stroke: #3f5ae0; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.map-card.start .map-tile { fill: #3f5ae0; }
.map-card.start .map-icon { fill: #fff; stroke: #fff; }
.map-missing .map-tile { fill: #f0eee7; }
.map-missing .map-icon { stroke: #a8372d; }
.map-name { fill: #1b1b1a; font: 600 12.5px ${FONT_STACK}; }
.map-states { fill: #6b6963; font: 10.5px ${FONT_STACK}; }
.map-note { fill: #6b6963; font: 600 11px ${FONT_STACK}; }
.map-line { fill: none; stroke: #a19d93; stroke-width: 1.5; }
.map-arrow { fill: #a19d93; }
.map-label rect { fill: #fff; stroke: #e3e0d8; }
.map-way { fill: #1b1b1a; font: 500 10.5px ${FONT_STACK}; }
.map-when { fill: #96650c; font: italic 10.5px ${FONT_STACK}; }
.map-missing .map-box, .map-rest .map-box { fill: #faf9f6; stroke-dasharray: 4 3; }
.map-rest .map-name { fill: #6b6963; font-weight: 400; }
.map-badge { fill: #3f5ae0; }
.map-badge-text { fill: #fff; font: 600 9.5px ${FONT_STACK}; }
.map-card.current .map-box { fill: #3f5ae0; stroke: #3f5ae0; }
.map-card.current .map-name { fill: #fff; }
.map-card.current .map-badge { stroke: #fff; stroke-width: 1.2; }
.map-card.near .map-box { stroke: #3f5ae0; }
.map-card.far .map-box { fill: #faf9f6; stroke: #e3e0d8; }
.map-card.far .map-name { fill: #85827a; font-weight: 500; }
.map-card.far .map-badge { fill: #a9b5ef; }
.map-line.near { stroke: #3f5ae0; stroke-width: 1.8; }
.map-line.far { stroke: #dcd9d0; }
.map-arrow.near { fill: #3f5ae0; }
`;

const styled = (svg: string): string => svg.replace(">", `><style>${DIAGRAM_CSS}</style><rect width="100%" height="100%" fill="#fff"/>`);

/** Room on a page, in pixels of the drawing at its natural size. */
const PAGE = { w: 640, h: 740 };
const PLACE = { w: 640, h: 180 };

/** All screens and the ways between them. */
export function mapDiagram(map: ScreenMap, textWidth?: TextWidth): MapPicture {
  const drawn = fitScreenMap(map, PAGE, { textWidth, hasPages: true });
  return { ...drawn, svg: styled(drawn.svg) };
}

/** Where a screen sits among the others; null when it is not linked with any. */
export function placeDiagram(map: ScreenMap, screen: string, textWidth?: TextWidth): MapPicture | null {
  const drawn = placeOnMap(map, screen, PLACE, { textWidth, hasPages: true });
  return drawn && { ...drawn, svg: styled(drawn.svg) };
}

/** A flowchart in the direction that stays larger on a page. */
export function navigationDiagram(flow: string, textWidth?: TextWidth): { svg: string; w: number; h: number } | null {
  const drawn = [flow, flow.replace(/^flowchart LR/, "flowchart TD")].flatMap((source) => {
    const svg = renderMermaid(source, textWidth);
    const [, w, h] = (svg && /width="(\d+)" height="(\d+)"/.exec(svg)) || [];
    return svg ? [{ svg: styled(svg), w: Number(w), h: Number(h), scale: Math.min(1, PAGE.w / Number(w), 620 / Number(h)) }] : [];
  });
  return drawn.sort((a, b) => b.scale - a.scale)[0] ?? null;
}
