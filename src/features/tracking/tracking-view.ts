// The Requirements tab: epics with their stories and pages with their
// requirements, each with the screens that cover it, and what has none yet.

import { skeleton } from "../../ui/skeleton.ts";
import { alertBox, type Toast } from "../../ui/alert.ts";
import type { Editor } from "../../core/state.ts";
import { findNode } from "../../core/model.ts";
import { addScreen } from "../../core/flow.ts";
import { glyphButton, showGlyph } from "../../ui/glyphs.ts";
import { createStoryView } from "./story-view.ts";
import { apiRequest, type ProjectInfo } from "../projects/projects.ts";
import { addReference, coverageOf, groupItems, isReference, parseSource, removeReference, sourceText, type Coverage, type Reference, type TrackedGroup, type TrackedItem } from "../../core/tracking.ts";

export interface TrackingHooks {
  toast: Toast;
  jump(id: string): void;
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

const JSON_HEADERS = { "content-type": "application/json" };
const TOKEN_PAGE = "https://id.atlassian.com/manage-profile/security/api-tokens";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(className: string, text: string, run: () => void, title = ""): HTMLButtonElement {
  const node = el("button", className, text);
  node.type = "button";
  if (title) node.title = title;
  node.addEventListener("click", run);
  return node;
}

function input(name: string, label: string, type = "text", placeholder = ""): { field: HTMLLabelElement; control: HTMLInputElement } {
  const field = el("label", "track-field");
  const control = el("input");
  Object.assign(control, { name, type, placeholder, required: true, spellcheck: false });
  field.append(el("span", "", label), control);
  return { field, control };
}

const message = (cause: unknown): string => (cause instanceof Error ? cause.message : String(cause));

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

  const project = (): string | null => editor.file?.project ?? null;

  const load = async (): Promise<void> => {
    const name = project();
    isLoading = true;
    render(true);
    try {
      connection = await apiRequest<Connection>(fetch, "api/atlassian");
      problem = "";
      if (name) {
        const { projects } = await apiRequest<{ projects: ProjectInfo[] }>(fetch, "api/projects");
        sources = projects.find((entry) => entry.name === name)?.tracking ?? [];
      }
      const refs = [...coverageOf(editor.doc).keys()];
      if (connection.connected && name && (sources.length > 0 || refs.length > 0)) {
        const found = await apiRequest<{ items: TrackedItem[]; failed: typeof failed }>(fetch, `api/atlassian/items?project=${encodeURIComponent(name)}&refs=${encodeURIComponent(refs.join(","))}`);
        if (project() !== name) return;
        failed = found.failed;
        editor.setTracked(found.items);
      } else {
        failed = [];
        editor.setTracked([]);
      }
      loadedFor = name;
    } catch (cause) {
      problem = message(cause);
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
      hooks.toast(message(cause), "error");
    }
  };

  const setSources = async (next: string[]): Promise<void> => {
    const name = project();
    if (!name) return;
    try {
      const saved = await apiRequest<ProjectInfo>(fetch, `api/projects/${encodeURIComponent(name)}/tracking`, { method: "PUT", headers: JSON_HEADERS, body: JSON.stringify({ sources: next }) });
      sources = saved.tracking ?? [];
      await load();
    } catch (cause) {
      hooks.toast(message(cause), "error");
    }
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
    const submit = el("button", "primary-btn", "Connect");
    submit.type = "submit";
    form.append(el("h3", "", "Connect Jira and Confluence"), site.field, email.field, token.field, how, submit);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      submit.disabled = true;
      const body = JSON.stringify({ site: site.control.value, email: email.control.value, token: token.control.value });
      void connect({ method: "PUT", headers: JSON_HEADERS, body }).finally(() => (submit.disabled = false));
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
    const field = el("input");
    Object.assign(field, { type: "text", placeholder: "Epic, project, link or JQL", spellcheck: false });
    field.setAttribute("aria-label", "Epic, project, link to a page or JQL query to track");
    const add = el("button", "ghost-btn");
    showGlyph(add, "plus", "Add", "Track this too");
    add.type = "submit";
    form.append(field, add);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const source = parseSource(field.value);
      if (!source) return hooks.toast("Paste the key of an epic, a project key, a link to a page or a JQL query", "warning");
      void setSources([...sources, sourceText(source)]);
    });
    const refresh = button("ghost-btn", "", () => void load());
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
    for (const [id, label] of [["all", "All"], ["open", "Not designed"], ["designed", "Designed"]] as const) {
      const choice = button(filter === id ? "active" : "", label, () => {
        filter = id;
        render(true);
      });
      choice.setAttribute("aria-pressed", String(filter === id));
      seg.append(choice);
    }
    const field = el("input", "track-search");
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
    editor.update((doc) => addReference(ids.flatMap((id) => findNode(doc.root, id) ?? []), ref));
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
      const remove = button("agent-tag-remove", "×", () => editor.update((doc) => {
        const node = findNode(doc.root, id);
        if (node) removeReference(node, ref);
      }));
      remove.setAttribute("aria-label", `${name} does not cover ${ref}`);
      chip.append(button("agent-tag-name", name, () => hooks.jump(id), story ? `${name}, a step of its story` : name));
      if (!story) chip.append(remove);
      list.append(chip);
    }
    return list;
  };

  const row = (item: TrackedItem, covered: Coverage[]): HTMLElement => {
    const line = el("li", `track-item${covered.length > 0 ? " covered" : ""}`);
    const key = el("a", "track-key", item.kind === "requirement" ? item.type : item.ref);
    Object.assign(key, { href: item.url, target: "_blank", rel: "noreferrer" });
    key.title = `Open ${item.type} in ${item.ref.startsWith("page:") ? "Confluence" : "Jira"}`;
    const title = el("span", "track-title", item.title);
    title.title = item.title;
    line.append(key, title);
    if (item.status) line.append(el("span", `track-status ${item.progress ?? ""}`, item.status));
    const actions = el("span", "track-actions");
    if (editor.selection.size > 0) actions.append(glyphButton("link-btn", "link", "Link selection", "Link: the selected layers cover this", () => link(item.ref)));
    if (item.kind === "story" && !editor.doc.stories?.some((story) => story.tracks?.includes(item.ref))) {
      actions.append(glyphButton("link-btn", "task", "Write the steps", "Write down the way through the screens", () => {
        stories.add(item.title, { tracks: [item.ref] });
        container.scrollTo({ top: 0 });
      }));
    }
    if (covered.length === 0) actions.append(glyphButton("link-btn", "screen", "New screen", "Add a screen for this", () => design(item)));
    line.append(actions);
    if (covered.length > 0) line.append(places(item.ref, covered));
    return line;
  };

  const group = ({ head, items, designed }: TrackedGroup, coverage: Map<Reference, Coverage[]>): HTMLElement | null => {
    const wanted = search.trim().toLowerCase();
    const fits = (item: TrackedItem): boolean =>
      (filter === "all" || coverage.has(item.ref) === (filter === "designed")) && (!wanted || `${item.ref} ${item.title} ${item.status ?? ""}`.toLowerCase().includes(wanted));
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
    const groups = groupItems(editor.tracked, coverage);
    const boxes: HTMLElement[] = groups.flatMap((entry) => group(entry, coverage) ?? []);
    const known = new Set(editor.tracked.map((item) => item.ref));
    const strange = [...coverage].filter(([ref]) => !known.has(ref));
    if (strange.length > 0 && filter !== "open" && !search) {
      const box = el("details", "track-group");
      box.open = true;
      const list = el("ul");
      for (const [ref, covered] of strange) {
        const line = el("li", "track-item covered");
        line.append(el("span", "track-key", ref), el("span", "track-title", connection?.connected ? "Not found, or you may not see it" : "Connect to see its title"), places(ref, covered));
        list.append(line);
      }
      const title = el("summary");
      title.append(el("span", "track-title", "Only known in the design"));
      box.append(title, list);
      boxes.push(box);
    }
    if (boxes.length === 0 && isLoading) boxes.push(skeleton("requirements"));
    else if (boxes.length === 0 && connection?.connected) boxes.push(el("p", "empty-note", sources.length === 0 ? "Add an epic, a project or a Confluence page above to see what is designed and what is missing." : editor.tracked.length === 0 ? "Nothing found in these sources." : "Nothing here fits the filter."));
    groupsBox.replaceChildren(...boxes);
    const items = groups.flatMap((entry) => (entry.items.length > 0 || !entry.head ? entry.items : [entry.head]));
    const designed = items.filter((item) => coverage.has(item.ref)).length;
    summary.textContent = items.length > 0 ? `${designed} of ${items.length} designed` : "";
  };

  const render = (isForced = false): void => {
    if (container.offsetParent === null && !isForced) return;
    const state = `${editor.docRevision}|${editor.selection.size > 0}|${editor.trackedRevision}|${project()}`;
    if (!isForced && state === shown) return;
    if (!isLoading && !isForced && loadedFor !== project()) return void load();
    shown = state;
    stories.render();
    const parts: HTMLElement[] = [stories.element];
    if (problem) parts.push(alertBox("error", problem));
    if (!project()) parts.push(alertBox("info", "Epics, stories and pages are chosen per project. Save this design in a project first."));
    if (connection && !connection.connected) parts.push(connectForm());
    if (connection?.connected && project()) parts.push(sourceBar());
    if (editor.tracked.length > 0) parts.push(tools());
    renderGroups();
    parts.push(groupsBox);
    if (connection?.connected) {
      const foot = el("p", "track-note", `Connected to ${connection.site} as ${connection.email}. `);
      foot.append(button("link-btn", "Disconnect", () => void connect({ method: "DELETE" })));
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
      if (coverageOf(editor.doc).size > 0) void load();
    },
    render: () => render(),
  };
}

/** Chips of what a layer covers, and a field to add more. */
export function trackingField(editor: Editor, id: string): HTMLElement {
  const box = el("div", "track-field-box");
  const node = findNode(editor.doc.root, id);
  const titles = new Map(editor.tracked.map((item) => [item.ref, item]));
  for (const ref of node?.tracks ?? []) {
    const item = titles.get(ref);
    const chip = el("span", "agent-tag");
    const name = item ? `${item.kind === "requirement" ? item.type : ref} ${item.title}` : ref;
    const label = item ? el("a", "agent-tag-name", name) : el("span", "agent-tag-name", name);
    if (item) Object.assign(label, { href: item.url, target: "_blank", rel: "noreferrer" });
    label.title = item?.status ? `${name} · ${item.status}` : name;
    const remove = button("agent-tag-remove", "×", () => editor.update((doc) => {
      const target = findNode(doc.root, id);
      if (target) removeReference(target, ref);
    }));
    remove.setAttribute("aria-label", `Does not cover ${ref}`);
    chip.append(label, remove);
    box.append(chip);
  }
  const field = el("input");
  Object.assign(field, { type: "text", placeholder: "Story, e.g. SHOP-12", spellcheck: false });
  field.setAttribute("aria-label", "Add an epic, story or requirement");
  const list = el("datalist");
  list.id = "tracked-items";
  list.append(...editor.tracked.map((item) => {
    const option = el("option", "", item.title);
    option.value = item.ref;
    return option;
  }));
  field.setAttribute("list", list.id);
  field.addEventListener("change", () => {
    const source = parseSource(field.value);
    const ref = titles.has(field.value.trim()) ? field.value.trim() : source ? sourceText(source) : field.value.trim();
    field.classList.toggle("invalid", ref !== "" && !isReference(ref));
    if (!isReference(ref)) return;
    editor.update((doc) => addReference([findNode(doc.root, id)].flatMap((target) => target ?? []), ref));
  });
  box.append(field, list);
  return box;
}
