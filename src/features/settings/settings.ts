// The editor's own settings, kept in the browser. Themes are not settings: they
// belong to the look of the page (theme.ts). Devices have a list of their own (devices.ts).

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
  /** Looks for newer versions of a page opened from disk. */
  checkUpdates: boolean;
  /** Git repository and branch of newer versions; empty for the ones the page was built with. */
  updateUrl: string;
  updateBranch: string;
  /** Where the browser saves downloads; empty when Slate knows it. */
  downloadFolder: string;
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
  checkUpdates: true,
  updateUrl: "",
  updateBranch: "",
  downloadFolder: "",
};

export const LIMITS: Partial<Record<keyof Settings, [min: number, max: number]>> = {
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

export type BooleanKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];
export type NumberKey = { [K in keyof Settings]: Settings[K] extends number ? K : never }[keyof Settings];
