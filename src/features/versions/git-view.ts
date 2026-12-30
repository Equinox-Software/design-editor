// Pushing the versions of a project to a git provider: the line in the project
// panel, the dialog that sets it up, and the push after a save.

import { exchangeVersions, forgetRemote, type RemoteInfo, setRemote } from "../../api/remotes.ts";
import { m } from "../../paraglide/messages.js";
import { createGitRemotes, type RemotesHost } from "./git-remotes.ts";
import { fillGitRow, gitRow } from "./git-row.ts";
import { openGitSetup } from "./git-setup.ts";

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

export interface GitHooks extends RemotesHost {
  /** Called before a push; may install Git. */
  prepare?: () => Promise<void>;
}

const AUTO_PUSH_DELAY = 5000;

export function createGitView(hooks: GitHooks, request: typeof fetch = fetch): GitView {
  /** The project panel and the settings may both show one. */
  const rows = new Map<string, HTMLElement[]>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  const draw = async (project: string): Promise<void> => {
    const info = await remotes.info(project);
    for (const row of rows.get(project) ?? [])
      fillGitRow(row, project, info, remotes.isBusy(project), {
        setUp: () => void setUp(project),
        push: () => void remotes.exchange(project, "push"),
        pull: () => void remotes.exchange(project, "pull"),
      });
  };
  const remotes = createGitRemotes(hooks, request, (project) => void draw(project));

  const setUp = async (project: string): Promise<void> => {
    const current = await remotes.info(project);
    if (!current) return hooks.toast(m.git_only_local(), "warning");
    openGitSetup(project, current, {
      async save(settings) {
        remotes.learn(project, await setRemote(project, settings, request));
        const result = await exchangeVersions(project, "push", request);
        remotes.learn(project, result);
        hooks.toast(m.git_done({ project, branch: result.branch }), "success");
        if (result.pulled > 0) hooks.pulled(project);
      },
      stop: async () => remotes.learn(project, await forgetRemote(project, request)),
    });
  };

  const pushWhenWanted = async (project: string): Promise<void> => {
    const info = await remotes.info(project);
    if (info?.autoPush && info.ahead > 0) await remotes.exchange(project, "push", true);
  };

  return {
    info: remotes.info,
    row(project) {
      const row = gitRow();
      rows.set(project, [...(rows.get(project) ?? []).filter((other) => other.isConnected), row]);
      void draw(project);
      return row;
    },
    setUp,
    async push(project) {
      await hooks.prepare?.();
      return (await remotes.info(project))?.url ? remotes.exchange(project, "push") : setUp(project);
    },
    saved(project) {
      remotes.forget(project);
      void draw(project);
      clearTimeout(timers.get(project));
      timers.set(
        project,
        setTimeout(() => {
          timers.delete(project);
          void pushWhenWanted(project);
        }, AUTO_PUSH_DELAY),
      );
    },
  };
}
