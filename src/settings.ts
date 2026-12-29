// The editor's own settings, kept in the browser. Themes and preview sizes are
// not settings: they belong to the look of the page (theme.ts, preview.ts).

import { brandMarkSrc } from "./brand.ts";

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
  checkFile: true,
  codeLanguage: "de",
  codeScreen: "390x844",
};

const LIMITS: Partial<Record<keyof Settings, [min: number, max: number]>> = {
  snapDistance: [1, 40],
  nudge: [1, 100],
  bigNudge: [1, 500],
  autoSaveInterval: [1, 300],
};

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
  control:
    | { kind: "switch"; key: BooleanKey }
    | { kind: "number"; key: NumberKey; unit: string }
    | { kind: "choice"; key: "codeLanguage" | "codeScreen"; options: Array<{ id: string; label: string }> };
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
}

const ICONS = {
  canvas: '<rect x="2.5" y="3.5" width="11" height="9" rx="1.5"/><path d="M5.5 6.5h5M5.5 9.5h3"/>',
  keyboard: '<rect x="2" y="4.5" width="12" height="7" rx="1.5"/><path d="M4.3 7h.1M6.4 7h.1M8.5 7h.1M10.6 7h.1M5 9.4h6"/>',
  files: '<path d="M3 2.5h6l4 4v7H3z"/><path d="M9 2.5v4h4"/>',
  code: '<path d="M5.5 5.5L2.5 8l3 2.5M10.5 5.5l3 2.5-3 2.5M9 3.5l-2 9"/>',
  appearance: '<circle cx="8" cy="8" r="5.5"/><path d="M8 2.5v11M8 8l3.8-3.8"/>',
  help: '<circle cx="8" cy="8" r="5.5"/><path d="M6.3 6.3a1.8 1.8 0 1 1 2.7 1.5c-.6.4-1 .8-1 1.7M8 11.4h.1"/>',
} as const;

const GROUPS: SectionGroup[] = ["Editor", "Projects", "Appearance", "Help"];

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
    id: "files",
    group: "Projects",
    title: "Project files",
    description: "Saving designs back to their project and noticing other versions.",
    icon: ICONS.files,
    rows: [
      {
        label: "Save automatically",
        hint: "Saves a design of a project after each change. Every save is a version you can go back to.",
        control: { kind: "switch", key: "autoSave" },
      },
      {
        label: "Autosave interval",
        hint: "Seconds to wait after an edit before saving automatically.",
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
    id: "code",
    group: "Projects",
    title: "Screens from code",
    description: "How pages and forms of a connected codebase become screens.",
    icon: ICONS.code,
    rows: [
      {
        label: "Texts in",
        hint: "Used when the codebase has this language, else its default texts.",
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
      {
        label: "Drawn for",
        hint: "App pages adapt to this size. Forms keep their own width.",
        control: { kind: "choice", key: "codeScreen", options: CODE_SCREENS },
      },
    ],
  },
  {
    id: "appearance",
    group: "Appearance",
    title: "Theme and screen sizes",
    description: "Light, dark and company themes, plus the preview viewport picker.",
    icon: ICONS.appearance,
    rows: [],
  },
  {
    id: "resources",
    group: "Help",
    title: "Documentation and shortcuts",
    description: "Guides for every feature, what changed recently and the full shortcut list.",
    icon: ICONS.help,
    rows: [],
  },
];

export interface SettingsLinks {
  docs(): void;
  changelog(): void;
  shortcuts?(): void;
  theme?(): void;
  tour?(): void;
}

export interface SettingsView {
  render(): void;
}

function iconSvg(body: string): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg") as SVGSVGElement;
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = body;
  return svg;
}

export function createSettingsView(container: HTMLElement, read: () => Settings, change: (settings: Settings) => void, links?: SettingsLinks): SettingsView {
  const set = (values: Partial<Settings>): void => change(readSettings({ ...read(), ...values }));
  let activeId = PAGE[0].id;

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

  const rowElement = (row: Row): HTMLElement => {
    const line = document.createElement("label");
    line.className = "settings-row";
    const text = document.createElement("span");
    text.className = "settings-label";
    text.textContent = row.label;
    if (row.hint) {
      const hint = document.createElement("small");
      hint.textContent = row.hint;
      text.appendChild(hint);
    }
    line.append(text, controlFor(row));
    return line;
  };

  const linkButton = (id: string, label: string, hint: string, glyph: string, run?: () => void): HTMLButtonElement | null => {
    if (!run) return null;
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
    return button;
  };

  const render = (focusNav = false): void => {
    const entry = PAGE.find((section) => section.id === activeId) ?? PAGE[0];
    activeId = entry.id;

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
      const sections = PAGE.filter((section) => section.group === group);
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

    let card: HTMLElement;
    if (entry.id === "appearance") {
      card = document.createElement("section");
      card.className = "settings-card settings-card-single";
      card.dataset.section = entry.id;
      const themeButton = linkButton(
        "theme",
        "Theme and screen sizes",
        "Open the theme panel to pick Light, Dark, a company palette and preview viewport sizes.",
        ICONS.appearance,
        links?.theme,
      );
      if (themeButton) {
        const linkGrid = document.createElement("div");
        linkGrid.className = "settings-links single";
        linkGrid.appendChild(themeButton);
        card.appendChild(linkGrid);
      }
    } else if (entry.id === "resources") {
      card = document.createElement("section");
      card.className = "settings-card settings-card-single";
      card.dataset.section = entry.id;
      const linkGrid = document.createElement("div");
      linkGrid.className = "settings-links";
      const linksToAdd = [
        linkButton(
          "tour",
          "Welcome tour",
          "A short tour of the canvas, layers and inspector",
          '<path d="M8 1.7l1.9 4.4 4.4 1.9-4.4 1.9L8 14.3l-1.9-4.4L1.7 8l4.4-1.9z"/>',
          links?.tour,
        ),
        linkButton(
          "docs",
          "Documentation",
          "All guides in the Docs view",
          '<path d="M3 2.5h6l4 4v7H3z"/><path d="M9 2.5v4h4M5.5 8.5h5M5.5 11h3.5"/>',
          links?.docs,
        ),
        linkButton("changelog", "Changelog", "What changed and when", '<path d="M8 3.5v9M3.5 8h9"/><circle cx="8" cy="8" r="5.5"/>', links?.changelog),
        linkButton("shortcuts", "Keyboard shortcuts", "Every key in one table", ICONS.keyboard, links?.shortcuts),
      ];
      for (const link of linksToAdd) if (link) linkGrid.appendChild(link);
      if (linkGrid.childElementCount > 0) card.appendChild(linkGrid);
    } else {
      card = document.createElement("section");
      card.className = "settings-card settings-section-card";
      card.dataset.section = entry.id;
      for (const row of entry.rows) card.appendChild(rowElement(row));
    }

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
  return { render };
}
