// The settings of a project: its framework, look, code and running app.

import { disconnectCodebase, type ProjectInfo, setProjectFramework, setProjectLiveUrl } from "../../api/projects.ts";
import { type Framework, frameworkLabel, FRAMEWORKS } from "../../core/components/components.ts";
import type { Look } from "../../core/components/looks.ts";
import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import { CODEBASE_PATH } from "../../ui/classes.ts";
import { button, el, option } from "../../ui/dom.ts";
import { type Glyph, glyphButton, showGlyph } from "../../ui/glyphs.ts";
import { lookSelect } from "../../ui/look-select.ts";
import { openCodebasePicker } from "./codebase-picker.ts";
import type { ProjectsContext } from "./context.ts";

export type SetLook = (project: string, look: Look | null) => Promise<void>;

const ROW = "grid grid-cols-[68px_minmax(0,1fr)] items-center gap-2 min-w-0 m-0 py-1.5 px-0 text-xs text-muted";
const LABEL = "codebase-label flex-none min-w-17 text-muted text-sm";

function settingRow(className: string, label: string, control: HTMLElement): HTMLElement {
  const row = el("div", `${className} ${ROW}`);
  row.append(el("span", LABEL, label), control);
  return row;
}

const nothingYet = (text: string): HTMLElement => el("span", "text-muted text-sm", text);

const addLink = (name: Glyph, label: string, run: () => void): HTMLElement => glyphButton("btn btn-link btn-xs", name, label, label, run);

function changeLink(label: string, hint: string, run: () => void): HTMLElement {
  const change = button("btn btn-link btn-xs", "", run);
  showGlyph(change, "pencil", label, hint);
  return change;
}

/** Chooses the framework of a project, after a warning about components the new one lacks. */
export function frameworkSelect({ request, hooks, reload }: ProjectsContext, project: ProjectInfo): HTMLSelectElement {
  let current = project.framework ?? "mui";
  const select = el("select", "select select-xs project-framework w-full");
  select.setAttribute("aria-label", m.projects_framework_of({ project: project.name }));
  select.title = m.projects_framework_title();
  select.append(...FRAMEWORKS.map(({ id, label }) => option(id, label)));
  select.value = current;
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
      hooks.toast(m.projects_framework_set({ project: project.name, framework: frameworkLabel(framework) }), "success");
      await reload();
    } catch (cause) {
      select.value = current;
      hooks.toast(m.projects_framework_failed({ error: errorMessage(cause) }), "error");
    } finally {
      select.disabled = false;
    }
  });
  return select;
}

function lookRow(project: ProjectInfo, setLook: SetLook): HTMLElement {
  const row = el("label", "flex items-center gap-2 py-1.5 px-0 text-muted");
  row.append(
    el("span", LABEL, m.projects_look()),
    lookSelect(project.look ?? null, (chosen) => void setLook(project.name, chosen), m.projects_look_unset()),
  );
  return row;
}

function disconnectButton({ request, hooks, reload }: ProjectsContext, project: string): HTMLElement {
  const disconnect = button("btn btn-link btn-error btn-xs", "", async () => {
    try {
      await disconnectCodebase(project, request);
      hooks.toast(m.projects_codebase_disconnected({ project }));
      await reload();
    } catch (cause) {
      hooks.toast(m.projects_codebase_disconnect_failed({ error: errorMessage(cause) }), "error");
    }
  });
  showGlyph(disconnect, "unlink", m.track_disconnect(), m.projects_codebase_disconnect());
  return disconnect;
}

function codebaseRow(context: ProjectsContext, { name, codebase }: ProjectInfo): HTMLElement {
  const choose = (): void => openCodebasePicker(context, name, codebase?.path ?? "");
  const value = el("div", "flex items-center gap-y-1 gap-x-1.5 min-w-0");
  if (codebase) {
    const path = el("code", CODEBASE_PATH, codebase.path);
    path.title = codebase.path;
    const actions = el("span", "project-row-actions inline-flex items-center flex-none gap-px");
    actions.append(changeLink(m.projects_change(), m.projects_codebase_change(), choose), disconnectButton(context, name));
    value.append(path);
    if (!codebase.exists) value.append(el("span", "flex-none text-warning text-xs font-semibold uppercase tracking-[0.04em]", m.projects_codebase_missing()));
    value.append(actions);
  } else value.append(nothingYet(m.projects_codebase_none()), addLink("link", m.projects_codebase_connect(), choose));
  return settingRow("project-codebase", m.projects_codebase(), value);
}

/** Asks where the running app is; `body` is back when somebody closes it. */
function editAddress(body: HTMLElement, project: string, url: string, save: (url: string) => void): void {
  const input = el("input", "input input-xs code-filter flex-1 min-w-0");
  Object.assign(input, { type: "text", placeholder: "http://localhost:3000", value: url, spellcheck: false });
  input.setAttribute("aria-label", m.projects_live_address_of({ project }));
  const submit = el("button", "btn btn-outline btn-xs", m.cmd_save());
  submit.type = "submit";
  const form = el("form", "project-live-form flex items-center gap-1 min-w-0");
  form.append(
    input,
    submit,
    glyphButton("btn btn-ghost btn-xs", "close", m.close(), m.close(), () => form.replaceWith(body)),
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    save(input.value);
  });
  body.replaceWith(form);
  input.focus();
}

/** Opens the running web app, or asks where it runs. */
function liveRow({ request, hooks, reload }: ProjectsContext, { name, liveUrl }: ProjectInfo): HTMLElement {
  const body = el("div", "project-live-value flex items-center flex-wrap gap-y-1 gap-x-1.5 min-w-0");
  const save = async (url: string): Promise<void> => {
    try {
      await setProjectLiveUrl(name, url, request);
      await reload();
    } catch (cause) {
      hooks.toast(errorMessage(cause), "error");
    }
  };
  const edit = (): void => editAddress(body, name, liveUrl ?? "", (url) => void save(url));
  if (liveUrl) {
    const address = el("code", `${CODEBASE_PATH} project-live-url`, liveUrl);
    address.title = liveUrl;
    body.append(
      glyphButton("btn btn-outline btn-xs", "play", m.projects_live_open(), m.projects_live_open(), () => hooks.openLive?.(liveUrl)),
      address,
      changeLink(m.projects_live_change(), m.projects_live_change(), edit),
    );
  } else body.append(nothingYet(m.projects_live_none()), addLink("plus", m.projects_live_add(), edit));
  return settingRow("project-live", m.projects_live(), body);
}

export function projectSettings(context: ProjectsContext, project: ProjectInfo, setLook: SetLook): HTMLElement {
  const { gitRow, openLive } = context.hooks;
  const settings = el("div", "project-details flex flex-col min-w-0");
  settings.append(
    ...(gitRow ? [gitRow(project.name)] : []),
    settingRow("project-settings", m.settings_framework(), frameworkSelect(context, project)),
    lookRow(project, setLook),
    codebaseRow(context, project),
    ...(openLive ? [liveRow(context, project)] : []),
  );
  return settings;
}
