// The newest version of the page, kept in the browser. The file on disk stays
// as it is: when it opens and a newer page is kept, it hands over to that one.

import { isNewer, type Version } from "../core/product/updates.ts";
import { openDatabase, requestResult, transactionDone } from "./design-storage.ts";

const MARK = "slate.page";
const BROKEN = "slate.page.broken";
const DATABASE = "slate-page";
const STORE = "pages";
/** A kept page that did not come up this often is thrown away. */
const MOST_STARTS = 3;

interface Mark extends Version {
  /** How often it was opened since it last came up. */
  starts: number;
}

function readMark(): Mark | null {
  try {
    const { commit, date, starts } = JSON.parse(localStorage.getItem(MARK) ?? "null") as Mark;
    return typeof commit === "string" && typeof date === "string" ? { commit, date, starts: Number(starts) || 0 } : null;
  } catch {
    return null;
  }
}

const writeMark = (mark: Mark): void => localStorage.setItem(MARK, JSON.stringify(mark));

async function change(run: (store: IDBObjectStore) => void): Promise<void> {
  const database = await openDatabase(indexedDB, DATABASE, STORE);
  try {
    const transaction = database.transaction(STORE, "readwrite");
    run(transaction.objectStore(STORE));
    await transactionDone(transaction);
  } finally {
    database.close();
  }
}

export async function readKeptPage({ commit }: Version): Promise<string> {
  const database = await openDatabase(indexedDB, DATABASE, STORE);
  try {
    const page: unknown = await requestResult(database.transaction(STORE, "readonly").objectStore(STORE).get(commit));
    if (typeof page !== "string") throw new Error("The kept page is gone");
    return page;
  } finally {
    database.close();
  }
}

export const keptVersion = (): Version | null => readMark();

/** The version that was given up because it did not come up. */
export function brokenVersion(): string | null {
  try {
    return localStorage.getItem(BROKEN);
  } catch {
    return null;
  }
}

/** Keeps a page in place of the one before. It is there from the next time the file opens. */
export async function keepPage({ commit, date }: Version, page: string): Promise<void> {
  await change((store) => {
    store.clear();
    store.put(page, commit);
  });
  writeMark({ commit, date, starts: 0 });
}

export async function dropPage(): Promise<void> {
  localStorage.removeItem(MARK);
  await change((store) => void store.clear());
}

/** Tells that the page came up. A kept page that the file on disk has overtaken is dropped. */
export function pageCameUp(own: Version): void {
  const mark = readMark();
  if (!mark) return;
  if (mark.commit === own.commit) writeMark({ ...mark, starts: 0 });
  else void dropPage().catch(() => {});
}

/** Runs in the head of the file, before anything of it is shown. */
export function openKeptPage(own: Version): void {
  const mark = readMark();
  if (!mark || !isNewer(mark, own)) return;
  if (mark.starts >= MOST_STARTS) {
    localStorage.setItem(BROKEN, mark.commit);
    void dropPage().catch(() => {});
    return;
  }
  writeMark({ ...mark, starts: mark.starts + 1 });
  // What follows in the file becomes text nobody sees instead of a page that starts.
  document.write("<plaintext hidden>");
  readKeptPage(mark).then(
    (page) => {
      document.open();
      document.write(page);
      document.close();
    },
    () => {
      localStorage.removeItem(MARK);
      location.reload();
    },
  );
}
