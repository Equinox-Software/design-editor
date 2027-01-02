// The view of the requirements, and its connection to Jira and Confluence.

import { agentInfo } from "../../api/agents.ts";
import type { Connection } from "../../api/atlassian.ts";
import type { Editor } from "../../core/editing/state.ts";
import type { AtlassianSettings } from "../../features/settings/settings-model.ts";
import { createTrackingView, type TrackingHooks } from "../../features/tracking/tracking-view.ts";
import { $, containsFocus } from "../base/page.ts";
import { toast } from "../base/toast.ts";
import type { Views } from "../shell/views.ts";

export interface TrackingPanel {
  projectOpened(): void;
  /** The connection, as the settings show it. */
  settings(): AtlassianSettings;
}

export interface TrackingPanelHooks extends Omit<TrackingHooks, "toast" | "connectionChanged"> {
  connectionChanged(): void;
}

export function createTrackingPanel(editor: Editor, views: Views, hooks: TrackingPanelHooks): TrackingPanel {
  const panel = $("#requirements-panel");
  /** Null until it is known. */
  let connection: Connection | null = null;
  const tracking = createTrackingView(editor, $("#requirements-body"), {
    ...hooks,
    toast,
    connectionChanged(found) {
      const isNew = JSON.stringify(found) !== JSON.stringify(connection);
      connection = found;
      if (isNew) hooks.connectionChanged();
    },
  });
  void agentInfo().then((found) => found && tracking.learnConnection());

  const isBeingFilledIn = (): boolean => document.activeElement instanceof HTMLInputElement && containsFocus(panel);
  views.add({
    id: "requirements",
    panel,
    show: () => tracking.show(),
    render: () => {
      if (!isBeingFilledIn()) tracking.render();
    },
  });

  return {
    projectOpened: () => tracking.projectOpened(),
    settings: () => ({
      connection,
      connect: () => tracking.connect(),
      disconnect: () => void tracking.disconnect(),
      openRequirements: () => views.open("requirements"),
    }),
  };
}
