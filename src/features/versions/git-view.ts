// Pushing the versions of a project to a git provider: the line in the project
// panel, the dialog that sets it up, and the push after a save.

import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import { createDialog } from "../../ui/dialog.ts";
import { CODEBASE_PATH, SEGMENTS, SETTINGS_LABEL, SETTINGS_ROW } from "../../ui/classes.ts";
import { el } from "../../ui/dom.ts";
import { say, type Toast } from "../../ui/alert.ts";
import { GIT_HOSTS, hostOf, shortAddress, webAddress, type GitHost } from "../../shared/git-hosts.ts";
import { glyphButton } from "../../ui/glyphs.ts";
import { apiRequest, sendJson } from "../../api/http.ts";
import { projectUrl } from "../../api/projects.ts";

export interface RemoteInfo {
  url: string | null;
  suggested: string | null;
  branch: string;
  autoPush: boolean;
  ahead: number;
  behind: number;
}

export interface GitView {
  /** Where a project is pushed to; null when that cannot be told, as on a hosted page. */
  info(project: string): Promise<RemoteInfo | null>;
  /** A line about it, which keeps itself up to date. */
  row(project: string): HTMLElement;
  setUp(project: string): Promise<void>;
  push(project: string): Promise<void>;
  /** A design was saved: updates the counts and pushes when the project wants that. */
  saved(project: string): void;
}

export interface GitHooks {
  toast: Toast;
  /** Called before a push; may install Git. */
  prepare?: () => Promise<void>;
  /** Files of the project were changed by what others pushed. */
  pulled(project: string): void;
}

const AUTO_PUSH_DELAY = 5000;

const remoteUrl = (project: string, action = ""): string => projectUrl(project, `/remote${action}`);

export function createGitView(hooks: GitHooks, request: typeof fetch = fetch): GitView {
  const known = new Map<string, Promise<RemoteInfo | null>>();
  /** The project panel and the settings may both show one. */
  const rows = new Map<string, HTMLElement[]>();
  const busy = new Set<string>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  const info = (project: string): Promise<RemoteInfo | null> => {
    let found = known.get(project);
    if (!found)
      known.set(
        project,
        (found = apiRequest<RemoteInfo>(request, remoteUrl(project)).catch(() => {
          // Git may be installed later.
          known.delete(project);
          return null;
        })),
      );
    return found;
  };

  const learn = (project: string, value: RemoteInfo): void => {
    known.set(project, Promise.resolve(value));
    void draw(project);
  };

  const exchange = async (project: string, action: "push" | "pull", isQuiet = false): Promise<void> => {
    if (busy.has(project)) return;
    busy.add(project);
    void draw(project);
    try {
      const result = await apiRequest<RemoteInfo & { pushed: number; pulled: number }>(request, remoteUrl(project, `/${action}`), { method: "POST" });
      learn(project, result);
      const done = [
        ...(result.pulled > 0 ? [m.git_got({ count: result.pulled })] : []),
        ...(result.pushed > 0 ? [m.git_pushed({ count: result.pushed })] : []),
      ];
      if (done.length > 0) hooks.toast(`${project}: ${done.join(", ")}`, "success");
      else if (!isQuiet) hooks.toast(m.git_up_to_date({ project }));
      if (result.pulled > 0) hooks.pulled(project);
    } catch (cause) {
      const failed = action === "push" ? m.git_push_failed : m.git_pull_failed;
      hooks.toast(failed({ project, error: errorMessage(cause) }), "error");
    } finally {
      busy.delete(project);
      void draw(project);
    }
  };

  const draw = async (project: string): Promise<void> => {
    const value = await info(project);
    for (const row of rows.get(project) ?? []) fillRow(row, project, value);
  };

  const fillRow = (row: HTMLElement, project: string, value: RemoteInfo | null): void => {
    row.classList.toggle("hidden", value === null);
    if (!value) return;
    if (!value.url) {
      row.replaceChildren(
        el("span", "codebase-label flex-none min-w-17 text-muted text-sm", "Git"),
        el("span", "text-muted text-sm", m.git_local()),
        glyphButton("btn btn-link btn-xs", "upload", m.git_set_up(), m.git_set_up(), () => void setUp(project)),
      );
      return;
    }
    const web = webAddress(value.url);
    const address = el(web ? "a" : "code", CODEBASE_PATH, shortAddress(value.url));
    if (web) Object.assign(address, { href: web, target: "_blank", rel: "noreferrer" });
    address.title = m.git_address_title({ address: value.url, branch: value.branch });
    const isBusy = busy.has(project);
    const state = isBusy
      ? m.git_working()
      : value.ahead > 0
        ? m.git_to_push({ count: value.ahead })
        : value.behind > 0
          ? m.git_to_get({ count: value.behind })
          : m.git_current();
    const push = glyphButton(
      "btn btn-link btn-xs",
      "upload",
      m.git_push(),
      m.git_push_title({ project, branch: value.branch }),
      () => void exchange(project, "push"),
    );
    const pull = glyphButton("btn btn-link btn-xs", "pull", m.git_pull(), m.git_pull_title(), () => void exchange(project, "pull"));
    for (const button of [push, pull]) button.disabled = isBusy;
    row.replaceChildren(
      el("span", "codebase-label flex-none min-w-17 text-muted text-sm", "Git"),
      address,
      el(
        "span",
        `flex-none ml-auto pl-1 text-muted text-xs whitespace-nowrap [&.waiting]:text-primary${isBusy ? " loading" : value.ahead > 0 ? " waiting" : ""}`,
        state,
      ),
      push,
      pull,
      glyphButton("btn btn-link btn-xs", "pencil", m.projects_change(), m.git_change_title(), () => void setUp(project)),
    );
  };

  const setUp = async (project: string): Promise<void> => {
    const current = await info(project);
    if (!current) return hooks.toast(m.git_only_local(), "warning");
    const start = current.url ?? current.suggested ?? "";
    let host: GitHost = start ? hostOf(start) : "github";

    const field = (label: string, value: string): { wrap: HTMLLabelElement; input: HTMLInputElement } => {
      const wrap = el("label", "flex flex-col gap-1 text-muted text-sm");
      const input = el("input", "input input-sm");
      Object.assign(input, { type: "text", value, required: true, spellcheck: false });
      wrap.append(el("span", "", label), input);
      return { wrap, input };
    };
    const url = field(m.git_address(), start);
    const branch = field(m.git_branch(), current.branch);
    const auto = el("label", SETTINGS_ROW);
    const autoInput = el("input", "toggle toggle-sm");
    Object.assign(autoInput, { type: "checkbox", checked: current.autoPush });
    autoInput.setAttribute("role", "switch");
    auto.append(el("span", SETTINGS_LABEL, m.git_auto()), autoInput);

    const hosts = el("div", SEGMENTS);
    hosts.setAttribute("role", "group");
    hosts.setAttribute("aria-label", m.git_provider());
    const create = el("a", "btn btn-link btn-xs", m.git_create());
    Object.assign(create, { target: "_blank", rel: "noreferrer" });
    const showHost = (): void => {
      for (const button of hosts.querySelectorAll("button")) {
        button.classList.toggle("active", button.dataset.host === host);
        button.setAttribute("aria-pressed", String(button.dataset.host === host));
      }
      const { example, create: page } = GIT_HOSTS.find(({ id }) => id === host)!;
      url.input.placeholder = example;
      create.classList.toggle("hidden", page === null);
      if (page) create.href = page;
    };
    for (const { id, label } of GIT_HOSTS) {
      const button = el("button", "", label);
      button.type = "button";
      button.dataset.host = id;
      button.addEventListener("click", () => {
        host = id;
        showHost();
      });
      hosts.append(button);
    }
    url.input.addEventListener("input", () => {
      if (!url.input.value.trim()) return;
      host = hostOf(url.input.value.trim());
      showHost();
    });
    showHost();

    const status = el("p", "track-note m-0 text-muted text-sm leading-[1.5] [&_a]:text-primary");
    status.setAttribute("role", "status");
    const stop = el("button", "btn btn-outline btn-error btn-sm [.git-setup_.dialog-foot_&]:mr-auto", m.git_stop());
    const save = el("button", "btn btn-primary btn-sm", m.git_save());
    stop.type = "button";
    const dialog = createDialog({
      title: m.git_dialog({ project }),
      className:
        "git-setup [&_.dialog-body]:flex [&_.dialog-body]:flex-col [&_.dialog-body]:gap-3 [&_.settings-row]:min-h-0 [&_.settings-row]:p-0 [&_.settings-row]:text-base [&_.btn-link]:self-start [&_.btn-link]:-mt-1.5 [&_.btn-link]:text-sm [&_[role=status]]:empty:hidden",
      onSubmit: () =>
        void act(async () => {
          say(status, m.git_pushing(), "busy");
          const settings = { url: url.input.value.trim(), branch: branch.input.value.trim(), autoPush: autoInput.checked };
          learn(project, await apiRequest<RemoteInfo>(request, remoteUrl(project), sendJson("PUT", settings)));
          const result = await apiRequest<RemoteInfo & { pulled: number }>(request, remoteUrl(project, "/push"), { method: "POST" });
          learn(project, result);
          hooks.toast(m.git_done({ project, branch: result.branch }), "success");
          if (result.pulled > 0) hooks.pulled(project);
        }),
    });
    if (current.url) dialog.foot.append(stop);
    dialog.foot.append(save);
    dialog.body.append(
      hosts,
      url.wrap,
      create,
      branch.wrap,
      auto,
      el("p", "track-note m-0 text-muted text-sm leading-[1.5] [&_a]:text-primary", m.git_sign_in_note()),
      status,
    );

    const act = async (work: () => Promise<void>): Promise<void> => {
      for (const button of [stop, save]) button.disabled = true;
      try {
        await work();
        dialog.close();
      } catch (cause) {
        say(status, errorMessage(cause), "error");
      } finally {
        for (const button of [stop, save]) button.disabled = false;
      }
    };
    stop.addEventListener("click", () => void act(async () => learn(project, await apiRequest<RemoteInfo>(request, remoteUrl(project), { method: "DELETE" }))));
    dialog.open(url.input);
  };

  return {
    info,
    row(project) {
      const row = el(
        "div",
        "project-git hidden flex items-center gap-1 min-w-0 [&_.codebase-label]:mr-1 [.settings-row_&]:justify-end [.settings-row_&]:[&_.codebase-label]:hidden",
      );
      rows.set(project, [...(rows.get(project) ?? []).filter((other) => other.isConnected), row]);
      void draw(project);
      return row;
    },
    setUp,
    async push(project) {
      await hooks.prepare?.();
      return (await info(project))?.url ? exchange(project, "push") : setUp(project);
    },
    saved(project) {
      known.delete(project);
      void draw(project);
      clearTimeout(timers.get(project));
      timers.set(
        project,
        setTimeout(() => {
          timers.delete(project);
          void info(project).then((value) => (value?.autoPush && value.ahead > 0 ? exchange(project, "push", true) : undefined));
        }, AUTO_PUSH_DELAY),
      );
    },
  };
}
