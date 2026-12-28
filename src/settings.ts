// The editor's own settings, kept in the browser. Themes and preview sizes are
// not settings: they belong to the look of the page (theme.ts, preview.ts).

import type { AgentInfo } from "./coding-agents.ts";
import type { Look } from "./looks.ts";
import { lookSelect } from "./projects.ts";

export interface Settings {
  snapCenters: boolean;
  snapEdges: boolean;
  /** How close, in screen pixels, a line has to come to be caught. */
  snapDistance: number;
  showGrid: boolean;
  /** Names the target of a linked layer on the canvas. */
  showLinks: boolean;
  /** Pixels an arrow key moves a layer, and with Shift. */
  nudge: number;
  bigNudge: number;
  autoSave: boolean;
  /** Seconds between automatic saves of a changed project file. */
  autoSaveInterval: number;
  /** Tells through the system when an agent is done while the window is not looked at. */
  notifyAgent: boolean;
  checkFile: boolean;
  codeLanguage: string;
  /** Screen the pages of a codebase are drawn for, as "width x height". */
  codeScreen: string;
}

export const DEFAULT_SETTINGS: Settings = {
  snapCenters: true,
  snapEdges: true,
  snapDistance: 6,
  showGrid: true,
  showLinks: true,
  nudge: 1,
  bigNudge: 10,
  autoSave: false,
  autoSaveInterval: 2,
  notifyAgent: false,
  checkFile: true,
  codeLanguage: "de",
  codeScreen: "390x844",
};

const LIMITS: Partial<Record<keyof Settings, [min: number, max: number]>> = { snapDistance: [1, 40], nudge: [1, 100], bigNudge: [1, 500], autoSaveInterval: [1, 300] };

export const CODE_SCREENS: Array<{ id: string; label: string }> = [
  { id: "390x844", label: "Phone, 390 × 844" },
  { id: "360x640", label: "Small phone, 360 × 640" },
  { id: "600x1067", label: "Large phone, 600 × 1067" },
  { id: "800x1280", label: "Tablet, 800 × 1280" },
  { id: "1280x800", label: "Tablet, landscape, 1280 × 800" },
];

export function parseScreen(id: string): { width: number; height: number } {
  const [width, height] = (/^\d+x\d+$/.test(id) ? id : DEFAULT_SETTINGS.codeScreen).split("x").map(Number);
  return { width, height };
}

/** Takes over what is valid and falls back to the default for the rest. */
export function readSettings(raw: unknown): Settings {
  const given = (raw !== null && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const settings = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
  for (const [key, fallback] of Object.entries(DEFAULT_SETTINGS)) {
    const value = given[key];
    if (typeof value !== typeof fallback) continue;
    const limits = LIMITS[key as keyof Settings];
    if (limits && !(Number.isFinite(value) && (value as number) >= limits[0] && (value as number) <= limits[1])) continue;
    settings[key] = value;
  }
  const result = settings as unknown as Settings;
  if (!/^[a-z]{2}$/.test(result.codeLanguage)) result.codeLanguage = DEFAULT_SETTINGS.codeLanguage;
  if (!/^\d+x\d+$/.test(result.codeScreen)) result.codeScreen = DEFAULT_SETTINGS.codeScreen;
  return result;
}

const KEY = "slate.settings";

export function loadSettings(storage: Pick<Storage, "getItem">): Settings {
  try {
    return readSettings(JSON.parse(storage.getItem(KEY) ?? "null"));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(storage: Pick<Storage, "setItem">, settings: Settings): void {
  const changed = Object.entries(settings).filter(([key, value]) => value !== DEFAULT_SETTINGS[key as keyof Settings]);
  storage.setItem(KEY, JSON.stringify(Object.fromEntries(changed)));
}

// ------------------------------------------------------------ the page

type BooleanKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];
type NumberKey = { [K in keyof Settings]: Settings[K] extends number ? K : never }[keyof Settings];

interface Row {
  label: string;
  hint?: string;
  control: { kind: "switch"; key: BooleanKey } | { kind: "number"; key: NumberKey; unit: string } | { kind: "choice"; key: "codeLanguage" | "codeScreen"; options: Array<{ id: string; label: string }> };
}

interface Section {
  id: string;
  title: string;
  description: string;
  /** Inline SVG body, 16 x 16. */
  icon: string;
  rows: Row[];
}

const ICONS = {
  canvas: '<rect x="2.5" y="3.5" width="11" height="9" rx="1.5"/><path d="M5.5 6.5h5M5.5 9.5h3"/>',
  keyboard: '<rect x="2" y="4.5" width="12" height="7" rx="1.5"/><path d="M4.3 7h.1M6.4 7h.1M8.5 7h.1M10.6 7h.1M5 9.4h6"/>',
  files: '<path d="M3 2.5h6l4 4v7H3z"/><path d="M9 2.5v4h4"/>',
  code: '<path d="M5.5 5.5L2.5 8l3 2.5M10.5 5.5l3 2.5-3 2.5M9 3.5l-2 9"/>',
  bell: '<path d="M4 7a4 4 0 0 1 8 0c0 3 1.2 4 1.2 4H2.8S4 10 4 7zM6.7 13.3a1.5 1.5 0 0 0 2.6 0"/>',
  app: '<path d="M8 2.5v7.5M4.8 7 8 10.2 11.2 7M3 13.3h10"/>',
  help: '<circle cx="8" cy="8" r="5.5"/><path d="M6.3 6.3a1.8 1.8 0 1 1 2.7 1.5c-.6.4-1 .8-1 1.7M8 11.4h.1"/>',
} as const;

const PAGE: Section[] = [
  {
    id: "canvas",
    title: "Canvas",
    description: "Snapping, guides and the dot grid while designing.",
    icon: ICONS.canvas,
    rows: [
      { label: "Snap to centers", hint: "While moving and resizing. Hold Alt to place freely.", control: { kind: "switch", key: "snapCenters" } },
      { label: "Snap to edges", hint: "Edges of the frame and of the layers beside it.", control: { kind: "switch", key: "snapEdges" } },
      { label: "Snap distance", control: { kind: "number", key: "snapDistance", unit: "px" } },
      { label: "Dot grid", control: { kind: "switch", key: "showGrid" } },
      { label: "Link labels", hint: "Shows on linked layers which screen they lead to.", control: { kind: "switch", key: "showLinks" } },
    ],
  },
  {
    id: "keyboard",
    title: "Keyboard",
    description: "How far the arrow keys move layers.",
    icon: ICONS.keyboard,
    rows: [
      { label: "Arrow keys move by", control: { kind: "number", key: "nudge", unit: "px" } },
      { label: "With Shift", control: { kind: "number", key: "bigNudge", unit: "px" } },
    ],
  },
  {
    id: "notifications",
    title: "Notifications",
    description: "What you hear about while you look at something else.",
    icon: ICONS.bell,
    rows: [{ label: "When an agent is done", hint: "Shows a system notification. Works with threads in T3 Code.", control: { kind: "switch", key: "notifyAgent" } }],
  },
  {
    id: "files",
    title: "Project files",
    description: "Saving designs back to their project and noticing other versions.",
    icon: ICONS.files,
    rows: [
      { label: "Save automatically", hint: "Saves a design of a project after each change. Every save is a version you can go back to.", control: { kind: "switch", key: "autoSave" } },
      { label: "Autosave interval", hint: "Seconds to wait after an edit before saving automatically.", control: { kind: "number", key: "autoSaveInterval", unit: "s" } },
      { label: "Notice changes by others", hint: "Looks for a newer version of the open file when you come back to this window.", control: { kind: "switch", key: "checkFile" } },
    ],
  },
];

const CODE_ROWS: Row[] = [
  { label: "Texts in", hint: "Used when the codebase has this language, else its default texts.", control: { kind: "choice", key: "codeLanguage", options: [{ id: "de", label: "German" }, { id: "en", label: "English" }, { id: "fr", label: "French" }, { id: "nl", label: "Dutch" }] } },
  { label: "Drawn for", hint: "App pages adapt to this size. Forms keep their own width.", control: { kind: "choice", key: "codeScreen", options: CODE_SCREENS } },
];

export interface SettingsLinks {
  docs(): void;
  changelog(): void;
  shortcuts?(): void;
  theme?(): void;
}

/** The project of the open design, whose own settings come first on the page. */
export interface ProjectSettings {
  name: string;
  look: Look | null;
  setLook(look: Look | null): void;
  /** The line about the repository it is pushed to. */
  gitRow?: () => HTMLElement;
}

/** The look of designs whose project has none, or that are in no project. */
export interface GeneralLook {
  value: Look;
  set(look: Look): void;
}

export interface SettingsSources {
  project?: () => ProjectSettings | null;
  look?: () => GeneralLook;
  links?: SettingsLinks;
  /** Coding agents this machine offers; null when the page is hosted elsewhere. */
  agents?: () => AgentInfo | null;
  copy?: (text: string, what: string) => void;
  openRequirements?: () => void;
  /** Installs the editor as an app; null when the browser does not offer it. */
  install?: () => (() => void) | null;
}

/** Ways to give a coding agent the MCP server of the editor. */
function mcpSetups({ mcp }: AgentInfo): Array<{ label: string; hint: string; what: string; text: string }> {
  const server = { command: mcp.command, args: mcp.args };
  const quoted = [mcp.command, ...mcp.args].map((part) => (/[\s\\]/.test(part) ? `"${part}"` : part)).join(" ");
  return [
    { label: "Claude Code", hint: "A command to run once in a terminal.", what: "Command", text: `claude mcp add --scope user slate-layout -- ${quoted}` },
    { label: "T3 Code", hint: "A message for any thread; its agent sets the server up for all agents.", what: "Message", text: `Add this MCP server for the agents of T3 Code, under the name "slate-layout":\n\n${JSON.stringify(server, null, 2)}` },
    { label: "other agents", hint: "The entry most MCP settings files expect.", what: "Settings", text: JSON.stringify({ mcpServers: { "slate-layout": server } }, null, 2) },
  ];
}

export interface SettingsView {
  render(): void;
  /** Fills the theme panel's part about screens drawn from code. */
  renderCode(container: HTMLElement): void;
}

function iconSvg(body: string): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg") as SVGSVGElement;
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = body;
  return svg;
}

export function createSettingsView(container: HTMLElement, read: () => Settings, change: (settings: Settings) => void, sources: SettingsSources = {}): SettingsView {
  const set = (values: Partial<Settings>): void => change(readSettings({ ...read(), ...values }));

  const controlFor = ({ label, control }: Row): HTMLElement => {
    const value = read()[control.key];
    if (control.kind === "choice") {
      const select = document.createElement("select");
      select.setAttribute("aria-label", label);
      for (const option of control.options) {
        const entry = document.createElement("option");
        entry.value = option.id;
        entry.textContent = option.label;
        entry.selected = option.id === value;
        select.appendChild(entry);
      }
      select.addEventListener("change", () => set({ [control.key]: select.value }));
      return select;
    }
    const input = document.createElement("input");
    input.type = control.kind === "switch" ? "checkbox" : "number";
    if (control.kind === "switch") {
      input.className = "switch";
      input.setAttribute("role", "switch");
      input.setAttribute("aria-label", label);
      input.checked = value as boolean;
      input.addEventListener("change", () => set({ [control.key]: input.checked }));
      return input;
    }
    const [min, max] = LIMITS[control.key]!;
    Object.assign(input, { min: String(min), max: String(max), value: String(value) });
    input.addEventListener("change", () => {
      set({ [control.key]: Math.min(max, Math.max(min, Math.round(Number(input.value)) || min)) });
      input.value = String(read()[control.key]);
    });
    const wrap = document.createElement("span");
    wrap.className = "settings-number";
    wrap.append(input, control.unit);
    input.setAttribute("aria-label", label);
    return wrap;
  };

  const card = ({ id, title, description, icon }: Omit<Section, "rows">, lines: HTMLElement[]): HTMLElement => {
    const element = document.createElement("section");
    element.className = "settings-card";
    element.dataset.section = id;
    const head = document.createElement("header");
    head.className = "settings-card-head";
    const mark = document.createElement("span");
    mark.className = "settings-icon";
    mark.appendChild(iconSvg(icon));
    const titles = document.createElement("div");
    const heading = document.createElement("h3");
    heading.textContent = title;
    const text = document.createElement("p");
    text.textContent = description;
    titles.append(heading, text);
    head.append(mark, titles);
    element.append(head, ...lines);
    return element;
  };

  const line = (label: string, hint: string | undefined, control: HTMLElement, tag: "label" | "div" = "label"): HTMLElement => {
    const row = document.createElement(tag);
    row.className = "settings-row";
    const text = document.createElement("span");
    text.className = "settings-label";
    text.textContent = label;
    if (hint) {
      const small = document.createElement("small");
      small.textContent = hint;
      text.appendChild(small);
    }
    row.append(text, control);
    return row;
  };

  const render = (): void => {
    const header = document.createElement("header");
    header.className = "settings-hero";
    const eyebrow = document.createElement("div");
    eyebrow.className = "settings-eyebrow";
    const mark = document.createElement("img");
    mark.className = "brand-mark";
    mark.src = "./favicon.svg";
    mark.alt = "";
    mark.width = 22;
    mark.height = 22;
    const eyebrowText = document.createElement("span");
    eyebrowText.textContent = "Slate · workspace";
    eyebrow.append(mark, eyebrowText);
    const title = document.createElement("h2");
    title.textContent = "Workspace settings";
    const intro = document.createElement("p");
    intro.textContent = "Defaults for this browser. Project-specific choices such as the framework live on each project card.";
    header.append(eyebrow, title, intro);

    const grid = document.createElement("div");
    grid.className = "settings-grid";
    const open = sources.project?.() ?? null;
    const general = sources.look?.();
    const what = "Shows buttons, fields and other components the way this UI library draws them. The designs keep their own values.";
    if (open) {
      const lines = [line("Component look", what, lookSelect(open.look, open.setLook, "As in all designs"))];
      if (open.gitRow) lines.push(line("Git repository", "Pushes the saved versions to GitHub, GitLab, Bitbucket or any other git server.", open.gitRow(), "div"));
      grid.appendChild(card({ id: "project", title: `Project ${open.name}`, description: "Kept with the project, for everyone who opens it.", icon: ICONS.files }, lines));
    }
    for (const entry of PAGE) {
      const lines = entry.rows.map((row) => line(row.label, row.hint, controlFor(row)));
      if (entry.id === "canvas" && general) {
        const select = lookSelect(general.value, (look) => look && general.set(look), null);
        lines.push(line("Component look", open ? "For designs whose project has no look of its own." : what, select));
      }
      grid.appendChild(card(entry, lines));
    }
    const agents = sources.agents?.();
    if (agents) {
      const status = document.createElement("span");
      status.className = "settings-value";
      status.textContent = agents.t3 ? "Found" : "Not installed";
      const copies = mcpSetups(agents).map(({ label, hint, what, text }) => {
        const copy = document.createElement("button");
        copy.type = "button";
        copy.className = "ghost-btn small";
        copy.textContent = `Copy ${what.toLowerCase()}`;
        copy.addEventListener("click", () => sources.copy?.(text, what));
        return line(`MCP for ${label}`, hint, copy);
      });
      grid.appendChild(card({ id: "agents", title: "Coding agents", description: "Agents that work on designs from outside the editor.", icon: ICONS.code }, [line("T3 Code", "Its agents can work on a design of a project: choose T3 Code in the agent panel.", status), ...copies]));
    }
    const opener = (text: string, open: () => void): HTMLElement => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "ghost-btn small";
      button.textContent = text;
      button.addEventListener("click", open);
      return button;
    };
    if (sources.openRequirements) {
      const requirements = line("Epics, stories and requirements", "Connect your site and see which of them the design covers.", opener("Open requirements", sources.openRequirements));
      grid.appendChild(card({ id: "requirements", title: "Jira and Confluence", description: "What the screens are built for.", icon: ICONS.files }, [requirements]));
    }

    const install = sources.install?.();
    if (install) grid.appendChild(card({ id: "app", title: "Slate as an app", description: "Its own window and icon.", icon: ICONS.app }, [line("Install", "Opens .slate files, and starts without a network.", opener("Install", install))]));

    const help = document.createElement("section");
    help.className = "settings-card settings-card-help";
    help.dataset.section = "resources";
    const helpHead = document.createElement("header");
    helpHead.className = "settings-card-head";
    const helpIcon = document.createElement("span");
    helpIcon.className = "settings-icon";
    helpIcon.appendChild(iconSvg(ICONS.help));
    const helpTitles = document.createElement("div");
    const helpTitle = document.createElement("h3");
    helpTitle.textContent = "Documentation and resources";
    const helpDescription = document.createElement("p");
    helpDescription.textContent = "Guides for every feature, what changed recently and the full shortcut list.";
    helpTitles.append(helpTitle, helpDescription);
    helpHead.append(helpIcon, helpTitles);
    help.appendChild(helpHead);
    const linkGrid = document.createElement("div");
    linkGrid.className = "settings-links";
    const addLink = (id: string, label: string, hint: string, glyph: string, run?: () => void): void => {
      if (!run) return;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "settings-link";
      button.dataset.link = id;
      const mark = document.createElement("span");
      mark.className = "settings-link-icon";
      mark.appendChild(iconSvg(glyph));
      const copy = document.createElement("span");
      const name = document.createElement("strong");
      name.textContent = label;
      const small = document.createElement("small");
      small.textContent = hint;
      copy.append(name, small);
      const arrow = document.createElement("span");
      arrow.className = "settings-link-arrow";
      arrow.textContent = "›";
      button.append(mark, copy, arrow);
      button.addEventListener("click", run);
      linkGrid.appendChild(button);
    };
    addLink("docs", "Documentation", "All guides in the Docs view", '<path d="M3 2.5h6l4 4v7H3z"/><path d="M9 2.5v4h4M5.5 8.5h5M5.5 11h3.5"/>', sources.links?.docs);
    addLink("changelog", "Changelog", "What changed and when", '<path d="M8 3.5v9M3.5 8h9"/><circle cx="8" cy="8" r="5.5"/>', sources.links?.changelog);
    addLink("shortcuts", "Keyboard shortcuts", "Every key in one table", ICONS.keyboard, sources.links?.shortcuts);
    addLink("theme", "Theme and screens", "Colors, dark mode, preview sizes and screens from code", '<circle cx="8" cy="8" r="5.5"/><path d="M8 2.5v11M8 8l3.8-3.8"/>', sources.links?.theme);
    if (linkGrid.childElementCount > 0) help.appendChild(linkGrid);
    grid.appendChild(help);
    if (linkGrid.childElementCount === 0) help.remove();

    const footer = document.createElement("footer");
    footer.className = "settings-footer";
    const note = document.createElement("span");
    note.className = "settings-saved";
    note.textContent = "Changes are saved automatically in this browser.";
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "ghost-btn";
    reset.textContent = "Reset all settings";
    reset.addEventListener("click", () => {
      change({ ...DEFAULT_SETTINGS });
      render();
    });
    footer.append(note, reset);
    container.replaceChildren(header, grid, footer);
  };
  return {
    render,
    renderCode: (target) => target.replaceChildren(...CODE_ROWS.map((row) => line(row.label, row.hint, controlFor(row)))),
  };
}
