// What the settings page offers, section by section.

import type { AgentInfo } from "../../api/agents.ts";
import type { Connection } from "../../api/atlassian.ts";
import type { Look } from "../../core/components/looks.ts";
import type { ThemeMode } from "../../core/product/theme.ts";
import { m } from "../../paraglide/messages.js";
import { SEGMENTS } from "../../ui/classes.ts";
import { button, el } from "../../ui/dom.ts";
import { lookSelect } from "../../ui/look-select.ts";
import { claudeControls } from "./claude-settings.ts";
import { downloadFolderControl, keptPageControl, updateControl, type UpdateSettings, updateSourceControl } from "./update-settings.ts";
import type { BooleanKey, NumberKey } from "./settings.ts";
import { glyphButton, type Glyph } from "../../ui/glyphs.ts";
import { keys, showsShortcuts } from "../../ui/shortcut-label.ts";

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

const element = (label: string, hint: string | undefined, made: HTMLElement, isWide = false): Row => ({
  label,
  hint,
  control: { kind: "element", element: made, isWide },
});

const iconButton = (icon: Glyph, label: string, run: () => void): HTMLElement => glyphButton("btn btn-outline btn-sm", icon, label, label, run);

function themeControl({ mode, set, customize }: ThemeSettings): HTMLElement {
  const box = el("div", "flex items-center flex-wrap justify-end gap-2 [&_.seg_button]:py-1 [&_.seg_button]:px-2.75 [&_.seg_button]:text-sm");
  const modes = el("div", SEGMENTS);
  modes.setAttribute("role", "group");
  modes.setAttribute("aria-label", m.theme());
  const labels: Array<[ThemeMode, string]> = [
    ["light", m.light()],
    ["dark", m.dark()],
    ["custom", m.custom()],
  ];
  for (const [id, label] of labels) {
    const choose = button(id === mode ? "active" : "", label, () => set(id));
    choose.setAttribute("aria-pressed", String(id === mode));
    modes.append(choose);
  }
  box.append(modes, iconButton("pencil", m.settings_theme_customize(), customize));
  return box;
}

function projectSection({ name, look, setLook, frameworkSelect, gitRow }: ProjectSettings): Section {
  const rows = [element(m.settings_look(), m.settings_look_hint(), lookSelect(look, setLook, m.settings_look_as_framework()))];
  if (frameworkSelect) rows.unshift(element(m.settings_framework(), m.settings_framework_hint(), frameworkSelect()));
  if (gitRow) rows.push(element(m.settings_git_repo(), m.settings_git_repo_hint(), gitRow()));
  return { id: "project", title: name, description: m.settings_project_desc(), glyph: "component", cards: [{ rows }] };
}

function generalSection({ language, theme, font, install }: SettingsSources): Section {
  const look: Row[] = [];
  if (language) look.push(element(m.settings_language(), undefined, language()));
  if (theme) look.push(element(m.theme(), m.settings_theme_hint(), themeControl(theme())));
  if (font) look.push(element(m.settings_font_title(), m.settings_font_desc(), font()));
  const system: Row[] = [{ label: m.settings_notify_agent(), hint: m.settings_notify_agent_hint(), control: { kind: "switch", key: "notifyAgent" } }];
  const installApp = install?.();
  if (installApp) system.push(element(m.settings_app_title(), m.settings_app_install_hint(), iconButton("download", m.settings_app_install(), installApp)));
  return {
    id: "general",
    title: m.settings_general_title(),
    glyph: "settings",
    cards: [{ rows: look }, { rows: system }],
  };
}

function canvasSection({ look, project }: SettingsSources): Section {
  const display: Row[] = [
    { label: m.settings_dot_grid(), control: { kind: "switch", key: "showGrid" } },
    { label: m.settings_link_labels(), hint: m.settings_link_labels_hint(), control: { kind: "switch", key: "showLinks" } },
  ];
  const general = look?.();
  if (general) {
    const hint = project?.() ? m.settings_look_hint_project() : m.settings_look_hint();
    display.push(
      element(
        m.settings_look(),
        hint,
        lookSelect(general.value, (chosen) => chosen && general.set(chosen), null),
      ),
    );
  }
  return {
    id: "canvas",
    title: m.settings_canvas_title(),
    glyph: "pointer",
    cards: [
      {
        title: m.settings_snapping(),
        rows: [
          { label: m.settings_snap_centers(), hint: m.settings_snap_centers_hint(), control: { kind: "switch", key: "snapCenters" } },
          { label: m.settings_snap_edges(), hint: m.settings_snap_edges_hint(), control: { kind: "switch", key: "snapEdges" } },
          { label: m.settings_snap_distance(), needs: ["snapCenters", "snapEdges"], control: { kind: "number", key: "snapDistance", unit: "px" } },
        ],
      },
      { title: m.settings_display(), rows: display },
      {
        title: m.settings_keyboard_title(),
        rows: [
          { label: m.settings_nudge(), control: { kind: "number", key: "nudge", unit: "px" } },
          { label: m.settings_big_nudge(), control: { kind: "number", key: "bigNudge", unit: "px" } },
        ],
      },
    ],
  };
}

function savingSection(): Section {
  return {
    id: "saving",
    title: m.settings_saving_title(),
    glyph: "history",
    cards: [
      {
        rows: [
          {
            label: m.settings_autosave(),
            hint: [m.settings_autosave_hint(), ...(showsShortcuts() ? [m.settings_autosave_key({ key: keys("S") })] : [])].join(" "),
            control: { kind: "switch", key: "autoSave" },
          },
          {
            label: m.settings_autosave_interval(),
            hint: m.settings_autosave_interval_hint(),
            needs: ["autoSave"],
            control: { kind: "number", key: "autoSaveInterval", unit: "s" },
          },
          { label: m.settings_notice_changes(), hint: m.settings_notice_changes_hint(), control: { kind: "switch", key: "checkFile" } },
        ],
      },
    ],
  };
}

const claudeCommand = ({ mcp }: AgentInfo): string =>
  `claude mcp add --scope user slate-layout -- ${[mcp.command, ...mcp.args].map((part) => (/[\s\\]/.test(part) ? `"${part}"` : part)).join(" ")}`;

/** Ways to give another coding agent the MCP server of the editor. */
function mcpSetups({ mcp }: AgentInfo): Array<{ label: string; hint: string; what: string; text: string }> {
  const server = { command: mcp.command, args: mcp.args };
  return [
    {
      label: "T3 Code",
      hint: m.settings_mcp_t3_hint(),
      what: m.settings_copy_message(),
      text: `Add this MCP server for the agents of T3 Code, under the name "slate-layout":\n\n${JSON.stringify(server, null, 2)}`,
    },
    {
      label: m.settings_mcp_other(),
      hint: m.settings_mcp_other_hint(),
      what: m.settings_copy_settings(),
      text: JSON.stringify({ mcpServers: { "slate-layout": server } }, null, 2),
    },
  ];
}

function atlassianControl({ connection, connect, disconnect, openRequirements }: AtlassianSettings): HTMLElement {
  const box = el("div", "flex flex-wrap items-center justify-end gap-y-2 gap-x-2.5 max-sm:justify-start");
  if (connection?.connected) {
    const names = [...(connection.jira === false ? [] : ["Jira"]), ...(connection.confluence === false ? [] : ["Confluence"])].join(", ");
    box.append(
      el(
        "span",
        "on inline-flex items-center gap-1.75 text-muted text-sm before:size-1.75 before:rounded-full before:bg-success",
        m.settings_jira_connected({ site: connection.site ?? "", products: names }),
      ),
      button("btn btn-outline btn-sm", m.settings_open_requirements(), openRequirements),
      iconButton("unlink", m.track_disconnect(), disconnect),
    );
  } else
    box.append(
      el(
        "span",
        "inline-flex items-center gap-1.75 text-muted text-sm before:size-1.75 before:rounded-full before:bg-line-strong [&.on]:before:bg-success",
        m.claude_not_connected(),
      ),
      button("btn btn-primary btn-sm", m.track_connect(), connect),
    );
  return box;
}

function connectionsSection({ atlassian, agents, copy }: SettingsSources): Section | null {
  const cards: Card[] = [];
  const found = agents?.();
  const jira = found && atlassian?.();
  if (jira) cards.push({ rows: [element(m.settings_jira_title(), m.settings_jira_row_hint(), atlassianControl(jira))] });
  if (found) {
    const state = el(
      "span",
      `inline-flex items-center gap-1.75 text-muted text-sm before:size-1.75 before:rounded-full before:bg-line-strong [&.on]:before:bg-success${found.t3 ? " on" : ""}`,
      found.t3 ? m.settings_t3_found() : m.settings_t3_missing(),
    );
    const setups = mcpSetups(found).map(({ label, hint, what, text }) =>
      element(
        m.settings_mcp_for({ label }),
        hint,
        iconButton("copy", what, () => copy?.(text, label)),
      ),
    );
    const claude = claudeControls(() => copy?.(claudeCommand(found), "Claude Code"));
    cards.push({
      title: "Claude Code",
      rows: [element(m.claude_slate(), m.claude_slate_hint(), claude.slate), element(m.claude_atlassian(), m.claude_atlassian_hint(), claude.atlassian)],
    });
    cards.push({ title: m.settings_agents_title(), rows: [element(m.settings_t3(), m.settings_t3_hint(), state), ...setups] });
  }
  if (cards.length === 0) return null;
  return { id: "connections", title: m.settings_connections_title(), glyph: "link", cards };
}

function updatesSection(updates: UpdateSettings): Section {
  const { signedIn, version, kept } = updates;
  const hint = signedIn ? m.update_reminder_hint() : m.update_automatic_hint();
  return {
    id: "updates",
    title: m.update_settings(),
    glyph: "download",
    cards: [
      {
        rows: [
          element(m.update_version(), signedIn ? m.update_signed_in_hint({ version, host: signedIn.host }) : version, updateControl(updates)),
          ...(kept ? [element(m.update_kept(), m.update_kept_hint(), keptPageControl(kept))] : []),
          { label: m.update_automatic(), hint, control: { kind: "switch", key: "checkUpdates" } },
          element(m.update_source(), m.update_source_hint(), updateSourceControl(updates)),
          ...(signedIn ? [element(m.update_folder(), m.update_folder_hint(), downloadFolderControl(signedIn))] : []),
        ],
      },
    ],
  };
}

function helpSection(links: SettingsLinks): Section | null {
  const entries: Array<[id: string, label: string, run: (() => void) | undefined]> = [
    ["docs", m.settings_link_docs(), links.docs],
    ["shortcuts", m.settings_link_shortcuts(), showsShortcuts() ? links.shortcuts : undefined],
    ["tour", m.settings_link_tour(), links.tour],
    ["news", m.whats_new(), links.whatsNew],
    ["changelog", m.settings_link_changelog(), links.changelog],
  ];
  const rows = entries.flatMap(([id, label, run]): Row[] => (run ? [{ label, control: { kind: "link", id, run } }] : []));
  if (rows.length === 0) return null;
  return { id: "help", title: m.settings_group_help(), glyph: "info", cards: [{ rows }] };
}

export function settingsSections(sources: SettingsSources): Section[] {
  const project = sources.project?.();
  const devices = sources.devices?.();
  const updates = sources.updates?.();
  const sections: Array<Section | null> = [
    project ? projectSection(project) : null,
    generalSection(sources),
    canvasSection(sources),
    savingSection(),
    devices
      ? {
          id: "devices",
          title: m.settings_devices_title(),
          description: m.settings_devices_hint(),
          glyph: "devices",
          cards: [{ rows: [element(m.settings_devices_row(), undefined, devices, true)] }],
        }
      : null,
    connectionsSection(sources),
    updates ? updatesSection(updates) : null,
    helpSection(sources.links?.() ?? {}),
  ];
  return sections.flatMap((section) => (section ? [{ ...section, cards: section.cards.filter((card) => card.rows.length > 0) }] : []));
}

/** For screens drawn from code; shown in the theme panel, beside the preview they are drawn for. */
export function codeRow(): Row {
  return {
    label: m.settings_code_language(),
    hint: m.settings_code_language_hint(),
    control: {
      kind: "choice",
      key: "codeLanguage",
      options: [
        { id: "de", label: m.settings_language_de() },
        { id: "en", label: m.settings_language_en() },
        { id: "fr", label: m.language_fr() },
        { id: "nl", label: m.language_nl() },
      ],
    },
  };
}
