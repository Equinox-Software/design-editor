// What is new in this version: greets with it after an update, and keeps it for the commands.

import type { StorageLike } from "../../platform/design-storage.ts";
import { greetWithNews, type News, readNews, showWhatsNew } from "./whats-new.ts";

export interface NewsOffer {
  /** Shows the newest changes; null until they are read, or when there is nothing to tell. */
  readonly show: (() => void) | null;
  /** Reads the news, and shows what this browser has not shown yet. */
  greet(isFirstRun: boolean): Promise<void>;
}

export function createNews(storage: StorageLike | null, openChangelog: () => void): NewsOffer {
  let news: News | null = null;
  return {
    get show() {
      const latest = news?.latest;
      return latest ? () => void showWhatsNew(latest, { openChangelog }) : null;
    },
    async greet(firstRun) {
      news = await readNews();
      if (news) greetWithNews(news, { storage, openChangelog, firstRun });
    },
  };
}
