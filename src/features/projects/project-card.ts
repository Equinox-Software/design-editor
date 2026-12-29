// One project in the list: its designs, settings, code and versions.

import { disconnectCodebase, type ProjectInfo, setProjectFramework, setProjectLiveUrl } from "../../api/projects.ts";
import { type Framework, frameworkLabel, FRAMEWORKS } from "../../core/components.ts";
import type { Look } from "../../core/looks.ts";
import { errorMessage } from "../../shared/text.ts";
import { button, el } from "../../ui/dom.ts";
import { glyphButton, showGlyph } from "../../ui/glyphs.ts";
import { lookSelect } from "../../ui/look-select.ts";
import { formatSize } from "../../ui/readable.ts";
import type { CodeScreenList } from "./code-screens.ts";
import { openCodebasePicker } from "./codebase-picker.ts";
import type { ProjectsContext } from "./context.ts";
import { icon } from "./project-icons.ts";
import type { VersionList } from "./version-list.ts";

export interface CardParts {
  versions: VersionList;
  /** Projects whose versions are unfolded. */
  unfolded: Set<string>;
  screens: CodeScreenList | null;
  setLook(project: string, look: Look | null): Promise<void>;
}

export const designCount = (count: number): string => `${count} ${count === 1 ? "design" : "designs"}`;

const initialOf = (name: string): string => (name.match(/[A-Za-z0-9]/)?.[0] ?? name.trim().charAt(0) ?? "#").toUpperCase();

export function drawProjectCard(context: ProjectsContext, project: ProjectInfo, { versions, unfolded, screens, setLook }: CardParts): HTMLElement {
  const { hooks } = context;
  const card = el("section", "project-card");
  const isActive = hooks.active()?.project === project.name;
  card.classList.toggle("active", isActive);
  card.append(drawHead(project, isActive), drawFiles(context, project));
  if (hooks.gitRow) card.append(hooks.gitRow(project.name));

  const details = el("div", "project-details");
  details.append(drawFramework(context, project), drawCodebase(context, project));
  if (project.codebase?.exists && screens) {
    const holder = el("div", "project-code");
    screens.fill(holder, project);
    details.append(holder);
  }
  const look = el("label", "project-look");
  look.append(
    el("span", "codebase-label", "Look"),
    lookSelect(project.look ?? null, (chosen) => void setLook(project.name, chosen)),
  );
  details.append(look);
  if (hooks.openLive) details.append(drawLiveApp(context, project));
  details.append(drawVersions(card, project.name, versions, unfolded));
  card.append(details);
  return card;
}

function drawHead(project: ProjectInfo, isActive: boolean): HTMLElement {
  const avatar = el("span", "project-avatar", initialOf(project.name));
  avatar.setAttribute("aria-hidden", "true");
  const size = project.files.reduce((total, file) => total + file.size, 0);
  const count = designCount(project.files.length);
  const heading = el("div", "project-heading");
  heading.append(el("span", "project-name", project.name), el("span", "project-meta", size > 0 ? `${count} · ${formatSize(size)}` : count));
  const head = el("header", "project-head");
  head.append(avatar, heading);
  if (isActive) head.append(el("span", "project-open-chip", "Open"));
  return head;
}

function drawFiles({ hooks, openFile }: ProjectsContext, project: ProjectInfo): HTMLElement {
  if (project.files.length === 0) return el("div", "project-empty", "No .slate designs in this project.");
  const active = hooks.active();
  const files = el("div", "project-files");
  for (const file of project.files) {
    const row = button("project-file", "", () => {
      row.setAttribute("aria-busy", "true");
      void openFile(project.name, file.path).finally(() => row.removeAttribute("aria-busy"));
    });
    const isActive = active?.project === project.name && active.path === file.path;
    row.classList.toggle("active", isActive);
    if (isActive) row.setAttribute("aria-current", "true");
    row.append(
      icon("file", "projects-icon project-file-icon"),
      el("span", "project-file-name", file.path),
      el("span", "project-file-size", formatSize(file.size)),
    );
    row.title = `${project.path}/${file.path}`;
    files.append(row);
  }
  return files;
}

/** Chooses the framework of a project, after a warning about components the new one lacks. */
export function frameworkSelect({ request, hooks, reload }: ProjectsContext, project: ProjectInfo): HTMLSelectElement {
  let current = project.framework ?? "mui";
  const select = el("select", "select select-xs project-framework");
  select.setAttribute("aria-label", `Framework of ${project.name}`);
  select.title = "The component framework the designs are built for";
  for (const { id, label } of FRAMEWORKS) {
    const option = el("option", "", label);
    option.value = id;
    option.selected = id === current;
    select.append(option);
  }
  select.addEventListener("change", async () => {
    const framework = select.value as Framework;
    if (framework === current) return;
    if (hooks.confirmFrameworkChange && !(await hooks.confirmFrameworkChange(project, framework))) {
      select.value = current;
      return;
    }
    select.disabled = true;
    try {
      await setProjectFramework(project.name, framework, request);
      current = framework;
      hooks.toast(`Framework of ${project.name} set to ${frameworkLabel(framework)}`, "success");
      await reload();
    } catch (cause) {
      select.value = current;
      hooks.toast(`Could not change the framework: ${errorMessage(cause)}`, "error");
    } finally {
      select.disabled = false;
    }
  });
  return select;
}

function drawFramework(context: ProjectsContext, project: ProjectInfo): HTMLElement {
  const row = el("div", "project-settings");
  row.append(el("span", "codebase-label", "Framework"), frameworkSelect(context, project));
  return row;
}

function drawCodebase(context: ProjectsContext, { name, codebase }: ProjectInfo): HTMLElement {
  const { request, hooks, reload } = context;
  const value = el("div", "project-codebase-value");
  if (codebase) {
    const path = el("code", "codebase-path", codebase.path);
    path.title = codebase.path;
    value.append(path);
    if (!codebase.exists) value.append(el("span", "codebase-missing", "missing"));
    const change = button("btn btn-link btn-xs", "", () => openCodebasePicker(context, name, codebase.path));
    showGlyph(change, "pencil", "Change", "Choose another folder");
    const disconnect = button("btn btn-link btn-error btn-xs", "", async () => {
      try {
        await disconnectCodebase(name, request);
        hooks.toast(`Disconnected the codebase from ${name}`);
        await reload();
      } catch (cause) {
        hooks.toast(`Could not disconnect: ${errorMessage(cause)}`, "error");
      }
    });
    showGlyph(disconnect, "unlink", "Disconnect", "Disconnect the codebase");
    const actions = el("span", "project-row-actions");
    actions.append(change, disconnect);
    value.append(actions);
  } else {
    value.append(
      el("span", "codebase-none", "None connected"),
      glyphButton("btn btn-link btn-xs", "link", "Connect codebase", "Connect codebase", () => openCodebasePicker(context, name, "")),
    );
  }
  const row = el("div", "project-codebase");
  row.append(el("span", "codebase-label", "Codebase"), value);
  return row;
}

/** Opens the running web app, or asks where it runs. */
function drawLiveApp({ request, hooks, reload }: ProjectsContext, { name, liveUrl }: ProjectInfo): HTMLElement {
  const body = el("div", "project-live-value");
  const save = async (url: string): Promise<void> => {
    try {
      await setProjectLiveUrl(name, url, request);
      await reload();
    } catch (cause) {
      hooks.toast(errorMessage(cause), "error");
    }
  };
  const edit = (): void => {
    const input = el("input", "input input-xs code-filter");
    Object.assign(input, { type: "text", placeholder: "http://localhost:3000", value: liveUrl ?? "", spellcheck: false });
    input.setAttribute("aria-label", `Address of the running web app of ${name}`);
    const submit = el("button", "btn btn-outline btn-xs", "Save");
    submit.type = "submit";
    const form = el("form", "project-live-form");
    form.append(
      input,
      submit,
      button("btn btn-link btn-xs", "Cancel", () => form.replaceWith(body)),
    );
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      void save(input.value);
    });
    body.replaceWith(form);
    input.focus();
  };
  if (liveUrl) {
    const address = el("code", "codebase-path project-live-url", liveUrl);
    address.title = liveUrl;
    const change = button("btn btn-link btn-xs", "", edit);
    showGlyph(change, "pencil", "Change the address");
    body.append(
      glyphButton("btn btn-outline btn-xs", "play", "Open live app", "Open live app", () => hooks.openLive?.(liveUrl)),
      address,
      change,
    );
  } else {
    body.append(
      el("span", "codebase-none", "No address yet"),
      glyphButton("btn btn-link btn-xs", "plus", "Add live app address", "Add live app address", edit),
    );
  }
  const row = el("div", "project-live");
  row.append(el("span", "codebase-label", "Live app"), body);
  return row;
}

function drawVersions(card: HTMLElement, project: string, versions: VersionList, unfolded: Set<string>): HTMLElement {
  const section = el("div", "project-history");
  const holder = el("div", "history-holder");
  const show = (): void => {
    const isOpen = unfolded.has(project);
    card.classList.toggle("history-open", isOpen);
    toggle.setAttribute("aria-expanded", String(isOpen));
    if (!isOpen) {
      holder.remove();
      return;
    }
    section.append(holder);
    versions.fill(holder, project);
  };
  const toggle = button("history-toggle", "", () => {
    if (!unfolded.delete(project)) unfolded.add(project);
    show();
  });
  toggle.append(icon("history", "projects-icon history-toggle-icon"), el("span", "history-toggle-label", "History"));
  section.append(toggle);
  show();
  return section;
}
