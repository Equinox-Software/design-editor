// The line of a project about its git provider.

import type { RemoteInfo } from "../../api/remotes.ts";
import { m } from "../../paraglide/messages.js";
import { shortAddress, webAddress } from "../../shared/git-hosts.ts";
import { CODEBASE_PATH } from "../../ui/classes.ts";
import { el } from "../../ui/dom.ts";
import { type Glyph, glyphButton } from "../../ui/glyphs.ts";

export interface GitRowActions {
  setUp(): void;
  push(): void;
  pull(): void;
}

const ROW =
  "project-git hidden flex items-center gap-1 min-w-0 [&_.codebase-label]:mr-1 [.settings-row_&]:justify-end [.settings-row_&]:[&_.codebase-label]:hidden";
const STATE = "flex-none ml-auto pl-1 text-xs whitespace-nowrap";

export const gitRow = (): HTMLElement => el("div", ROW);

const rowLabel = (): HTMLElement => el("span", "codebase-label flex-none min-w-17 text-muted text-sm", "Git");

const action = (glyph: Glyph, label: string, title: string, run: () => void): HTMLButtonElement => glyphButton("btn btn-link btn-xs", glyph, label, title, run);

function addressOf(url: string, branch: string): HTMLElement {
  const web = webAddress(url);
  const address = el(web ? "a" : "code", CODEBASE_PATH, shortAddress(url));
  if (web) Object.assign(address, { href: web, target: "_blank", rel: "noreferrer" });
  address.title = m.git_address_title({ address: url, branch });
  return address;
}

function stateOf({ ahead, behind }: RemoteInfo, isBusy: boolean): HTMLElement {
  if (isBusy) return el("span", `${STATE} text-muted loading`, m.git_working());
  if (ahead > 0) return el("span", `${STATE} text-primary`, m.git_to_push({ count: ahead }));
  return el("span", `${STATE} text-muted`, behind > 0 ? m.git_to_get({ count: behind }) : m.git_current());
}

/** Shows what is known; nothing when that is nothing. */
export function fillGitRow(row: HTMLElement, project: string, info: RemoteInfo | null, isBusy: boolean, { setUp, push, pull }: GitRowActions): void {
  row.classList.toggle("hidden", info === null);
  if (!info) return;
  if (!info.url) {
    row.replaceChildren(rowLabel(), el("span", "text-muted text-sm", m.git_local()), action("upload", m.git_set_up(), m.git_set_up(), setUp));
    return;
  }
  const exchanges = [
    action("upload", m.git_push(), m.git_push_title({ project, branch: info.branch }), push),
    action("pull", m.git_pull(), m.git_pull_title(), pull),
  ];
  for (const button of exchanges) button.disabled = isBusy;
  row.replaceChildren(
    rowLabel(),
    addressOf(info.url, info.branch),
    stateOf(info, isBusy),
    ...exchanges,
    action("pencil", m.projects_change(), m.git_change_title(), setUp),
  );
}
