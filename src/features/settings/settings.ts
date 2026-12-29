// The editor's own settings, kept in the browser. Themes are not settings: they
// belong to the look of the page (theme.ts). Devices have a list of their own (devices.ts).

import type { AgentInfo } from "../../api/agents.ts";
import type { Look } from "../../core/looks.ts";
import { lookSelect } from "../../ui/look-select.ts";
import { brandMarkSrc } from "../../ui/brand.ts";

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
  /** Seconds from the first unsaved change to the automatic save. */
  autoSaveInterval: number;
  /** Tells through the system when an agent is done while the window is not looked at. */
  notifyAgent: boolean;
  checkFile: boolean;
  codeLanguage: string;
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
  autoSaveInterval: 30,
  notifyAgent: false,
  checkFile: true,
  codeLanguage: "de",
};

const LIMITS: Partial<Record<keyof Settings, [min: number, max: number]>> = {
  snapDistance: [1, 40],
  nudge: [1, 100],
  bigNudge: [1, 500],
  autoSaveInterval: [1, 3600],
};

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
  return result;
}

const KEY = "slate.settings";

export function loadSettings(storage: Pick<Storage, "getItem"> | null): Settings {
  try {
    return readSettings(JSON.parse(storage?.getItem(KEY) ?? "null"));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(storage: Pick<Storage, "setItem"> | null, settings: Settings): void {
  const changed = Object.entries(settings).filter(([key, value]) => value !== DEFAULT_SETTINGS[key as keyof Settings]);
  try {
    storage?.setItem(KEY, JSON.stringify(Object.fromEntries(changed)));
  } catch {
    // Storage may be full or unavailable (for example from a local file).
  }
}

// ------------------------------------------------------------ the page

type BooleanKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];
type NumberKey = { [K in keyof Settings]: Settings[K] extends number ? K : never }[keyof Settings];

interface Row {
  label: string;
  hint?: string;
  /** The switch without which the row has no effect. */
  needs?: BooleanKey;
  control:
    | { kind: "switch"; key: BooleanKey }
    | { kind: "number"; key: NumberKey; unit: string }
    | { kind: "choice"; key: "codeLanguage"; options: Array<{ id: string; label: string }> };
}

type SectionGroup = "Editor" | "Projects" | "Appearance" | "Help";

interface Section {
  id: string;
  group: SectionGroup;
  title: string;
  description: string;
  /** Inline SVG body, 16 x 16. */
  icon: string;
  rows: Row[];
  /** What a section shows besides its rows. */
  content?: (sources: SettingsSources) => HTMLElement[];
}

const ICONS = {
  canvas: '<rect x="2.5" y="3.5" width="11" height="9" rx="1.5"/><path d="M5.5 6.5h5M5.5 9.5h3"/>',
  keyboard: '<rect x="2" y="4.5" width="12" height="7" rx="1.5"/><path d="M4.3 7h.1M6.4 7h.1M8.5 7h.1M10.6 7h.1M5 9.4h6"/>',
  files: '<path d="M3 2.5h6l4 4v7H3z"/><path d="M9 2.5v4h4"/>',
  code: '<path d="M5.5 5.5L2.5 8l3 2.5M10.5 5.5l3 2.5-3 2.5M9 3.5l-2 9"/>',
  devices: '<rect x="2" y="3.5" width="8.5" height="6.5" rx="1"/><path d="M4.5 12.5h3.5"/><rect x="11.5" y="6" width="3" height="6.5" rx=".8"/>',
  font: '<path d="M4 13 8 3l4 10M5.4 9.5h5.2"/>',
  bell: '<path d="M4 7a4 4 0 0 1 8 0c0 3 1.2 4 1.2 4H2.8S4 10 4 7zM6.7 13.3a1.5 1.5 0 0 0 2.6 0"/>',
  app: '<path d="M8 2.5v7.5M4.8 7 8 10.2 11.2 7M3 13.3h10"/>',
  appearance: '<circle cx="8" cy="8" r="5.5"/><path d="M8 2.5v11M8 8l3.8-3.8"/>',
  tour: '<path d="M8 1.7l1.9 4.4 4.4 1.9-4.4 1.9L8 14.3l-1.9-4.4L1.7 8l4.4-1.9z"/>',
  changelog: '<path d="M8 3.5v9M3.5 8h9"/><circle cx="8" cy="8" r="5.5"/>',
  help: '<circle cx="8" cy="8" r="5.5"/><path d="M6.3 6.3a1.8 1.8 0 1 1 2.7 1.5c-.6.4-1 .8-1 1.7M8 11.4h.1"/>',
} as const;

const GROUPS: SectionGroup[] = ["Editor", "Projects", "Appearance", "Help"];

const LOOK_HINT = "Shows buttons, fields and other components the way this UI library draws them. The designs keep their own values.";

const PAGE: Section[] = [
  {
    id: "canvas",
    group: "Editor",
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
    content: ({ look, project }) => {
      const general = look?.();
      if (!general) return [];
      const select = lookSelect(general.value, (chosen) => chosen && general.set(chosen), null);
      return [line("Component look", project?.() ? "For designs whose project has no look of its own." : LOOK_HINT, select)];
    },
  },
  {
    id: "keyboard",
    group: "Editor",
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
    group: "Editor",
    title: "Notifications",
    description: "What you hear about while you look at something else.",
    icon: ICONS.bell,
    rows: [
      { label: "When an agent is done", hint: "Shows a system notification. Works with threads in T3 Code.", control: { kind: "switch", key: "notifyAgent" } },
    ],
  },
  {
    id: "files",
    group: "Projects",
    title: "Project files",
    description: "Saving designs back to their project and noticing other versions.",
    icon: ICONS.files,
    rows: [
      {
        label: "Save automatically",
        hint: "For designs that belong to a project. Every save is a version you can go back to. Ctrl+S saves at any time.",
        control: { kind: "switch", key: "autoSave" },
      },
      {
        label: "Autosave interval",
        hint: "Saves this often while there are unsaved changes.",
        needs: "autoSave",
        control: { kind: "number", key: "autoSaveInterval", unit: "s" },
      },
      {
        label: "Notice changes by others",
        hint: "Looks for a newer version of the open file when you come back to this window.",
        control: { kind: "switch", key: "checkFile" },
      },
    ],
  },
  {
    id: "appearance",
    group: "Appearance",
    title: "Theme and screens",
    description: "Light, dark and company themes, the preview and screens from code.",
    icon: ICONS.appearance,
    rows: [],
    content: ({ links }) =>
      linkList(true, [["theme", "Theme and screens", "Colors, dark mode, preview sizes and screens from code", ICONS.appearance, links?.theme]]),
  },
  {
    id: "resources",
    group: "Help",
    title: "Documentation and shortcuts",
    description: "Guides for every feature, what changed recently and the full shortcut list.",
    icon: ICONS.help,
    rows: [],
    content: ({ links }) =>
      linkList(false, [
        ["docs", "Documentation", "All guides in the Docs view", ICONS.files, links?.docs],
        ["tour", "Welcome tour", "A short tour of the canvas, layers and inspector", ICONS.tour, links?.tour],
        ["changelog", "Changelog", "What changed and when", ICONS.changelog, links?.changelog],
        ["shortcuts", "Keyboard shortcuts", "Every key in one table", ICONS.keyboard, links?.shortcuts],
      ]),
  },
];

const CODE_ROWS: Row[] = [
  {
    label: "Texts in",
    hint: "Used when the codebase has this language, else its default texts. Pages are drawn for the device picked under Preview.",
    control: {
      kind: "choice",
      key: "codeLanguage",
      options: [
        { id: "de", label: "German" },
        { id: "en", label: "English" },
        { id: "fr", label: "French" },
        { id: "nl", label: "Dutch" },
      ],
    },
  },
];

export interface SettingsLinks {
  docs(): void;
  changelog(): void;
  shortcuts?(): void;
  theme?(): void;
  tour?(): void;
}

/** The project of the open design, whose own settings come first on the page. */
export interface ProjectSettings {
  name: string;
  look: Look | null;
  setLook(look: Look | null): void;
  /** Chooses the framework, and with it which components there are. */
  frameworkSelect?: () => HTMLElement;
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
  /** Elements with settings of their own. */
  devices?: () => HTMLElement;
  font?: () => HTMLElement;
  /** Installs the editor as an app; null when the browser does not offer it. */
  install?: () => (() => void) | null;
}

/** Ways to give a coding agent the MCP server of the editor. */
function mcpSetups({ mcp }: AgentInfo): Array<{ label: string; hint: string; what: string; text: string }> {
  const server = { command: mcp.command, args: mcp.args };
  const quoted = [mcp.command, ...mcp.args].map((part) => (/[\s\\]/.test(part) ? `"${part}"` : part)).join(" ");
  return [
    { label: "Claude Code", hint: "A command to run once in a terminal.", what: "Command", text: `claude mcp add --scope user slate-layout -- ${quoted}` },
    {
      label: "T3 Code",
      hint: "A message for any thread; its agent sets the server up for all agents.",
      what: "Message",
      text: `Add this MCP server for the agents of T3 Code, under the name "slate-layout":\n\n${JSON.stringify(server, null, 2)}`,
    },
    {
      label: "other agents",
      hint: "The entry most MCP settings files expect.",
      what: "Settings",
      text: JSON.stringify({ mcpServers: { "slate-layout": server } }, null, 2),
    },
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

function line(label: string, hint: string | undefined, control: HTMLElement, tag: "label" | "div" = "label"): HTMLElement {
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
}

function smallButton(text: string, run: () => void): HTMLElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "ghost-btn small";
  button.textContent = text;
  button.addEventListener("click", run);
  return button;
}

type LinkEntry = [id: string, label: string, hint: string, glyph: string, run: (() => void) | undefined];

function linkButton([id, label, hint, glyph, run]: LinkEntry): HTMLElement {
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
  button.addEventListener("click", run!);
  return button;
}

/** Links to other places, without those that lead nowhere here. */
function linkList(isSingle: boolean, entries: LinkEntry[]): HTMLElement[] {
  const shown = entries.filter(([, , , , run]) => run);
  if (shown.length === 0) return [];
  const grid = document.createElement("div");
  grid.className = `settings-links${isSingle ? " single" : ""}`;
  grid.append(...shown.map(linkButton));
  return [grid];
}

/** Sections that depend on the open design or on what this machine offers. */
function extraSections(sources: SettingsSources): Section[] {
  const { devices, font, openRequirements } = sources;
  const project = sources.project?.();
  const agents = sources.agents?.();
  const install = sources.install?.();
  const found: Section[] = [];
  const add = (section: Omit<Section, "rows">): void => void found.push({ ...section, rows: [] });
  if (project) {
    add({
      id: "project",
      group: "Projects",
      title: `Project ${project.name}`,
      description: "Kept with the project, for everyone who opens it.",
      icon: ICONS.files,
      content: () => {
        const lines = [line("Component look", LOOK_HINT, lookSelect(project.look, project.setLook, "As its framework"))];
        if (project.frameworkSelect)
          lines.unshift(
            line("Framework", "What the app is built with. The Library and the inspector only offer the components it has.", project.frameworkSelect()),
          );
        if (project.gitRow)
          lines.push(line("Git repository", "Pushes the saved versions to GitHub, GitLab, Bitbucket or any other git server.", project.gitRow(), "div"));
        return lines;
      },
    });
  }
  if (openRequirements) {
    add({
      id: "requirements",
      group: "Projects",
      title: "Jira and Confluence",
      description: "What the screens are built for.",
      icon: ICONS.files,
      content: () => [
        line(
          "Epics, stories and requirements",
          "Connect your site and see which of them the design covers.",
          smallButton("Open requirements", openRequirements),
        ),
      ],
    });
  }
  if (agents) {
    add({
      id: "agents",
      group: "Projects",
      title: "Coding agents",
      description: "Agents that work on designs from outside the editor.",
      icon: ICONS.code,
      content: () => {
        const status = document.createElement("span");
        status.className = "settings-value";
        status.textContent = agents.t3 ? "Found" : "Not installed";
        const copies = mcpSetups(agents).map(({ label, hint, what, text }) =>
          line(
            `MCP for ${label}`,
            hint,
            smallButton(`Copy ${what.toLowerCase()}`, () => sources.copy?.(text, what)),
          ),
        );
        return [line("T3 Code", "Its agents can work on a design of a project: choose T3 Code in the agent panel.", status), ...copies];
      },
    });
  }
  if (devices) {
    add({
      id: "devices",
      group: "Appearance",
      title: "Devices",
      description: "The screens this browser designs for.",
      icon: ICONS.devices,
      content: () => [line("Sizes to design for", "For the preview, the checks and screens drawn from code.", devices(), "div")],
    });
  }
  if (font)
    add({
      id: "font",
      group: "Appearance",
      title: "Font",
      description: "The typeface of the editor, of pictures and of PDFs.",
      icon: ICONS.font,
      content: () => [font()],
    });
  if (install) {
    add({
      id: "app",
      group: "Help",
      title: "Slate as an app",
      description: "Its own window and icon.",
      icon: ICONS.app,
      content: () => [line("Install", "Opens .slate files, and starts without a network.", smallButton("Install", install))],
    });
  }
  return found;
}

export function createSettingsView(
  container: HTMLElement,
  read: () => Settings,
  change: (settings: Settings) => void,
  sources: SettingsSources = {},
): SettingsView {
  const set = (values: Partial<Settings>): void => change(readSettings({ ...read(), ...values }));
  let activeId = PAGE[0].id;

  /** Switches off the fields whose setting has no effect right now. */
  const syncNeeds = (): void => {
    for (const field of container.querySelectorAll<HTMLInputElement>("[data-needs]")) field.disabled = !read()[field.dataset.needs as BooleanKey];
  };

  const controlFor = ({ label, control, needs }: Row): HTMLElement => {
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
      input.addEventListener("change", () => {
        set({ [control.key]: input.checked });
        syncNeeds();
      });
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
    if (needs) {
      input.dataset.needs = needs;
      input.disabled = !read()[needs];
    }
    return wrap;
  };

  const render = (focusNav = false): void => {
    const page = [...PAGE, ...extraSections(sources)];
    const entry = page.find((section) => section.id === activeId) ?? PAGE[0];
    const isLinks = entry.id === "appearance" || entry.id === "resources";

    const layout = document.createElement("div");
    layout.className = "settings-layout";

    const sidebar = document.createElement("aside");
    sidebar.className = "settings-sidebar";
    const brand = document.createElement("div");
    brand.className = "settings-brand";
    const mark = document.createElement("img");
    mark.className = "brand-mark";
    mark.src = brandMarkSrc();
    mark.alt = "";
    mark.width = 24;
    mark.height = 24;
    const brandText = document.createElement("div");
    const brandName = document.createElement("strong");
    brandName.textContent = "Slate";
    const brandSub = document.createElement("span");
    brandSub.textContent = "Workspace settings";
    brandText.append(brandName, brandSub);
    brand.append(mark, brandText);

    const nav = document.createElement("nav");
    nav.className = "settings-nav";
    nav.setAttribute("aria-label", "Workspace settings sections");
    const navButtons: HTMLButtonElement[] = [];
    for (const group of GROUPS) {
      const sections = page.filter((section) => section.group === group);
      if (sections.length === 0) continue;
      const groupEl = document.createElement("div");
      groupEl.className = "settings-nav-group";
      const label = document.createElement("span");
      label.className = "settings-nav-group-label";
      label.textContent = group;
      groupEl.appendChild(label);
      for (const section of sections) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "settings-nav-btn";
        button.dataset.target = section.id;
        if (section.id === activeId) button.setAttribute("aria-current", "page");
        const icon = document.createElement("span");
        icon.className = "settings-nav-icon";
        icon.appendChild(iconSvg(section.icon));
        const name = document.createElement("span");
        name.className = "settings-nav-label";
        name.textContent = section.title;
        button.title = section.title;
        if (section.rows.length > 0) {
          const meta = document.createElement("span");
          meta.className = "settings-nav-meta";
          meta.textContent = String(section.rows.length);
          button.append(icon, name, meta);
        } else {
          button.append(icon, name);
        }
        button.addEventListener("click", () => {
          if (activeId === section.id) return;
          activeId = section.id;
          render(true);
        });
        groupEl.appendChild(button);
        navButtons.push(button);
      }
      nav.appendChild(groupEl);
    }
    nav.addEventListener("keydown", (event) => {
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      const index = navButtons.indexOf(document.activeElement as HTMLButtonElement);
      if (index < 0) return;
      event.preventDefault();
      let next = index;
      if (event.key === "ArrowDown") next = (index + 1) % navButtons.length;
      else if (event.key === "ArrowUp") next = (index - 1 + navButtons.length) % navButtons.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = navButtons.length - 1;
      navButtons[next].focus();
    });
    sidebar.append(brand, nav);

    const main = document.createElement("div");
    main.className = "settings-main";
    const header = document.createElement("header");
    header.className = "settings-hero";
    const eyebrow = document.createElement("div");
    eyebrow.className = "settings-eyebrow";
    const eyebrowText = document.createElement("span");
    eyebrowText.textContent = `Workspace · ${entry.group}`;
    eyebrow.appendChild(eyebrowText);
    const headingRow = document.createElement("div");
    headingRow.className = "settings-heading";
    const headingIcon = document.createElement("span");
    headingIcon.className = "settings-icon settings-icon-heading";
    headingIcon.appendChild(iconSvg(entry.icon));
    const headingCopy = document.createElement("div");
    headingCopy.className = "settings-heading-copy";
    const title = document.createElement("h2");
    title.textContent = entry.title;
    const intro = document.createElement("p");
    intro.textContent = entry.description;
    headingCopy.append(title, intro);
    headingRow.append(headingIcon, headingCopy);
    header.append(eyebrow, headingRow);

    const card = document.createElement("section");
    card.className = `settings-card ${isLinks ? "settings-card-single" : "settings-section-card"}`;
    card.dataset.section = entry.id;
    card.append(...entry.rows.map((row) => line(row.label, row.hint, controlFor(row))), ...(entry.content?.(sources) ?? []));

    const footer = document.createElement("footer");
    footer.className = "settings-footer";
    const note = document.createElement("span");
    note.className = "settings-saved";
    note.textContent = "Changes are saved automatically in this browser.";
    const actions = document.createElement("div");
    actions.className = "settings-footer-actions";
    if (entry.rows.length > 0) {
      const resetSection = document.createElement("button");
      resetSection.type = "button";
      resetSection.className = "ghost-btn";
      resetSection.textContent = "Reset this section";
      const current = read();
      resetSection.disabled = entry.rows.every((row) => current[row.control.key] === DEFAULT_SETTINGS[row.control.key]);
      resetSection.addEventListener("click", () => {
        const values: Record<string, unknown> = {};
        for (const row of entry.rows) values[row.control.key] = DEFAULT_SETTINGS[row.control.key];
        change(readSettings({ ...read(), ...values }));
        render();
      });
      actions.appendChild(resetSection);
    }
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "ghost-btn";
    reset.textContent = "Reset all settings";
    reset.addEventListener("click", () => {
      change({ ...DEFAULT_SETTINGS });
      render();
    });
    actions.appendChild(reset);
    footer.append(note, actions);
    main.append(header, card, footer);
    layout.append(sidebar, main);
    container.replaceChildren(layout);
    if (focusNav) nav.querySelector<HTMLButtonElement>(`[data-target="${activeId}"]`)?.focus();
  };
  return {
    render,
    renderCode: (target) => target.replaceChildren(...CODE_ROWS.map((row) => line(row.label, row.hint, controlFor(row)))),
  };
}
