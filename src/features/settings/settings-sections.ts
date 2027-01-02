// What the settings page offers, section by section.

import type { ThemeMode } from "../../core/product/theme.ts";
import { m } from "../../paraglide/messages.js";
import { el } from "../../ui/dom.ts";
import { type Glyph, glyphButton } from "../../ui/glyphs.ts";
import { lookSelect } from "../../ui/look-select.ts";
import { type Segment, segments } from "../../ui/segments.ts";
import { keys, showsShortcuts } from "../../ui/shortcut-label.ts";
import { connectionsSection } from "./connection-settings.ts";
import {
  elementRow,
  numberRow,
  type ProjectSettings,
  type Row,
  type Section,
  type SettingsLinks,
  type SettingsSources,
  switchRow,
  type ThemeSettings,
} from "./settings-model.ts";
import {
  dailyUpdateControl,
  dailyUpdateHint,
  downloadFolderControl,
  keptPageControl,
  updateControl,
  type UpdateSettings,
  updateSourceControl,
} from "./update-settings.ts";

const iconButton = (icon: Glyph, label: string, run: () => void): HTMLElement => glyphButton("btn btn-outline btn-sm", icon, label, label, run);

function themeControl({ mode, set, customize }: ThemeSettings): HTMLElement {
  const modes: Array<Segment<ThemeMode>> = [
    { id: "light", label: m.light() },
    { id: "dark", label: m.dark() },
    { id: "custom", label: m.custom() },
  ];
  const box = el("div", "flex items-center flex-wrap justify-end gap-2 [&_.seg_button]:py-1 [&_.seg_button]:px-2.75 [&_.seg_button]:text-sm");
  box.append(segments(m.theme(), modes, mode, set).element, iconButton("pencil", m.settings_theme_customize(), customize));
  return box;
}

function projectSection({ name, look, setLook, frameworkSelect, gitRow }: ProjectSettings): Section {
  const rows = [elementRow(m.settings_look(), m.settings_look_hint(), lookSelect(look, setLook, m.settings_look_as_framework()))];
  if (frameworkSelect) rows.unshift(elementRow(m.settings_framework(), m.settings_framework_hint(), frameworkSelect()));
  if (gitRow) rows.push(elementRow(m.settings_git_repo(), m.settings_git_repo_hint(), gitRow()));
  return { id: "project", title: name, description: m.settings_project_desc(), glyph: "component", cards: [{ rows }] };
}

function generalSection({ language, theme, font, install }: SettingsSources): Section {
  const look: Row[] = [];
  if (language) look.push(elementRow(m.settings_language(), undefined, language()));
  if (theme) look.push(elementRow(m.theme(), m.settings_theme_hint(), themeControl(theme())));
  if (font) look.push(elementRow(m.settings_font_title(), m.settings_font_desc(), font()));
  const system: Row[] = [switchRow("notifyAgent", m.settings_notify_agent(), m.settings_notify_agent_hint())];
  const installApp = install?.();
  if (installApp) system.push(elementRow(m.settings_app_title(), m.settings_app_install_hint(), iconButton("download", m.settings_app_install(), installApp)));
  return {
    id: "general",
    title: m.settings_general_title(),
    glyph: "settings",
    cards: [{ rows: look }, { rows: system }],
  };
}

function canvasSection({ look, project }: SettingsSources): Section {
  const display: Row[] = [switchRow("showGrid", m.settings_dot_grid()), switchRow("showLinks", m.settings_link_labels(), m.settings_link_labels_hint())];
  const general = look?.();
  if (general) {
    const hint = project?.() ? m.settings_look_hint_project() : m.settings_look_hint();
    display.push(
      elementRow(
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
          switchRow("snapCenters", m.settings_snap_centers(), m.settings_snap_centers_hint()),
          switchRow("snapEdges", m.settings_snap_edges(), m.settings_snap_edges_hint()),
          numberRow("snapDistance", "px", m.settings_snap_distance(), undefined, ["snapCenters", "snapEdges"]),
        ],
      },
      { title: m.settings_display(), rows: display },
      {
        title: m.settings_keyboard_title(),
        rows: [numberRow("nudge", "px", m.settings_nudge()), numberRow("bigNudge", "px", m.settings_big_nudge())],
      },
    ],
  };
}

function savingSection(): Section {
  const autosaveHint = [m.settings_autosave_hint(), ...(showsShortcuts() ? [m.settings_autosave_key({ key: keys("S") })] : [])].join(" ");
  return {
    id: "saving",
    title: m.settings_saving_title(),
    glyph: "history",
    cards: [
      {
        rows: [
          switchRow("autoSave", m.settings_autosave(), autosaveHint),
          numberRow("autoSaveInterval", "s", m.settings_autosave_interval(), m.settings_autosave_interval_hint(), ["autoSave"]),
          switchRow("checkFile", m.settings_notice_changes(), m.settings_notice_changes_hint()),
        ],
      },
    ],
  };
}

function devicesSection(devices: HTMLElement): Section {
  return {
    id: "devices",
    title: m.settings_devices_title(),
    description: m.settings_devices_hint(),
    glyph: "devices",
    cards: [{ rows: [elementRow(m.settings_devices_row(), undefined, devices, true)] }],
  };
}

function updatesSection(updates: UpdateSettings): Section {
  const { signedIn, version, kept } = updates;
  const needsBrowser = signedIn !== null && !signedIn.helper?.hasLink;
  const hint = signedIn ? m.update_reminder_hint() : m.update_automatic_hint();
  return {
    id: "updates",
    title: m.update_settings(),
    glyph: "download",
    cards: [
      {
        rows: [
          elementRow(m.update_version(), needsBrowser ? m.update_signed_in_hint({ version, host: signedIn.host }) : version, updateControl(updates)),
          ...(kept ? [elementRow(m.update_kept(), m.update_kept_hint(), keptPageControl(kept))] : []),
          switchRow("checkUpdates", m.update_automatic(), hint),
          ...(signedIn ? [elementRow(m.update_daily(), dailyUpdateHint(signedIn), dailyUpdateControl(signedIn))] : []),
          elementRow(m.update_source(), m.update_source_hint(), updateSourceControl(updates)),
          ...(needsBrowser ? [elementRow(m.update_folder(), m.update_folder_hint(), downloadFolderControl(signedIn))] : []),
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
    devices ? devicesSection(devices) : null,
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
