// What the browser remembers: the design of the last visit, snapshots of it and small choices.

import type { DesignDoc } from "../../core/design/model.ts";
import { parseDesign } from "../../core/format/parse.ts";
import { parseWithLibraries } from "../../core/format/library.ts";
import { Editor } from "../../core/editing/state.ts";
import { storedFile } from "../../features/projects/file-session.ts";
import { readProjectFile } from "../../api/projects.ts";
import { welcomeDoc } from "../../features/projects/welcome.ts";
import { createRecoveryStore } from "../../features/versions/recovery.ts";
import { createDesignStorage, indexedDbKeyValue, safeLocalStorage } from "../../platform/design-storage.ts";
import { isReview } from "./page.ts";
import { stepTexts } from "./step-texts.ts";
import { linkedDesign, unpackDesign } from "./design-link.ts";

export const browserLocal = safeLocalStorage();
const browserDatabase = (() => {
  try {
    return typeof indexedDB === "undefined" ? null : indexedDbKeyValue(indexedDB);
  } catch {
    return null;
  }
})();

export const designStorage = createDesignStorage({ local: browserLocal, backend: browserDatabase });
export const recoveryStore = createRecoveryStore({ local: browserLocal, backend: browserDatabase, limit: 6, intervalMs: 120_000 });

export function readLocal(key: string): string | null {
  try {
    return browserLocal?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function writeLocal(key: string, value: string): void {
  try {
    browserLocal?.setItem(key, value);
  } catch {
    // Storage may be full or unavailable; the choice still applies this session.
  }
}

interface InitialDesign {
  doc: DesignDoc;
  saved: string | null;
}

async function loadInitialDoc(): Promise<InitialDesign> {
  const linked = linkedDesign(location.hash);
  if (linked !== null) {
    try {
      return { doc: parseDesign(await unpackDesign(linked)), saved: null };
    } catch {
      // fall through to the saved design
    }
  }
  const stored = await designStorage.load();
  if (stored.text) {
    try {
      return { doc: parseDesign(stored.text), saved: stored.text };
    } catch {
      // fall through to the welcome design
    }
  }
  return { doc: welcomeDoc(), saved: null };
}

/** Reads a design together with the files of its project it uses. */
export async function parseInProject(project: string, path: string, text: string): Promise<DesignDoc> {
  return parseWithLibraries(text, path, async (relative) => {
    try {
      return (await readProjectFile(project, relative)).text;
    } catch {
      return null;
    }
  });
}

/** An editor with the design of the address, of the last visit, or the welcome design. */
export async function startEditor(): Promise<Editor> {
  const { doc, saved } = await loadInitialDoc();
  const editor = new Editor(doc);
  editor.stepTexts = stepTexts;
  editor.readOnly = isReview;
  // A shared link opens somebody's design, not the project file that was open here.
  if (isReview || linkedDesign(location.hash) !== null) return editor;
  editor.file = storedFile(browserLocal ?? { getItem: () => null });
  if (editor.file && saved && /^\s*use\s+"/m.test(saved)) {
    try {
      editor.doc = await parseInProject(editor.file.project, editor.file.path, saved);
    } catch {
      // Keep the parsed browser copy when the workspace is not reachable.
    }
  }
  return editor;
}
