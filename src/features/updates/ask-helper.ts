// Lets the helper on this computer do something, and waits for its answer.

import { HELPER_FILE, type HelperTask, helperLink, readHelper, type UpdateHelper } from "../../core/product/update-helper.ts";
import type { ReadFiles } from "./await-package.ts";

export const findHelper = async (folder: string, read: ReadFiles): Promise<UpdateHelper | null> => readHelper((await read([folder + HELPER_FILE]))[0]);

export interface AskHelperOptions {
  task: HelperTask;
  /** The folder of the page, where the helper writes its answer. */
  folder: string;
  read: ReadFiles;
  /** Opens the link that starts the helper. */
  open(link: string): void;
  signal?: AbortSignal;
  timing?: { every: number; atMost: number };
}

const TIMING = { every: 1000, atMost: 120_000 };

/** What the helper says when it is done; null when it did not answer. */
export async function askHelper({ task, folder, read, open, signal, timing = TIMING }: AskHelperOptions): Promise<UpdateHelper | null> {
  const before = await findHelper(folder, read);
  open(helperLink(task));
  const end = Date.now() + timing.atMost;
  while (!signal?.aborted && Date.now() < end) {
    await new Promise((done) => setTimeout(done, timing.every));
    const now = await findHelper(folder, read);
    if (now && now.at !== before?.at) return now;
  }
  return null;
}
