// What the computer does for the updates of a page from disk, as the setup
// writes it down beside the page. Pure data.

export const HELPER_FILE = "slate-helper.html";
/** Links of this form start the helper. */
export const HELPER_LINK = "slate-update";
export type HelperTask = "fetch" | "on" | "off";

export interface UpdateHelper {
  /** Whether the computer looks for a new version every day. */
  isDaily: boolean;
  /** Whether a link can start it. */
  hasLink: boolean;
  /** When it last finished a task, as ISO 8601. */
  at: string;
  /** When it last got the newest version. */
  fetchedAt: string | null;
  /** Why the last task did not work. */
  problem: string | null;
}

export const helperLink = (task: HelperTask): string => `${HELPER_LINK}:${task}`;

/** What a link asks for. Browsers may add a slash to it. */
export const readHelperLink = (link: string): HelperTask | null =>
  (/^slate-update:(?:\/\/)?(fetch|on|off)\/?$/.exec(link)?.[1] as HelperTask | undefined) ?? null;

export function readHelper(raw: unknown): UpdateHelper | null {
  const { isDaily, hasLink, at, fetchedAt = null, problem = null } = (raw ?? {}) as Partial<UpdateHelper>;
  const isText = (value: unknown): boolean => value === null || typeof value === "string";
  return typeof isDaily === "boolean" && typeof hasLink === "boolean" && typeof at === "string" && isText(fetchedAt) && isText(problem)
    ? { isDaily, hasLink, at, fetchedAt, problem }
    : null;
}
