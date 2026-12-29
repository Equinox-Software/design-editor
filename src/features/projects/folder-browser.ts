// Picks a folder on the computer the server runs on.

import { type FolderListing, listFolders } from "../../api/projects.ts";
import { errorMessage } from "../../shared/text.ts";
import { alertBox } from "../../ui/alert.ts";
import { el } from "../../ui/dom.ts";
import { showGlyph } from "../../ui/glyphs.ts";
import { skeleton } from "../../ui/skeleton.ts";

export interface FolderBrowser {
  element: HTMLElement;
  /** The folder currently shown, or null while loading or after an error. */
  path: () => string | null;
}

/** Picks a folder of the server: a path bar, an up button and the folder list. */
export function createFolderBrowser(request: typeof fetch, initial: string, onNavigate?: (path: string) => void): FolderBrowser {
  const element = el("div", "folder-browser");
  let folder: FolderListing | null = null;
  let error: string | null = null;

  const browse = async (path: string): Promise<void> => {
    error = null;
    try {
      folder = await listFolders(path, request);
      onNavigate?.(folder.path);
    } catch (cause) {
      error = errorMessage(cause);
    }
    render();
  };

  const render = (): void => {
    element.replaceChildren();
    const bar = el("div", "folder-bar");
    const up = el("button", "btn btn-outline btn-sm");
    showGlyph(up, "up", "Up", "One folder up");
    up.type = "button";
    up.disabled = !folder?.parent;
    up.addEventListener("click", () => {
      if (folder?.parent) void browse(folder.parent);
    });
    const path = el("input", "input input-sm folder-path");
    path.value = folder?.path ?? "";
    path.spellcheck = false;
    path.setAttribute("aria-label", "Folder path");
    path.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      void browse(path.value);
    });
    bar.append(up, path);
    element.appendChild(bar);

    if (error) {
      element.appendChild(alertBox("error", error));
      return;
    }
    if (!folder) {
      element.appendChild(skeleton("folders"));
      return;
    }
    const dirs = el("div", "folder-list");
    if (folder.dirs.length === 0) dirs.appendChild(el("div", "projects-note", "No subfolders - use this folder."));
    for (const dir of folder.dirs) {
      const row = el("button", "folder-row", dir.name);
      row.type = "button";
      row.addEventListener("click", () => void browse(dir.path));
      dirs.appendChild(row);
    }
    element.appendChild(dirs);
  };

  void browse(initial);
  return { element, path: () => folder?.path ?? null };
}
