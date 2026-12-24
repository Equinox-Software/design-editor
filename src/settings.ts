// The editor's own settings, kept in the browser. Themes and preview sizes are
// not settings: they belong to the look of the page (theme.ts, preview.ts).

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
  checkFile: true,
  codeLanguage: "de",
  codeScreen: "390x844",
};

const LIMITS: Partial<Record<keyof Settings, [min: number, max: number]>> = { snapDistance: [1, 40], nudge: [1, 100], bigNudge: [1, 500] };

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

const PAGE: Array<{ title: string; rows: Row[] }> = [
  {
    title: "Canvas",
    rows: [
      { label: "Snap to centers", hint: "While moving and resizing. Hold Alt to place freely.", control: { kind: "switch", key: "snapCenters" } },
      { label: "Snap to edges", hint: "Edges of the frame and of the layers beside it.", control: { kind: "switch", key: "snapEdges" } },
      { label: "Snap distance", control: { kind: "number", key: "snapDistance", unit: "px" } },
      { label: "Dot grid", control: { kind: "switch", key: "showGrid" } },
      { label: "Link labels", hint: "Shows on linked layers which screen they lead to.", control: { kind: "switch", key: "showLinks" } },
    ],
  },
  {
    title: "Keyboard",
    rows: [
      { label: "Arrow keys move by", control: { kind: "number", key: "nudge", unit: "px" } },
      { label: "With Shift", control: { kind: "number", key: "bigNudge", unit: "px" } },
    ],
  },
  {
    title: "Project files",
    rows: [
      { label: "Save automatically", hint: "Saves a design of a project shortly after each change. Every save is a version you can go back to.", control: { kind: "switch", key: "autoSave" } },
      { label: "Notice changes by others", hint: "Looks for a newer version of the open file when you come back to this window.", control: { kind: "switch", key: "checkFile" } },
    ],
  },
  {
    title: "Screens from code",
    rows: [
      { label: "Texts in", hint: "Used when the codebase has this language, else its default texts.", control: { kind: "choice", key: "codeLanguage", options: [{ id: "de", label: "German" }, { id: "en", label: "English" }, { id: "fr", label: "French" }, { id: "nl", label: "Dutch" }] } },
      { label: "Drawn for", hint: "App pages adapt to this size. Forms keep their own width.", control: { kind: "choice", key: "codeScreen", options: CODE_SCREENS } },
    ],
  },
];

export interface SettingsView {
  render(): void;
}

export function createSettingsView(container: HTMLElement, read: () => Settings, change: (settings: Settings) => void): SettingsView {
  const set = (values: Partial<Settings>): void => change(readSettings({ ...read(), ...values }));

  const controlFor = ({ label, control }: Row): HTMLElement => {
    const value = read()[control.key];
    if (control.kind === "choice") {
      const select = document.createElement("select");
      select.append(...control.options.map((option) => new Option(option.label, option.id, false, option.id === value)));
      select.addEventListener("change", () => set({ [control.key]: select.value }));
      return select;
    }
    const input = document.createElement("input");
    input.type = control.kind === "switch" ? "checkbox" : "number";
    if (control.kind === "switch") {
      input.className = "switch";
      input.setAttribute("role", "switch");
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

  const render = (): void => {
    const groups = PAGE.map(({ title, rows }) => {
      const group = document.createElement("section");
      group.className = "settings-section";
      const heading = document.createElement("h3");
      heading.textContent = title;
      group.appendChild(heading);
      for (const row of rows) {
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
        group.appendChild(line);
      }
      return group;
    });
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "ghost-btn";
    reset.textContent = "Reset all settings";
    reset.addEventListener("click", () => {
      change({ ...DEFAULT_SETTINGS });
      render();
    });
    container.replaceChildren(...groups, reset);
  };
  return { render };
}
