// The settings page and what it changes across the app.

import { setDevices } from "../../core/design/devices.ts";
import type { Look } from "../../core/components/looks.ts";
import type { Editor } from "../../core/editing/state.ts";
import { agentInfo, type AgentInfo } from "../../api/agents.ts";
import { createDeviceList } from "../../features/settings/device-settings.ts";
import { createFontControl } from "../../features/settings/font-settings.ts";
import type { AtlassianSettings, ProjectSettings, SettingsLinks, ThemeSettings } from "../../features/settings/settings-sections.ts";
import type { UpdateSettings } from "../../features/settings/update-settings.ts";
import { createSettingsView, type SettingsView } from "../../features/settings/settings-view.ts";
import { installer, watchInstall } from "../../platform/app-shell.ts";
import { createLanguageSelect } from "../base/i18n.ts";
import { copyText } from "../files/downloads.ts";
import type { Looks } from "../settings/look.ts";
import { $ } from "../base/page.ts";
import type { Preferences } from "../settings/preferences.ts";
import { browserLocal } from "../base/storage.ts";
import { toast } from "../base/toast.ts";
import type { Views } from "../shell/views.ts";

export interface SettingsPanelHooks {
  links(): SettingsLinks;
  theme(): ThemeSettings;
  /** Saves the look of a project. */
  setProjectLook(project: string, look: Look | null): void;
  frameworkSelect(project: string): HTMLElement;
  gitRow(project: string): HTMLElement;
  atlassian(): AtlassianSettings;
  updates(): UpdateSettings | null;
  /** Texts have another width now. */
  fontChanged(): void;
  devicesChanged(): void;
}

export function createSettingsPanel(editor: Editor, views: Views, preferences: Preferences, looks: Looks, hooks: SettingsPanelHooks): SettingsView {
  const panel = $("#settings-panel");
  const closeButton = $<HTMLButtonElement>("#settings-close");
  let agents: AgentInfo | null = null;

  const project = (): ProjectSettings | null => {
    const name = editor.file?.project;
    return name
      ? {
          name,
          look: looks.ofProject(),
          setLook: (look) => hooks.setProjectLook(name, look),
          frameworkSelect: () => hooks.frameworkSelect(name),
          gitRow: () => hooks.gitRow(name),
        }
      : null;
  };

  const view = createSettingsView($("#settings-body"), preferences.get, preferences.change, {
    project,
    look: () => ({ value: looks.general(), set: looks.setGeneral }),
    links: hooks.links,
    theme: hooks.theme,
    agents: () => agents,
    copy: copyText,
    install: installer,
    font: () => createFontControl(hooks.fontChanged, toast),
    devices: () =>
      createDeviceList((list) => {
        setDevices(browserLocal, list);
        hooks.devicesChanged();
      }),
    atlassian: hooks.atlassian,
    updates: hooks.updates,
    language: () => createLanguageSelect(),
  });

  void agentInfo().then((found) => {
    agents = found;
    view.render();
  });
  watchInstall(() => view.render());

  const close = (): void => views.open("canvas");
  closeButton.addEventListener("click", close);
  $<HTMLButtonElement>("#docs-back").addEventListener("click", () => views.open("settings"));
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  });
  views.add({
    id: "settings",
    panel,
    show() {
      view.render();
      view.focus();
    },
  });

  return view;
}
