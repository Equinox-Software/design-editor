// The pictures of the checks.

export type CheckIcon =
  "contrast" | "text" | "layout" | "targets" | "viewports" | "tokens" | "flow" | "libraries" | "accessibility" | "translations" | "ok" | "warning" | "error";

const PATHS: Record<CheckIcon, string[]> = {
  contrast: ["M8 2.3a5.7 5.7 0 1 0 0 11.4A5.7 5.7 0 0 0 8 2.3z", "M8 2.6v10.8", "M5 8h2.1", "M5.7 6.1h1.4", "M5.7 9.9h1.4"],
  accessibility: ["M8 4.4a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6z", "M3 6.2l5 .9 5-.9", "M8 7.1v3", "M5.8 14.2 8 10.1l2.2 4.1"],
  translations: ["M2 4h7", "M5.5 2.4V4", "M7.6 4C7 6.6 5 8.8 2.4 10", "M3.7 6.2c.9 1.6 2.2 2.8 3.8 3.6", "M8 14l3-7.2L14 14", "M9.1 11.4h3.8"],
  text: ["M3.6 4h8.8", "M8 4v8.4", "M6.2 12.4h3.6"],
  layout: ["M2.5 3.2h7.5v7.5H2.5z", "M6 5.8h7.5v7.5H6z"],
  targets: ["M8 4.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2z", "M8 1.8v1.7", "M8 12.5v1.7", "M1.8 8h1.7", "M12.5 8h1.7"],
  viewports: ["M2.4 3.4h11.2v7H2.4z", "M6 12.6h4", "M8 10.4v2.2"],
  tokens: ["M8 2.2l4.6 5.8L8 13.8 3.4 8z", "M6 8l1.2 1.2L10 6.2"],
  flow: ["M3 5h9.2", "M9.6 2l3 3-3 3", "M13 11H3.8", "M6.4 8l-3 3 3 3"],
  libraries: ["M5 2.8h7.2v9.5H5z", "M3.2 4.6v9h6.8"],
  ok: ["M8 1.9a6.1 6.1 0 1 0 0 12.2A6.1 6.1 0 0 0 8 1.9z", "M5.3 8.3l1.9 1.9 3.6-3.9"],
  warning: ["M8 2.2 14.6 13.7H1.4z", "M8 6.4v3.3", "M8 11.6h.1"],
  error: ["M5.4 1.8h5.2l3.6 3.6v5.2l-3.6 3.6H5.4l-3.6-3.6V5.4z", "M8 4.9v3.9", "M8 11.1h.1"],
};

const SVG = "http://www.w3.org/2000/svg";

export function checkIcon(name: CheckIcon, size: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", `fill-none stroke-current stroke-[1.4] [stroke-linecap:round] [stroke-linejoin:round] ${size}`);
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  for (const d of PATHS[name]) {
    const path = document.createElementNS(SVG, "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}
