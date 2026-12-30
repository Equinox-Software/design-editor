// The line icons of the editor's own buttons, 16 by 16. Icons of designs are
// something else and live in icons.ts.

const PATHS = {
  menu: "M2.5 4.5h11M2.5 8h11M2.5 11.5h11",
  undo: "M5.5 3 2.5 6l3 3M2.5 6h7a4 4 0 0 1 0 8H6",
  redo: "m10.5 3 3 3-3 3M13.5 6h-7a4 4 0 0 0 0 8H10",
  minus: "M3.5 8h9",
  plus: "M8 3.5v9M3.5 8h9",
  close: "m4 4 8 8M12 4l-8 8",
  more: "M3.9 8a.4.4 0 1 1-.8 0 .4.4 0 0 1 .8 0zM8.4 8a.4.4 0 1 1-.8 0 .4.4 0 0 1 .8 0zM12.9 8a.4.4 0 1 1-.8 0 .4.4 0 0 1 .8 0z",
  page: "M4 2.5h5l3 3v8H4zM9 2.5v3h3M6 8.5h4M6 11h4",
  folder: "M1.8 12.6V3.6c0-.5.4-.9.9-.9h3.4l1.5 1.7h5.7c.5 0 .9.4.9.9v7.3c0 .5-.4.9-.9.9H2.7a.9.9 0 0 1-.9-.9z",
  chevron: "m4.5 6.3 3.5 3.5 3.5-3.5",
  eye: "M1.8 8S4 3.8 8 3.8 14.2 8 14.2 8 12 12.2 8 12.2 1.8 8 1.8 8zM8 9.8a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z",
  "eye-off":
    "M6.3 4c.5-.1 1.1-.2 1.7-.2 4 0 6.2 4.2 6.2 4.2a11 11 0 0 1-1.7 2.2M4.2 5.2A10.5 10.5 0 0 0 1.8 8s2.2 4.2 6.2 4.2c1.4 0 2.6-.5 3.6-1.2M2.5 2.5l11 11",
  check: "m3 8.5 3.2 3.2L13 4.8",
  search: "M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM10.3 10.3l3.2 3.2",
  play: "M5 3.2v9.6l7.6-4.8z",
  theme: "M8 13.8A5.8 5.8 0 1 0 8 2.2a5.8 5.8 0 0 0 0 11.6zM8 2.2v11.6M8 5l4.8 0M8 8h5.8M8 11h4.8",
  settings: "M2.5 4.5h6M12 4.5h1.5M2.5 11.5H4M7.5 11.5h6M10.2 6.2a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4zM5.8 13.2a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4z",
  refresh: "M13.2 7A5.4 5.4 0 0 0 3.6 4.9L2.4 6.2M2.4 3v3.2h3.2M2.8 9a5.4 5.4 0 0 0 9.6 2.1l1.2-1.3M13.6 13V9.8h-3.2",
  link: "M6.7 9.3a2.8 2.8 0 0 0 4 0l2-2a2.8 2.8 0 0 0-4-4l-.9.9M9.3 6.7a2.8 2.8 0 0 0-4 0l-2 2a2.8 2.8 0 0 0 4 4l.9-.9",
  unlink: "m10.6 9.4 2.1-2.1a2.8 2.8 0 0 0-4-4L6.6 5.4M5.4 6.6 3.3 8.7a2.8 2.8 0 0 0 4 4l2.1-2.1M2.5 2.5l11 11",
  pencil: "m9.8 3.7 2.5 2.5M3 13l.6-3 7-7a1.3 1.3 0 0 1 1.8 0l.6.6a1.3 1.3 0 0 1 0 1.8l-7 7z",
  history: "M2.8 6.2A5.6 5.6 0 1 1 2.4 8.6M2.4 3v3.3h3.3M8 5v3.2l2.2 1.4",
  compare: "M8 2v12M5.8 4H3.4a.9.9 0 0 0-.9.9v6.2c0 .5.4.9.9.9h2.4M10.2 4h2.4c.5 0 .9.4.9.9v6.2c0 .5-.4.9-.9.9h-2.4",
  diff: "M8 3v5M5.5 5.5h5M5.5 12h5",
  restore: "M2.8 9.4A5.4 5.4 0 1 0 4 4.4L2.4 6M2.4 2.8V6h3.2",
  copy: "M6 5.5h6.5c.3 0 .5.2.5.5v6.5c0 .3-.2.5-.5.5H6a.5.5 0 0 1-.5-.5V6c0-.3.2-.5.5-.5zM3.5 10.5H3V3.5c0-.3.2-.5.5-.5h7v.5",
  duplicate: "M6 5.5h6.5c.3 0 .5.2.5.5v6.5c0 .3-.2.5-.5.5H6a.5.5 0 0 1-.5-.5V6c0-.3.2-.5.5-.5zM3.5 10.5H3V3.5c0-.3.2-.5.5-.5h7v.5M9.25 7.5v3.5M7.5 9.25H11",
  download: "M8 2.5v7.5M4.8 7 8 10.2 11.2 7M3 13.3h10",
  upload: "M8 10.2V2.7M4.8 5.9 8 2.7l3.2 3.2M3 13.3h10",
  pull: "M8 3v10M4.2 9.2 8 13l3.8-3.8",
  up: "M8 13V3M4.2 6.8 8 3l3.8 3.8",
  down: "M8 3v10M4.2 9.2 8 13l3.8-3.8",
  export: "M6.5 2.8H3.3c-.4 0-.8.4-.8.8v8.8c0 .4.4.8.8.8h3.2M6.4 8h7M10.7 5.2 13.5 8l-2.8 2.8",
  package: "m8 2.2 5.2 2.9v5.8L8 13.8l-5.2-2.9V5.1zM2.8 5.1 8 8l5.2-2.9M8 8v5.8",
  token: "M8 2.3s4.2 4.2 4.2 7.2a4.2 4.2 0 0 1-8.4 0C3.8 6.5 8 2.3 8 2.3zM6 9.8a2 2 0 0 0 1.8 1.9",
  replace: "M2.5 5.2h9.2M9 2.5l2.7 2.7L9 7.9M13.5 10.8H4.3M7 8.1l-2.7 2.7L7 13.5",
  detach: "M2.5 6.2V2.5h3.7M9.8 13.5h3.7V9.8M6.8 9.2 13.5 2.5M9.8 2.5h3.7v3.7M6.2 13.5H2.5V9.8",
  import: "M9.5 2.8h3.2c.4 0 .8.4.8.8v8.8c0 .4-.4.8-.8.8H9.5M2.5 8h7M6.8 5.2 9.6 8l-2.8 2.8",
  image: "M3.3 3h9.4c.4 0 .8.4.8.8v8.4c0 .4-.4.8-.8.8H3.3a.8.8 0 0 1-.8-.8V3.8c0-.4.4-.8.8-.8zM2.7 11.5l3.1-3.3 2.6 2.6 1.9-1.9 3 3M10.5 6.2h.01",
  error: "M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12zM8 5v3.6M8 11h.01",
  warning: "M8 2.6 14.2 13H1.8zM8 6.4v3.1M8 11.2h.01",
  info: "M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12zM8 7.4V11M8 5h.01",
  success: "M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12zM5.3 8.3l1.9 1.9 3.6-3.9",
  trash: "M2.8 4.3h10.4M6 4.3V2.8h4v1.5M4.2 4.3l.6 8.2c0 .4.4.8.8.8h4.8c.4 0 .8-.4.8-.8l.6-8.2M6.7 7v3.6M9.3 7v3.6",
  bell: "M4 7a4 4 0 0 1 8 0c0 3 1.2 4 1.2 4H2.8S4 10 4 7zM6.7 13.3a1.5 1.5 0 0 0 2.6 0",
  back: "M13 8H3M7 4 3 8l4 4",
  next: "M3 8h10M9 4l4 4-4 4",
  record: "M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  restart: "M3.5 3.5v9M12.5 3.5 6 8l6.5 4.5z",
  target: "M8 12.8a4.8 4.8 0 1 0 0-9.6 4.8 4.8 0 0 0 0 9.6zM8 1.5v3.2M8 11.3v3.2M1.5 8h3.2M11.3 8h3.2",
  pointer: "m3 2.8 4 10.4 1.6-4.6L13.2 7z",
  camera:
    "M2.8 5h2.4l1-1.7h3.6l1 1.7h2.4c.3 0 .5.2.5.5v6.7c0 .3-.2.5-.5.5H2.8a.5.5 0 0 1-.5-.5V5.5c0-.3.2-.5.5-.5zM8 10.9a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z",
  prettify: "M2.5 13.5 9 7M7.4 5.4l3.2 3.2M11.5 1.8v2.8M10.1 3.2h2.8M13.2 7v2M12.2 8h2M5.5 2.5v2M4.5 3.5h2",
  task: "M4 3h8c.4 0 .8.4.8.8v8.7c0 .4-.4.8-.8.8H4a.8.8 0 0 1-.8-.8V3.8c0-.4.4-.8.8-.8zM5.7 8.2l1.6 1.6 3-3.3",
  send: "M8 13V3M3.8 7.2 8 3l4.2 4.2",
  mention: "M10.5 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM10.5 5.5V9c0 1 .7 1.6 1.5 1.6s1.7-.8 1.7-2.6A5.7 5.7 0 1 0 11.5 12.5",
  agent: "M3.8 5.5h8.4c.6 0 1 .4 1 1V12c0 .6-.4 1-1 1H3.8a1 1 0 0 1-1-1V6.5c0-.6.4-1 1-1zM8 5.5V3M6 8.5v1.2M10 8.5v1.2M1.3 8.3v2.2M14.7 8.3v2.2M8 2.7h.01",
  comments:
    "M2.5 3.5c0-.5.4-.9.9-.9h6.3c.5 0 .9.4.9.9v4c0 .5-.4.9-.9.9H6L3.7 10.3V8.4c-.7 0-1.2-.4-1.2-.9zM12.2 6h.4c.5 0 .9.4.9.9v3.7c0 .5-.4.9-.9.9v1.9l-2.3-1.9H7.2",
  layers: "m8 2.5 6 3-6 3-6-3zM2 8.3l6 3 6-3M2 11l6 3 6-3",
  screen: "M3.3 2.8h6.2v10.4H3.3zM12.5 6v4M10.5 8h4",
  devices:
    "M2.8 3.5h9.4c.4 0 .8.4.8.8v1.2M8.5 11H2.8a.8.8 0 0 1-.8-.8V4.3c0-.4.4-.8.8-.8M4.5 13.3h4M10.8 7.5h2.6c.3 0 .6.3.6.6v4.6c0 .3-.3.6-.6.6h-2.6a.6.6 0 0 1-.6-.6V8.1c0-.3.3-.6.6-.6z",
  open: "M9 2.8h4.2V7M13 3 7.5 8.5M11.5 9.5v2.7c0 .5-.4.9-.9.9H3.8a.9.9 0 0 1-.9-.9V5.4c0-.5.4-.9.9-.9h2.7",
  component: "m8 2 2.6 2.6L8 7.2 5.4 4.6zM8 8.8l2.6 2.6L8 14l-2.6-2.6zM4.6 5.4 7.2 8l-2.6 2.6L2 8zM11.4 5.4 14 8l-2.6 2.6L8.8 8z",
  group: "M2.5 5V2.5H5M11 2.5h2.5V5M13.5 11v2.5H11M5 13.5H2.5V11M5.5 5.5h5v5h-5z",
  git: "M4.5 5.5v5M4.5 5.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM4.5 13.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM11.5 6.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM11.5 6.5c0 2.5-3.5 2-6 4",
  code: "m5.5 4.5-3.5 3.5 3.5 3.5M10.5 4.5 14 8l-3.5 3.5",
  "layer-frame": "M5 2.5v11M11 2.5v11M2.5 5h11M2.5 11h11",
  "layer-rect": "M3.5 4h9c.3 0 .5.2.5.5v7c0 .3-.2.5-.5.5h-9a.5.5 0 0 1-.5-.5v-7c0-.3.2-.5.5-.5z",
  "layer-ellipse": "M8 13.2A5.2 5.2 0 1 0 8 2.8a5.2 5.2 0 0 0 0 10.4z",
  "layer-text": "M3.5 5V3.2h9V5M8 3.2v9.6M6.2 12.8h3.6",
  "layer-icon": "m8 2.4 1.7 3.6 3.9.5-2.9 2.7.8 3.9L8 11.2l-3.5 1.9.8-3.9L2.4 6.5 6.3 6z",
  "text-left": "M2.5 4h11M2.5 8h7M2.5 12h9",
  "text-center": "M2.5 4h11M4.5 8h7M3.5 12h9",
  "text-right": "M2.5 4h11M6.5 8h7M4.5 12h9",
  "center-x": "M8 2v12M3.5 5h9v2h-9zM5 9.5h6v2H5z",
  "center-y": "M2 8h12M5 3.5v9h2v-9zM9.5 5v6h2V5z",
  "align-left": "M2.5 2.5v11M5 4.5h8v2H5zM5 9.5h5v2H5z",
  "align-right": "M13.5 2.5v11M3 4.5h8v2H3zM6 9.5h5v2H6z",
  "align-top": "M2.5 2.5h11M4.5 5v8h2V5zM9.5 5v5h2V5z",
  "align-bottom": "M2.5 13.5h11M4.5 3v8h2V3zM9.5 6v5h2V6z",
  "space-x": "M2.5 2.5v11M13.5 2.5v11M6.5 5h3v6h-3z",
  "space-y": "M2.5 2.5h11M2.5 13.5h11M5 6.5h6v3H5z",
  lock: "M4.5 7V5.2a3.5 3.5 0 0 1 7 0V7M3.5 7h9c.4 0 .7.3.7.7v4.8c0 .4-.3.7-.7.7h-9a.7.7 0 0 1-.7-.7V7.7c0-.4.3-.7.7-.7zM8 9.4v1.8",
  unlock: "M4.5 7V5.2a3.5 3.5 0 0 1 6.6-1.6M3.5 7h9c.4 0 .7.3.7.7v4.8c0 .4-.3.7-.7.7h-9a.7.7 0 0 1-.7-.7V7.7c0-.4.3-.7.7-.7zM8 9.4v1.8",
} satisfies Record<string, string>;

export type Glyph = keyof typeof PATHS;

export const isGlyph = (name: string): name is Glyph => Object.hasOwn(PATHS, name);

export function glyph(name: Glyph): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("class", "glyph block size-4 in-[.btn-xs]:size-3.5 fill-none stroke-current stroke-[1.4] [stroke-linecap:round] [stroke-linejoin:round]");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", PATHS[name]);
  svg.append(path);
  return svg;
}

/** Shows an icon instead of a text; the label stays as the tooltip and for screen readers. */
export function showGlyph(
  button: HTMLElement,
  name: Glyph,
  label = button.getAttribute("aria-label") ?? button.textContent ?? "",
  title = button.title || label,
): void {
  button.replaceChildren(glyph(name));
  button.classList.add(
    "with-glyph",
    "[&.is-busy]:[&_.glyph]:animate-[glyph-turn_0.9s_linear_infinite]",
    "motion-reduce:[&.is-busy]:[&_.glyph]:animate-loading",
  );
  if (button.classList.contains("btn")) button.classList.add("btn-square");
  button.setAttribute("aria-label", label);
  button.title = title;
}

export function glyphButton(className: string, name: Glyph, label: string, title: string, run: () => void): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  showGlyph(button, name, label, title);
  button.addEventListener("click", run);
  return button;
}

/** Fills the buttons of the page that name their icon in `data-glyph`. */
export function showPageGlyphs(root: ParentNode): void {
  for (const button of root.querySelectorAll<HTMLButtonElement>("button[data-glyph]")) {
    const name = button.dataset.glyph!;
    if (isGlyph(name)) showGlyph(button, name, button.getAttribute("aria-label") ?? button.textContent.trim());
  }
}
