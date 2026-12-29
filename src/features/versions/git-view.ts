// Pushing the versions of a project to a git provider: the line in the project
// panel, the dialog that sets it up, and the push after a save.

import { errorMessage } from "../../shared/text.ts";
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

const versions = (count: number): string => `${count} ${count === 1 ? "version" : "versions"}`;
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
      const done = [...(result.pulled > 0 ? [`got ${versions(result.pulled)}`] : []), ...(result.pushed > 0 ? [`pushed ${versions(result.pushed)}`] : [])];
      if (done.length > 0) hooks.toast(`${project}: ${done.join(", ")}`, "success");
      else if (!isQuiet) hooks.toast(`${project} is up to date`);
      if (result.pulled > 0) hooks.pulled(project);
    } catch (cause) {
      hooks.toast(`Could not ${action === "push" ? "push" : "get"} ${project}: ${errorMessage(cause)}`, "error");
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
        el("span", "codebase-label", "Git"),
        el("span", "codebase-none", "Only on this computer"),
        glyphButton("btn btn-link btn-xs", "upload", "Push to a git provider", "Push to a git provider", () => void setUp(project)),
      );
      return;
    }
    const web = webAddress(value.url);
    const address = el(web ? "a" : "code", "codebase-path", shortAddress(value.url));
    if (web) Object.assign(address, { href: web, target: "_blank", rel: "noreferrer" });
    address.title = `${value.url}, branch ${value.branch}`;
    const isBusy = busy.has(project);
    const state = isBusy ? "Working…" : value.ahead > 0 ? `${value.ahead} to push` : value.behind > 0 ? `${value.behind} to get` : "Up to date";
    const push = glyphButton(
      "btn btn-link btn-xs",
      "upload",
      "Push",
      `Push the versions of ${project} to ${value.branch}`,
      () => void exchange(project, "push"),
    );
    const pull = glyphButton("btn btn-link btn-xs", "pull", "Get changes", "Get what others pushed", () => void exchange(project, "pull"));
    for (const button of [push, pull]) button.disabled = isBusy;
    row.replaceChildren(
      el("span", "codebase-label", "Git"),
      address,
      el("span", `git-state${isBusy ? " loading" : value.ahead > 0 ? " waiting" : ""}`, state),
      push,
      pull,
      glyphButton("btn btn-link btn-xs", "pencil", "Change", "Change the repository or branch", () => void setUp(project)),
    );
  };

  const setUp = async (project: string): Promise<void> => {
    const current = await info(project);
    if (!current) return hooks.toast("Pushing works when the editor runs on this computer", "warning");
    const dialog = el("dialog", "ask git-setup");
    dialog.setAttribute("aria-label", `Push ${project} to a git provider`);
    const form = el("form");
    const start = current.url ?? current.suggested ?? "";
    let host: GitHost = start ? hostOf(start) : "github";

    const field = (label: string, value: string): { wrap: HTMLLabelElement; input: HTMLInputElement } => {
      const wrap = el("label", "track-field");
      const input = el("input", "input input-sm");
      Object.assign(input, { type: "text", value, required: true, spellcheck: false });
      wrap.append(el("span", "", label), input);
      return { wrap, input };
    };
    const url = field("Address of the repository", start);
    const branch = field("Branch", current.branch);
    const auto = el("label", "settings-row");
    const autoInput = el("input", "toggle toggle-sm");
    Object.assign(autoInput, { type: "checkbox", checked: current.autoPush });
    autoInput.setAttribute("role", "switch");
    auto.append(el("span", "settings-label", "Push after every save"), autoInput);

    const hosts = el("div", "seg");
    hosts.setAttribute("role", "group");
    hosts.setAttribute("aria-label", "Git provider");
    const create = el("a", "btn btn-link btn-xs", "Create an empty repository");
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

    const status = el("p", "track-note");
    status.setAttribute("role", "status");
    const foot = el("footer");
    const stop = el("button", "btn btn-outline btn-error btn-sm", "Stop pushing");
    const cancel = el("button", "btn btn-outline btn-sm", "Cancel");
    const save = el("button", "btn btn-primary btn-sm", "Save and push");
    for (const button of [stop, cancel]) button.type = "button";
    stop.classList.toggle("hidden", !current.url);
    foot.append(stop, cancel, save);
    form.append(
      el("h2", "", `Push ${project}`),
      hosts,
      url.wrap,
      create,
      branch.wrap,
      auto,
      el("p", "track-note", "Every saved version is pushed. Git signs in as it does in your terminal; Slate stores no password or token."),
      status,
      foot,
    );
    dialog.append(form);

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
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      void act(async () => {
        say(status, "Pushing… Your git may ask you to sign in.", "info");
        const settings = { url: url.input.value.trim(), branch: branch.input.value.trim(), autoPush: autoInput.checked };
        learn(project, await apiRequest<RemoteInfo>(request, remoteUrl(project), sendJson("PUT", settings)));
        const result = await apiRequest<RemoteInfo & { pulled: number }>(request, remoteUrl(project, "/push"), { method: "POST" });
        learn(project, result);
        hooks.toast(`${project} is pushed to ${result.branch}`, "success");
        if (result.pulled > 0) hooks.pulled(project);
      });
    });
    stop.addEventListener("click", () => void act(async () => learn(project, await apiRequest<RemoteInfo>(request, remoteUrl(project), { method: "DELETE" }))));
    cancel.addEventListener("click", () => dialog.close());
    dialog.addEventListener("keydown", (event) => event.stopPropagation());
    dialog.addEventListener("close", () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
    url.input.focus();
  };

  return {
    info,
    row(project) {
      const row = el("div", "project-git hidden");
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
