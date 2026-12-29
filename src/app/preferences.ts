// The settings of this browser, applied to the editor and the page.

import type { Editor } from "../core/state.ts";
import { loadSettings, saveSettings, type Settings } from "../features/settings/settings.ts";
import { askToNotify } from "../platform/app-shell.ts";
import { $ } from "./page.ts";
import { browserLocal } from "./storage.ts";
import { toast } from "./toast.ts";

export interface Preferences {
  get(): Settings;
  change(next: Settings): void;
}

export interface PreferencesHooks {
  changed(now: Settings, before: Settings): void;
  /** Something other than the settings page changed a setting. */
  changedElsewhere(): void;
}

export function createPreferences(editor: Editor, stage: HTMLElement, hooks: PreferencesHooks): Preferences {
  const notifyButton = $<HTMLButtonElement>("#agent-notify");
  let settings = loadSettings(browserLocal);

  const apply = (next: Settings): void => {
    settings = next;
    Object.assign(editor.snap, { centers: next.snapCenters, edges: next.snapEdges });
    editor.snapDistance = next.snapDistance;
    editor.nudge = { small: next.nudge, big: next.bigNudge };
    notifyButton.setAttribute("aria-pressed", String(next.notifyAgent));
    stage.classList.toggle("no-grid", !next.showGrid);
    stage.classList.toggle("no-links", !next.showLinks);
  };

  const change = (next: Settings): void => {
    const before = settings;
    apply(next);
    saveSettings(browserLocal, next);
    hooks.changed(next, before);
    if (next.notifyAgent && !before.notifyAgent) void requestNotifications();
  };

  const requestNotifications = async (): Promise<void> => {
    if (await askToNotify()) return;
    change({ ...settings, notifyAgent: false });
    hooks.changedElsewhere();
    toast("This browser does not allow notifications of this page", "warning");
  };

  notifyButton.addEventListener("click", () => {
    change({ ...settings, notifyAgent: !settings.notifyAgent });
    hooks.changedElsewhere();
  });
  apply(settings);

  return { get: () => settings, change };
}
