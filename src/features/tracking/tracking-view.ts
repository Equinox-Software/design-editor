// The Requirements tab: epics with their stories and pages with their
// requirements, each with the screens that cover it, and what has none yet.

import { apiRequest, sendJson } from "../../api/http.ts";
import { listProjects, setProjectTracking } from "../../api/projects.ts";
import { addScreen } from "../../core/flow.ts";
import { findNode } from "../../core/model.ts";
import { findRequirement, isOwnRequirement } from "../../core/requirements.ts";
import type { Editor } from "../../core/state.ts";
import {
  addReference,
  type Coverage,
  coverageOf,
  groupItems,
  isReference,
  parseSource,
  type Reference,
  removeReference,
  sourceText,
  type TrackedGroup,
  type TrackedItem,
} from "../../core/tracking.ts";
import { errorMessage } from "../../shared/text.ts";
import { alertBox, type Toast } from "../../ui/alert.ts";
import { button, el } from "../../ui/dom.ts";
import { emptyState } from "../../ui/empty.ts";
import { glyphButton, showGlyph } from "../../ui/glyphs.ts";
import { skeleton } from "../../ui/skeleton.ts";
import { createRequirementEditor, type RequirementEditor } from "./requirement-editor.ts";
import { createStoryView } from "./story-view.ts";

export interface TrackingHooks {
  toast: Toast;
  jump(id: string): void;
  /** Lets the user click the layers that cover a requirement. */
  linkOnCanvas(ref: Reference): void;
  play(story: string): void;
  record(story: string): void;
}

export interface TrackingView {
  /** Called when the tab becomes visible. */
  show(): void;
  /** Loads titles and statuses for the inspector, when the opened design has references. */
  projectOpened(): void;
  render(): void;
}

interface Connection {
  connected: boolean;
  site?: string;
  email?: string;
}

type Filter = "all" | "open" | "designed";

const TOKEN_PAGE = "https://id.atlassian.com/manage-profile/security/api-tokens";

function input(name: string, label: string, type = "text", placeholder = ""): { field: HTMLLabelElement; control: HTMLInputElement } {
  const field = el("label", "track-field");
  const control = el("input", "input input-sm");
  Object.assign(control, { name, type, placeholder, required: true, spellcheck: false });
  field.append(el("span", "", label), control);
  return { field, control };
}

/** Screens keep short names; the whole title stays in Jira. */
const screenName = (title: string): string => (title.length > 48 ? `${title.slice(0, 47).trimEnd()}…` : title);

export function createTrackingView(editor: Editor, container: HTMLElement, summary: HTMLElement, hooks: TrackingHooks): TrackingView {
  let connection: Connection | null = null;
  /** The editor's server is not there, or on another machine. */
  let problem = "";
  let sources: string[] = [];
  let failed: Array<{ source: string; reason: string }> = [];
  let loadedFor: string | null = null;
  let isLoading = false;
  let filter: Filter = "all";
  let search = "";
  let shown = "";
  const closed = new Set<Reference | null>();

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

  const load = async (): Promise<void> => {
    const name = project();
    isLoading = true;
    render(true);
    try {
      connection = await apiRequest<Connection>(fetch, "api/atlassian");
      problem = "";
      if (name) {
        const { projects } = await listProjects();
        sources = projects.find((entry) => entry.name === name)?.tracking ?? [];
      }
      const refs = outerRefs();
      if (connection.connected && name && (sources.length > 0 || refs.length > 0)) {
        const found = await apiRequest<{ items: TrackedItem[]; failed: typeof failed }>(
          fetch,
          `api/atlassian/items?project=${encodeURIComponent(name)}&refs=${encodeURIComponent(refs.join(","))}`,
        );
        if (project() !== name) return;
        failed = found.failed;
        editor.setTracked(found.items);
      } else {
        failed = [];
        editor.setTracked([]);
      }
      loadedFor = name;
    } catch (cause) {
      problem = errorMessage(cause);
    } finally {
      isLoading = false;
      render(true);
    }
  };

  const connect = async (init: RequestInit): Promise<void> => {
    try {
      connection = await apiRequest<Connection>(fetch, "api/atlassian", init);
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

  const connectBox = (): HTMLElement => {
    const box = el("details", "track-connect-box");
    box.append(el("summary", "", "Connect Jira and Confluence to track their epics, stories and pages too"), connectForm());
    return box;
  };

  const connectForm = (): HTMLElement => {
    const form = el("form", "track-connect");
    const site = input("site", "Site", "text", "your-company.atlassian.net");
    const email = input("email", "E-mail address", "email");
    const token = input("token", "API token", "password");
    token.control.autocomplete = "off";
    const how = el("p", "track-note", "Slate only reads. The token stays on this computer, outside of your projects. ");
    const link = el("a", "", "Create a token");
    Object.assign(link, { href: TOKEN_PAGE, target: "_blank", rel: "noreferrer" });
    how.append(link);
    const submit = el("button", "btn btn-primary btn-sm", "Connect");
    submit.type = "submit";
    form.append(el("h3", "", "Connect Jira and Confluence"), site.field, email.field, token.field, how, submit);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      submit.disabled = true;
      const account = { site: site.control.value, email: email.control.value, token: token.control.value };
      void connect(sendJson("PUT", account)).finally(() => (submit.disabled = false));
    });
    return form;
  };

  const sourceBar = (): HTMLElement => {
    const bar = el("div", "track-sources");
    for (const source of sources) {
      const chip = el("span", "track-source", editor.tracked.find((item) => item.ref === source)?.title || source);
      chip.title = source;
      const reason = failed.find((entry) => entry.source === source)?.reason;
      if (reason) {
        chip.classList.add("failed");
        chip.textContent = `${source}: ${reason}`;
      }
      const remove = button("agent-tag-remove", "×", () => void setSources(sources.filter((other) => other !== source)));
      remove.setAttribute("aria-label", `Stop tracking ${source}`);
      chip.append(remove);
      bar.append(chip);
    }
    const form = el("form", "track-add");
    const field = el("input", "input input-sm");
    Object.assign(field, { type: "text", placeholder: "Epic, project, link or JQL", spellcheck: false });
    field.setAttribute("aria-label", "Epic, project, link to a page or JQL query to track");
    const add = el("button", "btn btn-outline btn-sm");
    showGlyph(add, "plus", "Add", "Track this too");
    add.type = "submit";
    form.append(field, add);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const source = parseSource(field.value);
      if (!source) return hooks.toast("Paste the key of an epic, a project key, a link to a page or a JQL query", "warning");
      void setSources([...sources, sourceText(source)]);
    });
    const refresh = button("btn btn-outline btn-sm", "", () => void load());
    showGlyph(refresh, "refresh", isLoading ? "Loading…" : "Refresh");
    refresh.classList.toggle("is-busy", isLoading);
    bar.append(form, refresh);
    return bar;
  };

  const tools = (): HTMLElement => {
    const bar = el("div", "track-tools");
    const seg = el("div", "seg");
    seg.setAttribute("role", "group");
    seg.setAttribute("aria-label", "Show");
    for (const [id, label] of [
      ["all", "All"],
      ["open", "Not designed"],
      ["designed", "Designed"],
    ] as const) {
      const choice = button(filter === id ? "active" : "", label, () => {
        filter = id;
        render(true);
      });
      choice.setAttribute("aria-pressed", String(filter === id));
      seg.append(choice);
    }
    const field = el("input", "input input-sm track-search");
    Object.assign(field, { type: "search", placeholder: "Search", value: search });
    field.setAttribute("aria-label", "Search the requirements");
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
    hooks.toast(`${ref} is covered by ${ids.length === 1 ? "the selected layer" : `${ids.length} layers`} now`, "success");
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
    else hooks.toast(`There is already a screen "${screenName(item.title)}": select it and link the story`, "warning");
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
      remove.setAttribute("aria-label", `${name} does not cover ${ref}`);
      chip.append(button("agent-tag-name", name, () => hooks.jump(id), story ? `${name}, a step of its story` : name));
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
      key.title = `Open ${item.type} in ${item.ref.startsWith("page:") ? "Confluence" : "Jira"}`;
    }
    const title = mine ? own.title(mine) : el("span", "track-title", item.title);
    title.title = item.title;
    line.append(key, title);
    if (item.status) line.append(el("span", `track-status ${item.progress ?? ""}`, item.status));
    const actions = el("span", "track-actions");
    actions.append(
      glyphButton("btn btn-link btn-xs", "pointer", "Link on canvas", "Link on canvas: click the layers that cover this", () => hooks.linkOnCanvas(item.ref)),
    );
    if (editor.selection.size > 0)
      actions.append(glyphButton("btn btn-link btn-xs", "link", "Link selection", "Link: the selected layers cover this", () => link(item.ref)));
    if (item.kind === "story" && !editor.doc.stories?.some((story) => story.tracks?.includes(item.ref))) {
      actions.append(
        glyphButton("btn btn-link btn-xs", "task", "Write the steps", "Write down the way through the screens", () => {
          stories.add(item.title, { tracks: [item.ref] });
          container.scrollTo({ top: 0 });
        }),
      );
    }
    if (covered.length === 0) actions.append(glyphButton("btn btn-link btn-xs", "screen", "New screen", "Add a screen for this", () => design(item)));
    if (mine) actions.append(...own.actions(mine));
    line.append(actions);
    const details = mine && own.details(mine);
    if (details) line.append(details);
    if (covered.length > 0) line.append(places(item.ref, covered));
    return line;
  };

  const group = ({ head, items, designed }: TrackedGroup, coverage: Map<Reference, Coverage[]>): HTMLElement | null => {
    const wanted = search.trim().toLowerCase();
    const fits = (item: TrackedItem): boolean =>
      (filter === "all" || coverage.has(item.ref) === (filter === "designed")) &&
      (!wanted || `${item.ref} ${item.title} ${item.status ?? ""}`.toLowerCase().includes(wanted));
    const members = items.length > 0 || !head ? items : [head];
    const rows = members.filter(fits);
    if (rows.length === 0) return null;
    const box = el("details", "track-group");
    box.open = !closed.has(head?.ref ?? null);
    box.addEventListener("toggle", () => (box.open ? closed.delete(head?.ref ?? null) : closed.add(head?.ref ?? null)));
    const title = el("summary");
    title.append(el("span", "track-type", head?.type ?? ""), el("span", "track-title", head?.title ?? "Without an epic"));
    if (items.length > 0) {
      const bar = el("progress");
      Object.assign(bar, { max: items.length, value: designed });
      bar.setAttribute("aria-label", "Designed");
      title.append(bar, el("span", "track-count", `${designed} of ${items.length} designed`));
    }
    const list = el("ul");
    list.append(...rows.map((item) => row(item, coverage.get(item.ref) ?? [])));
    box.append(title, list);
    return box;
  };

  const groupsBox = el("div", "track-groups");
  const renderGroups = (): void => {
    const coverage = coverageOf(editor.doc);
    const all = editor.requirements();
    const groups = groupItems(all, coverage);
    const boxes: HTMLElement[] = groups.flatMap((entry) => group(entry, coverage) ?? []);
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
          el(
            "span",
            "track-title",
            isOwnRequirement(ref) ? "Not in this design any more" : connection?.connected ? "Not found, or you may not see it" : "Connect to see its title",
          ),
          places(ref, covered),
        );
        list.append(line);
      }
      const title = el("summary");
      title.append(el("span", "track-title", "Only known in the design"));
      box.append(title, list);
      boxes.push(box);
    }
    if (boxes.length === 0 && isLoading) boxes.push(skeleton("requirements"));
    else if (boxes.length === 0)
      boxes.push(
        all.length > 0
          ? emptyState("search", "Nothing here fits the filter")
          : sources.length > 0
            ? emptyState("task", "Nothing found in these sources")
            : emptyState(
                "task",
                "No requirements yet",
                "Write down what the design has to do, one requirement at a time. Then link each one to the layers that cover it, and see here what is still missing.",
              ),
      );
    groupsBox.replaceChildren(...boxes);
    const items = groups.flatMap((entry) => (entry.items.length > 0 || !entry.head ? entry.items : [entry.head]));
    const designed = items.filter((item) => coverage.has(item.ref)).length;
    summary.textContent = items.length > 0 ? `${designed} of ${items.length} designed` : "";
  };

  const render = (isForced = false): void => {
    if (container.offsetParent === null && !isForced) return;
    const state = `${editor.docRevision}|${editor.selection.size > 0}|${editor.trackedRevision}|${project()}`;
    if (isQuiet) shown = state;
    if (!isForced && state === shown) return;
    if (!isLoading && !isForced && loadedFor !== project()) return void load();
    shown = state;
    stories.render();
    const parts: HTMLElement[] = [stories.element, el("h3", "track-heading", "Requirements"), own.composer];
    if (connection?.connected && project()) parts.push(sourceBar());
    if (editor.requirements().length > 0) parts.push(tools());
    renderGroups();
    parts.push(groupsBox);
    if (problem) parts.push(alertBox("info", `Jira and Confluence cannot be read: ${problem}`));
    else if (connection?.connected && !project())
      parts.push(alertBox("info", "Epics, stories and pages are chosen per project. Save this design in a project first."));
    if (connection && !connection.connected) parts.push(connectBox());
    if (connection?.connected) {
      const foot = el("p", "track-note", `Connected to ${connection.site} as ${connection.email}. `);
      foot.append(glyphButton("btn btn-link btn-xs", "unlink", "Disconnect", "Disconnect", () => void connect({ method: "DELETE" })));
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
    render: () => render(),
  };
}
