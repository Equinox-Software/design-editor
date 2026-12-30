// The Requirements tab: epics with their stories and pages with their
// requirements, each with the screens that cover it, and what has none yet.

import { type Connection, disconnectAtlassian, readConnection, readTracked } from "../../api/atlassian.ts";
import { ApiError } from "../../api/http.ts";
import { listProjects, setProjectTracking } from "../../api/projects.ts";
import { addScreen } from "../../core/flow/flow.ts";
import { findNode } from "../../core/design/model.ts";
import { findRequirement, isOwnRequirement, isUngrouped } from "../../core/flow/requirements.ts";
import type { Editor } from "../../core/editing/state.ts";
import {
  addReference,
  type Coverage,
  coverageOf,
  groupItems,
  isReference,
  type Reference,
  removeReference,
  type TrackedGroup,
  type TrackedItem,
} from "../../core/flow/tracking.ts";
import { getLocale } from "../../paraglide/runtime.js";
import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import { alertBox, type Toast } from "../../ui/alert.ts";
import { button, el } from "../../ui/dom.ts";
import { emptyState } from "../../ui/empty.ts";
import { glyph, glyphButton, showGlyph } from "../../ui/glyphs.ts";
import { skeleton } from "../../ui/skeleton.ts";
import { createRequirementEditor, type RequirementEditor } from "./requirement-editor.ts";
import { openConnectDialog } from "./connect-dialog.ts";
import { sourcePicker } from "./source-picker.ts";
import { createStoryView } from "./story-view.ts";

export interface TrackingHooks {
  toast: Toast;
  jump(id: string): void;
  /** Lets the user click the layers that cover a requirement. */
  linkOnCanvas(ref: Reference): void;
  play(story: string): void;
  record(story: string): void;
  /** The connection to Jira and Confluence is known now, or changed. */
  connectionChanged(connection: Connection): void;
}

export interface TrackingView {
  /** Called when the tab becomes visible. */
  show(): void;
  /** Loads titles and statuses for the inspector, when the opened design has references. */
  projectOpened(): void;
  /** Finds out whether Jira and Confluence are connected, without reading anything there. */
  learnConnection(): Promise<void>;
  /** Opens the guide that connects Jira and Confluence. */
  connect(): void;
  disconnect(): Promise<void>;
  render(): void;
}

type Filter = "all" | "open" | "designed";

/** With more items than this, groups start closed. */
const MANY = 150;
/** Groups and rows drawn at once; more of them are found with the search. */
const MOST_GROUPS = 200;
const MOST_ROWS = 300;

/** Screens keep short names; the whole title stays in Jira. */
const screenName = (title: string): string => (title.length > 48 ? `${title.slice(0, 47).trimEnd()}…` : title);

export function createTrackingView(editor: Editor, container: HTMLElement, hooks: TrackingHooks): TrackingView {
  let connection: Connection | null = null;
  /** The editor's server is not there, or on another machine. */
  let problem = "";
  let sources: string[] = [];
  let failed: Array<{ source: string; reason: string }> = [];
  let cut: string[] = [];
  let readAt = 0;
  /** Atlassian no longer takes the sign-in. */
  let isSignedOut = false;
  let loadedFor: string | null = null;
  let isLoading = false;
  let filter: Filter = "all";
  let search = "";
  let shown = "";
  /** Groups somebody opened or closed. */
  const opened = new Map<Reference | null, boolean>();

  const stories = createStoryView(editor, { ...hooks, address: (ref) => editor.tracked.find((item) => item.ref === ref)?.url ?? null });

  let isQuiet = false;
  const own: RequirementEditor = createRequirementEditor(
    editor,
    () => render(true),
    (run) => {
      isQuiet = true;
      run();
      isQuiet = false;
    },
  );

  const project = (): string | null => editor.file?.project ?? null;
  const outerRefs = (): Reference[] => [...coverageOf(editor.doc).keys()].filter(isReference);

  const load = async (isFresh = false): Promise<void> => {
    const name = project();
    isLoading = true;
    render(true);
    try {
      const known = await readConnection();
      connection = known;
      hooks.connectionChanged(known);
      problem = "";
      if (name) {
        const { projects } = await listProjects();
        sources = projects.find((entry) => entry.name === name)?.tracking ?? [];
      }
      const refs = outerRefs();
      if (known.connected && name && (sources.length > 0 || refs.length > 0)) {
        const found = await readTracked(name, refs, isFresh);
        if (project() !== name) return;
        ({ failed, cut, readAt } = found);
        editor.setTracked(found.items);
      } else {
        failed = [];
        cut = [];
        readAt = 0;
        editor.setTracked([]);
      }
      isSignedOut = false;
      loadedFor = name;
    } catch (cause) {
      isSignedOut = cause instanceof ApiError && cause.trouble === "signIn";
      problem = errorMessage(cause);
      loadedFor = name;
    } finally {
      isLoading = false;
      render(true);
    }
  };

  const titleOf = (source: string): string => editor.tracked.find((item) => item.ref === source)?.title || source;

  const connect = (): void =>
    openConnectDialog({
      known: isSignedOut && connection ? { ...connection, connected: false } : connection,
      project: project(),
      sources: () => sources,
      nameOf: titleOf,
      setSources,
      connected(found) {
        connection = found;
        hooks.connectionChanged(found);
        void load();
      },
    });

  const disconnect = async (): Promise<void> => {
    try {
      await disconnectAtlassian();
      await load();
    } catch (cause) {
      hooks.toast(errorMessage(cause), "error");
    }
  };

  const setSources = async (next: string[]): Promise<void> => {
    const name = project();
    if (!name) return;
    try {
      const saved = await setProjectTracking(name, next);
      sources = saved.tracking ?? [];
      await load();
    } catch (cause) {
      hooks.toast(errorMessage(cause), "error");
    }
  };

  const connectCard = (): HTMLElement => {
    const card = el("section", "track-connect");
    const words = el("div");
    words.append(el("h3", "", m.track_connect_title()), el("p", "", m.track_connect_hint()));
    const start = button("btn btn-primary btn-sm", m.track_connect(), connect);
    card.append(glyph("link"), words, start);
    return card;
  };

  const sourceBar = (): HTMLElement => {
    const bar = el("div", "track-sources");
    for (const source of sources) {
      const title = titleOf(source);
      const reason = failed.find((entry) => entry.source === source)?.reason;
      const chip = el("span", `track-source${reason ? " failed" : ""}`);
      const name = el("span", "track-source-name", title);
      name.title = reason ? `${source}: ${reason}` : source;
      const remove = glyphButton(
        "btn btn-ghost btn-xs",
        "close",
        m.track_stop({ source: title }),
        m.track_stop({ source: title }),
        () => void setSources(sources.filter((other) => other !== source)),
      );
      if (reason) chip.append(glyph("warning"));
      chip.append(name, remove);
      bar.append(chip);
    }
    const picker = sourcePicker(
      (source) => {
        if (!sources.includes(source)) return setSources([...sources, source]);
      },
      () => sources,
    );
    const refresh = button("btn btn-outline btn-sm", "", () => void load(true));
    const time = readAt && new Date(readAt).toLocaleTimeString(getLocale(), { hour: "2-digit", minute: "2-digit" });
    showGlyph(refresh, "refresh", isLoading ? m.track_loading() : m.track_refresh(), time ? m.track_read_at({ time }) : m.track_refresh());
    refresh.classList.toggle("is-busy", isLoading);
    bar.append(picker, refresh);
    return bar;
  };

  const notices = (): HTMLElement[] => [
    ...failed.map(({ source, reason }) => alertBox("warning", `${titleOf(source)}: ${reason}`)),
    ...cut.map((source) => alertBox("info", m.track_cut({ source: titleOf(source) }))),
  ];

  const tools = (): HTMLElement => {
    const bar = el("div", "track-tools");
    const seg = el("div", "seg");
    seg.setAttribute("role", "group");
    seg.setAttribute("aria-label", m.req_show());
    for (const [id, label] of [
      ["all", m.req_all()],
      ["open", m.req_open()],
      ["designed", m.req_designed()],
    ] as const) {
      const choice = button(filter === id ? "active" : "", label, () => {
        filter = id;
        render(true);
      });
      choice.setAttribute("aria-pressed", String(filter === id));
      seg.append(choice);
    }
    const field = el("input", "input input-sm track-search");
    Object.assign(field, { type: "search", placeholder: m.req_search(), value: search });
    field.setAttribute("aria-label", m.req_search_label());
    field.addEventListener("input", () => {
      search = field.value;
      renderGroups();
    });
    bar.append(seg, field);
    return bar;
  };

  const link = (ref: Reference): void => {
    const ids = editor.selectedIds();
    editor.update((doc) =>
      addReference(
        ids.flatMap((id) => findNode(doc.root, id) ?? []),
        ref,
      ),
    );
    hooks.toast(ids.length === 1 ? m.req_covered_one({ ref }) : m.req_covered_many({ ref, count: String(ids.length) }), "success");
  };

  const design = (item: TrackedItem): void => {
    let created: string | null = null;
    editor.update((doc) => {
      const frame = addScreen(doc, screenName(item.title));
      if (!frame) return;
      addReference([frame], item.ref);
      created = frame.id;
    });
    if (created) hooks.jump(created);
    else hooks.toast(m.req_screen_exists({ name: screenName(item.title) }), "warning");
  };

  const places = (ref: Reference, covered: Coverage[]): HTMLElement => {
    const list = el("span", "track-places");
    for (const { id, name, story } of covered) {
      const chip = el("span", "agent-tag");
      const remove = button("agent-tag-remove", "×", () =>
        editor.update((doc) => {
          const node = findNode(doc.root, id);
          if (node) removeReference(node, ref);
        }),
      );
      remove.setAttribute("aria-label", m.req_unlink({ name, ref }));
      chip.append(button("agent-tag-name", name, () => hooks.jump(id), story ? m.req_story_step({ name }) : name));
      if (!story) chip.append(remove);
      list.append(chip);
    }
    return list;
  };

  const row = (item: TrackedItem, covered: Coverage[]): HTMLElement => {
    const line = el("li", `track-item${covered.length > 0 ? " covered" : ""}`);
    const mine = isOwnRequirement(item.ref) ? findRequirement(editor.doc, item.ref) : undefined;
    const key = el(item.url ? "a" : "span", "track-key", item.kind === "requirement" ? item.type : item.ref);
    if (item.url) {
      Object.assign(key, { href: item.url, target: "_blank", rel: "noreferrer" });
      key.title = m.req_open_in({ type: item.type, place: item.ref.startsWith("page:") ? "Confluence" : "Jira" });
    }
    const title = mine ? own.title(mine) : el("span", "track-title", item.title);
    title.title = item.title;
    line.append(key, title);
    if (item.status) line.append(el("span", `track-status ${item.progress ?? ""}`, item.status));
    const actions = el("span", "track-actions");
    actions.append(glyphButton("btn btn-link btn-xs", "pointer", m.req_link_canvas(), m.req_link_canvas_hint(), () => hooks.linkOnCanvas(item.ref)));
    if (editor.selection.size > 0)
      actions.append(glyphButton("btn btn-link btn-xs", "link", m.req_link_selection(), m.req_link_selection_hint(), () => link(item.ref)));
    if (item.kind === "story" && !editor.doc.stories?.some((story) => story.tracks?.includes(item.ref))) {
      actions.append(
        glyphButton("btn btn-link btn-xs", "task", m.req_write_steps(), m.req_write_steps_hint(), () => {
          stories.add(item.title, { tracks: [item.ref] });
          container.scrollTo({ top: 0 });
        }),
      );
    }
    if (covered.length === 0) actions.append(glyphButton("btn btn-link btn-xs", "screen", m.req_new_screen(), m.req_new_screen_hint(), () => design(item)));
    if (mine) actions.append(...own.actions(mine));
    line.append(actions);
    const details = mine && own.details(mine);
    if (details) line.append(details);
    if (covered.length > 0) line.append(places(item.ref, covered));
    return line;
  };

  const group = ({ head, items, designed }: TrackedGroup, coverage: Map<Reference, Coverage[]>, isLong: boolean): HTMLElement | null => {
    const wanted = search.trim().toLowerCase();
    const fits = (item: TrackedItem): boolean =>
      (filter === "all" || coverage.has(item.ref) === (filter === "designed")) &&
      (!wanted || `${item.ref} ${item.title} ${item.status ?? ""}`.toLowerCase().includes(wanted));
    const members = items.length > 0 || !head ? items : [head];
    const rows = members.filter(fits);
    if (rows.length === 0) return null;
    const box = el("details", "track-group");
    const key = head?.ref ?? null;
    box.open = opened.get(key) ?? (wanted !== "" || !isLong);
    const title = el("summary");
    title.append(el("span", "track-type", head?.type ?? ""), el("span", "track-title", !head ? m.req_no_epic() : isUngrouped(head) ? m.req_own() : head.title));
    if (items.length > 0) {
      const bar = el("progress");
      Object.assign(bar, { max: items.length, value: designed });
      bar.setAttribute("aria-label", m.req_designed());
      title.append(bar, el("span", "track-count", `${designed} / ${items.length}`));
    }
    const list = el("ul");
    const fill = (): void => {
      if (!box.open || list.childElementCount > 0) return;
      list.append(...rows.slice(0, MOST_ROWS).map((item) => row(item, coverage.get(item.ref) ?? [])));
      if (rows.length > MOST_ROWS) list.append(el("li", "track-note", m.track_more({ count: String(rows.length - MOST_ROWS) })));
    };
    fill();
    title.addEventListener("click", () => opened.set(key, !box.open));
    box.addEventListener("toggle", fill);
    box.append(title, list);
    return box;
  };

  const groupsBox = el("div", "track-groups");
  const renderGroups = (): void => {
    const coverage = coverageOf(editor.doc);
    const all = editor.requirements();
    const groups = groupItems(all, coverage);
    const boxes: HTMLElement[] = [];
    let left = 0;
    for (const entry of groups) {
      if (boxes.length >= MOST_GROUPS) left += 1;
      else boxes.push(...[group(entry, coverage, all.length > MANY) ?? []].flat());
    }
    if (left > 0) boxes.push(el("p", "track-note", m.track_more_groups({ count: String(left) })));
    const known = new Set(all.map((item) => item.ref));
    const strange = [...coverage].filter(([ref]) => !known.has(ref));
    if (strange.length > 0 && filter !== "open" && !search) {
      const box = el("details", "track-group");
      box.open = true;
      const list = el("ul");
      for (const [ref, covered] of strange) {
        const line = el("li", "track-item covered");
        line.append(
          el("span", "track-key", ref),
          el("span", "track-title", isOwnRequirement(ref) ? m.req_gone() : connection?.connected ? m.req_not_found() : m.req_connect_for_title()),
          places(ref, covered),
        );
        list.append(line);
      }
      const title = el("summary");
      title.append(el("span", "track-title", m.req_only_here()));
      box.append(title, list);
      boxes.push(box);
    }
    if (boxes.length === 0 && isLoading) boxes.push(skeleton("requirements"));
    else if (boxes.length === 0)
      boxes.push(
        all.length > 0
          ? emptyState("search", m.req_none_fit())
          : sources.length > 0
            ? emptyState("task", m.req_none_found())
            : emptyState("task", m.req_none(), m.req_none_hint()),
      );
    groupsBox.replaceChildren(...boxes);
  };

  const render = (isForced = false): void => {
    if (container.offsetParent === null && !isForced) return;
    const state = `${editor.docRevision}|${editor.selection.size > 0}|${editor.trackedRevision}|${project()}`;
    if (isQuiet) shown = state;
    if (!isForced && state === shown) return;
    if (!isLoading && !isForced && loadedFor !== project()) return void load();
    shown = state;
    stories.render();
    const parts: HTMLElement[] = [stories.element, el("h3", "track-heading", m.req_title()), own.composer];
    if (connection?.connected && project()) parts.push(sourceBar(), ...notices());
    if (editor.requirements().length > 0) parts.push(tools());
    renderGroups();
    parts.push(groupsBox);
    if (isSignedOut) {
      parts.push(alertBox("warning", m.track_signed_out(), button("btn btn-outline btn-xs", m.track_sign_in_again(), connect)));
    } else if (problem) parts.push(alertBox("info", m.track_unreadable({ reason: problem })));
    else if (connection?.connected && !project()) parts.push(alertBox("info", m.track_needs_project()));
    if (connection && !connection.connected) parts.push(connectCard());
    if (connection?.connected) {
      const foot = el("p", "track-note", `${m.track_connected({ site: connection.site ?? "", name: connection.name || connection.email || "" })} `);
      foot.append(glyphButton("btn btn-link btn-xs", "unlink", m.track_disconnect(), m.track_disconnect(), () => void disconnect()));
      parts.push(foot);
    }
    container.replaceChildren(...parts);
  };

  return {
    show() {
      render(true);
      if (!isLoading && (connection === null || loadedFor !== project())) void load();
    },
    projectOpened() {
      if (loadedFor === project() && connection) return;
      sources = [];
      loadedFor = null;
      if (editor.tracked.length > 0) editor.setTracked([]);
      if (outerRefs().length > 0) void load();
    },
    async learnConnection() {
      connection ??= await readConnection().catch(() => null);
      if (connection) hooks.connectionChanged(connection);
    },
    connect,
    disconnect,
    render: () => render(),
  };
}
