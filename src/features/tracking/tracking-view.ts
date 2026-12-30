// The Requirements tab: the stories of the design, and epics and pages with their
// requirements, each with the screens that cover it, and what has none yet.

import type { Editor } from "../../core/editing/state.ts";
import { m } from "../../paraglide/messages.js";
import { el } from "../../ui/dom.ts";
import { openConnectDialog } from "./connect-dialog.ts";
import { createRequirementEditor, type QuietUpdate } from "./requirement-editor.ts";
import { createRequirementGroups } from "./requirement-groups.ts";
import type { RowHooks } from "./requirement-row.ts";
import { connectionParts, sourceParts } from "./source-bar.ts";
import { createStoryView } from "./story-view.ts";
import { createTrackedSources, type SourcesHost, type TrackedSources } from "./tracked-sources.ts";

export interface TrackingHooks extends SourcesHost, Omit<RowHooks, "writeSteps"> {
  play(story: string): void;
  record(story: string): void;
}

export interface TrackingView extends Pick<TrackedSources, "projectOpened" | "learnConnection" | "disconnect"> {
  /** Called when the tab becomes visible. */
  show(): void;
  /** Opens the guide that connects Jira and Confluence. */
  connect(): void;
  render(): void;
}

export function createTrackingView(editor: Editor, container: HTMLElement, hooks: TrackingHooks): TrackingView {
  let shown = "";
  let isQuiet = false;
  const quietly: QuietUpdate = (run) => {
    isQuiet = true;
    run();
    isQuiet = false;
  };

  const redraw = (): void => render(true);
  const tracked = createTrackedSources(editor, hooks, redraw);
  const { state } = tracked;
  const own = createRequirementEditor(editor, redraw, quietly);
  const stories = createStoryView(editor, { ...hooks, address: (ref) => editor.tracked.find((item) => item.ref === ref)?.url ?? null });
  const rowHooks: RowHooks = {
    ...hooks,
    writeSteps({ title, ref }) {
      stories.add(title, { tracks: [ref] });
      container.scrollTo({ top: 0 });
    },
  };
  const groups = createRequirementGroups(editor, tracked, own, rowHooks, redraw);

  const connect = (): void =>
    openConnectDialog({
      known: state.isSignedOut && state.connection ? { ...state.connection, connected: false } : state.connection,
      project: tracked.project(),
      sources: () => state.sources,
      nameOf: tracked.titleOf,
      setSources: tracked.setSources,
      connected: tracked.connected,
    });

  const render = (isForced = false): void => {
    if (container.offsetParent === null && !isForced) return;
    const key = `${editor.docRevision}|${editor.selection.size > 0}|${editor.trackedRevision}|${tracked.project()}`;
    if (isQuiet) shown = key;
    if (!isForced && key === shown) return;
    if (!state.isLoading && !isForced && !tracked.isCurrent()) return void tracked.load();
    shown = key;
    stories.render();
    groups.render();
    container.replaceChildren(
      stories.element,
      el("h3", "mt-1 -mb-1 mx-0 text-base", m.req_title()),
      own.composer,
      ...sourceParts(tracked),
      ...(editor.requirements().length > 0 ? [groups.tools()] : []),
      groups.element,
      ...connectionParts(tracked, connect),
    );
  };

  return {
    show() {
      redraw();
      if (!state.isLoading && (state.connection === null || !tracked.isCurrent())) void tracked.load();
    },
    projectOpened: tracked.projectOpened,
    learnConnection: tracked.learnConnection,
    connect,
    disconnect: tracked.disconnect,
    render: () => render(),
  };
}
