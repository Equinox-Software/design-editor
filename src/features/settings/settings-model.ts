// How the settings page is described: sections of cards with rows, and where their values come from.

import type { AgentInfo } from "../../api/agents.ts";
import type { Connection } from "../../api/atlassian.ts";
import type { Look } from "../../core/components/looks.ts";
import type { ThemeMode } from "../../core/product/theme.ts";
import type { Glyph } from "../../ui/glyphs.ts";
import type { BooleanKey, NumberKey } from "./settings.ts";
import type { UpdateSettings } from "./update-settings.ts";

export type Control =
  | { kind: "switch"; key: BooleanKey }
  | { kind: "number"; key: NumberKey; unit: string }
  | { kind: "choice"; key: "codeLanguage"; options: Array<{ id: string; label: string }> }
  /** Something with a state of its own; `isWide` puts it below its label. */
  | { kind: "element"; element: HTMLElement; isWide?: boolean }
  | { kind: "link"; id: string; run: () => void };

export interface Row {
  label: string;
  hint?: string;
  /** Has no effect unless one of these switches is on. */
  needs?: BooleanKey[];
  control: Control;
}

export interface Card {
  title?: string;
  rows: Row[];
}

export interface Section {
  id: string;
  title: string;
  description?: string;
  glyph: Glyph;
  cards: Card[];
}

export interface SettingsLinks {
  docs?(): void;
  changelog?(): void;
  shortcuts?(): void;
  tour?(): void;
  whatsNew?(): void;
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

export interface ThemeSettings {
  mode: ThemeMode;
  set(mode: ThemeMode): void;
  /** Opens the colors of the theme beside the canvas. */
  customize(): void;
}

export interface AtlassianSettings {
  /** Null until it is known, and on a page that is hosted elsewhere. */
  connection: Connection | null;
  connect(): void;
  disconnect(): void;
  openRequirements(): void;
}

export interface SettingsSources {
  project?: () => ProjectSettings | null;
  look?: () => GeneralLook;
  theme?: () => ThemeSettings;
  links?: () => SettingsLinks;
  /** Coding agents this machine offers; null when the page is hosted elsewhere. */
  agents?: () => AgentInfo | null;
  copy?: (text: string, what: string) => void;
  atlassian?: () => AtlassianSettings;
  /** Null for a page that does not update itself. */
  updates?: () => UpdateSettings | null;
  /** Elements with settings of their own. */
  devices?: () => HTMLElement;
  font?: () => HTMLElement;
  /** Installs the editor as an app; null when the browser does not offer it. */
  install?: () => (() => void) | null;
  /** Element that picks the interface language. */
  language?: () => HTMLElement;
}

/** A row for something with a state of its own. */
export const elementRow = (label: string, hint: string | undefined, element: HTMLElement, isWide = false): Row => ({
  label,
  hint,
  control: { kind: "element", element, isWide },
});

export const switchRow = (key: BooleanKey, label: string, hint?: string): Row => ({ label, hint, control: { kind: "switch", key } });

export const numberRow = (key: NumberKey, unit: string, label: string, hint?: string, needs?: BooleanKey[]): Row => ({
  label,
  hint,
  needs,
  control: { kind: "number", key, unit },
});
