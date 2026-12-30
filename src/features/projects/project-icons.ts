// The small outline icons of the projects panel.

const ICON_PATHS = {
  file: "M4.2 1.8h5l3 3v9.4H4.2zM9.2 1.8v3h3",
  folder: "M1.8 12.6V3.6c0-.5.4-.9.9-.9h3.4l1.5 1.7h5.7c.5 0 .9.4.9.9v7.3c0 .5-.4.9-.9.9H2.7a.9.9 0 0 1-.9-.9z",
  refresh: "M13.2 8a5.2 5.2 0 1 1-1.5-3.6M13.2 2.4v3.2H10",
  history: "M8 2.2a5.8 5.8 0 1 0 0 11.6A5.8 5.8 0 0 0 8 2.2zM8 4.8V8l2.1 1.4",
};

export function icon(
  name: keyof typeof ICON_PATHS,
  className = "projects-icon size-3.5 fill-none stroke-current stroke-[1.35] [stroke-linecap:round] [stroke-linejoin:round]",
): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", className);
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", ICON_PATHS[name]);
  svg.appendChild(path);
  return svg;
}
