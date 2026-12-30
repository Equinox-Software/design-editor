// What is known of the git providers of the projects, and the exchange of versions with them.

import { exchangeVersions, readRemote, type RemoteInfo } from "../../api/remotes.ts";
import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import type { Toast } from "../../ui/alert.ts";

export interface GitRemotes {
  /** Where a project is pushed to; null when that cannot be told, as on a hosted page. */
  info(project: string): Promise<RemoteInfo | null>;
  learn(project: string, info: RemoteInfo): void;
  forget(project: string): void;
  isBusy(project: string): boolean;
  /** Pushes or pulls, and says what came of it; a quiet one only when there was something. */
  exchange(project: string, action: "push" | "pull", isQuiet?: boolean): Promise<void>;
}

export interface RemotesHost {
  toast: Toast;
  /** Files of the project were changed by what others pushed. */
  pulled(project: string): void;
}

/** `changed` is called when something else is known of a project. */
export function createGitRemotes(host: RemotesHost, request: typeof fetch, changed: (project: string) => void): GitRemotes {
  const known = new Map<string, Promise<RemoteInfo | null>>();
  const busy = new Set<string>();

  const info = (project: string): Promise<RemoteInfo | null> => {
    const found =
      known.get(project) ??
      readRemote(project, request).catch(() => {
        // Git may be installed later.
        known.delete(project);
        return null;
      });
    known.set(project, found);
    return found;
  };

  const learn = (project: string, value: RemoteInfo): void => {
    known.set(project, Promise.resolve(value));
    changed(project);
  };

  const exchange = async (project: string, action: "push" | "pull", isQuiet = false): Promise<void> => {
    if (busy.has(project)) return;
    busy.add(project);
    changed(project);
    try {
      const result = await exchangeVersions(project, action, request);
      learn(project, result);
      const done = [
        ...(result.pulled > 0 ? [m.git_got({ count: result.pulled })] : []),
        ...(result.pushed > 0 ? [m.git_pushed({ count: result.pushed })] : []),
      ];
      if (done.length > 0) host.toast(`${project}: ${done.join(", ")}`, "success");
      else if (!isQuiet) host.toast(m.git_up_to_date({ project }));
      if (result.pulled > 0) host.pulled(project);
    } catch (cause) {
      const failed = action === "push" ? m.git_push_failed : m.git_pull_failed;
      host.toast(failed({ project, error: errorMessage(cause) }), "error");
    } finally {
      busy.delete(project);
      changed(project);
    }
  };

  return { info, learn, forget: (project) => void known.delete(project), isBusy: (project) => busy.has(project), exchange };
}
