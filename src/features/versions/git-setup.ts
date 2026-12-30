// The dialog that says where the versions of a project are pushed to.

import type { RemoteInfo, RemoteSettings } from "../../api/remotes.ts";
import { m } from "../../paraglide/messages.js";
import { GIT_HOSTS, type GitHost, hostOf } from "../../shared/git-hosts.ts";
import { errorMessage } from "../../shared/text.ts";
import { say } from "../../ui/alert.ts";
import { SETTINGS_LABEL, SETTINGS_ROW } from "../../ui/classes.ts";
import { createDialog } from "../../ui/dialog.ts";
import { button, el } from "../../ui/dom.ts";
import { segments } from "../../ui/segments.ts";

export interface GitSetupActions {
  save(settings: RemoteSettings): Promise<void>;
  /** Pushes nowhere any more. */
  stop(): Promise<void>;
}

const DIALOG =
  "git-setup [&_.dialog-body]:flex [&_.dialog-body]:flex-col [&_.dialog-body]:gap-3 [&_.settings-row]:min-h-0 [&_.settings-row]:p-0 [&_.settings-row]:text-base [&_.btn-link]:self-start [&_.btn-link]:-mt-1.5 [&_.btn-link]:text-sm [&_[role=status]]:empty:hidden";
const NOTE = "track-note m-0 text-muted text-sm leading-[1.5] [&_a]:text-primary";

function textField(label: string, value: string): { wrap: HTMLElement; input: HTMLInputElement } {
  const wrap = el("label", "flex flex-col gap-1 text-muted text-sm");
  const input = el("input", "input input-sm");
  Object.assign(input, { type: "text", value, required: true, spellcheck: false });
  wrap.append(el("span", "", label), input);
  return { wrap, input };
}

function switchField(label: string, checked: boolean): { wrap: HTMLElement; input: HTMLInputElement } {
  const wrap = el("label", SETTINGS_ROW);
  const input = el("input", "toggle toggle-sm");
  Object.assign(input, { type: "checkbox", checked });
  input.setAttribute("role", "switch");
  wrap.append(el("span", SETTINGS_LABEL, label), input);
  return { wrap, input };
}

/** The choice of a provider, which follows the address, and the link to its page for a new repository. */
function providerParts(address: HTMLInputElement): HTMLElement[] {
  const create = el("a", "btn btn-link btn-xs", m.git_create());
  Object.assign(create, { target: "_blank", rel: "noreferrer" });
  const show = (host: GitHost): void => {
    hosts.show(host);
    const { example, create: page } = GIT_HOSTS.find(({ id }) => id === host)!;
    address.placeholder = example;
    create.classList.toggle("hidden", page === null);
    if (page) create.href = page;
  };
  const hosts = segments(m.git_provider(), GIT_HOSTS, null, show);
  address.addEventListener("input", () => {
    const typed = address.value.trim();
    if (typed) show(hostOf(typed));
  });
  show(address.value ? hostOf(address.value) : "github");
  return [hosts.element, create];
}

export function openGitSetup(project: string, current: RemoteInfo, actions: GitSetupActions): void {
  const url = textField(m.git_address(), current.url ?? current.suggested ?? "");
  const branch = textField(m.git_branch(), current.branch);
  const auto = switchField(m.git_auto(), current.autoPush);
  const [hosts, create] = providerParts(url.input);
  const status = el("p", NOTE);
  status.setAttribute("role", "status");

  const act = async (work: () => Promise<void>): Promise<void> => {
    for (const node of [stop, save]) node.disabled = true;
    try {
      await work();
      dialog.close();
    } catch (cause) {
      say(status, errorMessage(cause), "error");
    } finally {
      for (const node of [stop, save]) node.disabled = false;
    }
  };
  const stop = button("btn btn-outline btn-error btn-sm mr-auto", m.git_stop(), () => void act(actions.stop));
  const save = el("button", "btn btn-primary btn-sm", m.git_save());
  const dialog = createDialog({
    title: m.git_dialog({ project }),
    className: DIALOG,
    onSubmit: () =>
      void act(() => {
        say(status, m.git_pushing(), "busy");
        return actions.save({ url: url.input.value.trim(), branch: branch.input.value.trim(), autoPush: auto.input.checked });
      }),
  });
  if (current.url) dialog.foot.append(stop);
  dialog.foot.append(save);
  dialog.body.append(hosts, url.wrap, create, branch.wrap, auto.wrap, el("p", NOTE, m.git_sign_in_note()), status);
  dialog.open(url.input);
}
