// When Slate asks for programs that are missing: on the first start, and later
// when something needs them.

import { createSetup } from "../../features/setup/setup.ts";
import { isReview } from "../base/page.ts";
import { readLocal, writeLocal } from "../base/storage.ts";
import { m } from "../base/i18n.ts";

const ASKED_KEY = "slate.setup";

export interface ToolsSetup {
  /** Asks once per browser for everything that is missing. */
  firstStart(): Promise<void>;
  /** Asks at most once until the page is loaded again. */
  forVersions(): Promise<void>;
  forPushing(): Promise<void>;
  /** Tells whether documents can be typeset now. */
  forDocuments(): Promise<boolean>;
}

export function createToolsSetup(): ToolsSetup {
  const setup = createSetup();
  let hasAskedForGit = false;

  const askForGit = async (title: string): Promise<void> => {
    hasAskedForGit = true;
    await setup.offer(["git"], title);
  };

  return {
    async firstStart() {
      if (isReview || readLocal(ASKED_KEY)) return;
      const found = await setup.offer(["git", "latex"], m.app_setup_title());
      if (found === null) return;
      hasAskedForGit = true;
      writeLocal(ASKED_KEY, "asked");
    },
    async forVersions() {
      if (!hasAskedForGit) await askForGit(m.app_setup_versions());
    },
    forPushing: () => askForGit(m.app_setup_pushing()),
    forDocuments: async () => (await setup.offer(["latex"], m.app_setup_documents())) === true,
  };
}
