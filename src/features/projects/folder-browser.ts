// Picks a folder on the computer the server runs on.

import { type FolderListing, listFolders } from "../../api/projects.ts";
import { m } from "../../paraglide/messages.js";
import { safeLocalStorage } from "../../platform/design-storage.ts";
import { errorMessage } from "../../shared/text.ts";
import { alertBox } from "../../ui/alert.ts";
import { LIST_NOTE } from "../../ui/classes.ts";
import { button, el } from "../../ui/dom.ts";
import { glyph, glyphButton } from "../../ui/glyphs.ts";
import { skeleton } from "../../ui/skeleton.ts";

export interface FolderBrowser {
  element: HTMLElement;
  /** The folder currently shown, or null while loading or after an error. */
  path: () => string | null;
}

const LAST_FOLDER_KEY = "slate.last-folder";
/** Longer lists get a field to search them. */
const FILTER_FROM = 9;

const isHidden = (name: string): boolean => name.startsWith(".");

/** Picks a folder of the server, beginning where somebody last looked unless told otherwise. */
export function createFolderBrowser(request: typeof fetch, initial: string, onNavigate?: (path: string) => void): FolderBrowser {
  const element = el("div", "flex flex-col gap-2");
  const storage = safeLocalStorage();
  const remembered = storage?.getItem(LAST_FOLDER_KEY) ?? "";
  let folder: FolderListing | null = null;
  let error: string | null = null;
  let isHiddenShown = false;

  const list = async (path: string): Promise<FolderListing> => {
    try {
      return await listFolders(path || remembered, request);
    } catch (cause) {
      // The remembered folder may be gone by now.
      if (path || !remembered) throw cause;
      return listFolders("", request);
    }
  };

  const browse = async (path: string, isFirst = false): Promise<void> => {
    error = null;
    const hadFocus = element.contains(document.activeElement);
    try {
      folder = await list(path);
      if (!isFirst) storage?.setItem(LAST_FOLDER_KEY, folder.path);
      onNavigate?.(folder.path);
    } catch (cause) {
      error = errorMessage(cause);
    }
    render();
    if (hadFocus) element.querySelector<HTMLElement>(".folder-filter, .folder-row, .folder-path")?.focus();
  };

  const drawBar = (): HTMLElement => {
    const up = glyphButton("btn btn-outline btn-sm", "up", m.projects_folder_up(), m.projects_folder_up_title(), () => {
      if (folder?.parent) void browse(folder.parent);
    });
    up.disabled = !folder?.parent;
    const path = el("input", "input input-sm folder-path flex-1 font-mono");
    path.value = folder?.path ?? "";
    path.spellcheck = false;
    path.setAttribute("aria-label", m.projects_folder_path());
    path.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      void browse(path.value);
    });
    const bar = el("div", "flex items-center gap-2");
    bar.append(up, path);
    return bar;
  };

  const drawFolders = ({ dirs, designs }: FolderListing): HTMLElement[] => {
    const rows = el("div", "flex flex-col border border-base-300 rounded-lg bg-base-200 max-h-55 overflow-auto");
    const shown = dirs.filter(({ name }) => isHiddenShown || !isHidden(name));
    const fill = (query: string): void => {
      const found = shown.filter(({ name }) => name.toLowerCase().includes(query.trim().toLowerCase()));
      rows.replaceChildren(
        ...found.map((dir) => {
          const row = button(
            "folder-row flex flex-none items-center gap-2 text-left border-0 bg-transparent py-1.5 px-2.5 text-sm text-base-content border-t border-t-base-300 [&_.glyph]:flex-none [&_.glyph]:text-muted hover:bg-base-100 hover:text-primary focus-visible:bg-base-100 focus-visible:text-primary control-motion press",
            "",
            () => void browse(dir.path),
          );
          row.append(glyph("folder"), el("span", "", dir.name));
          return row;
        }),
      );
      if (found.length === 0) rows.append(el("div", LIST_NOTE, shown.length === 0 ? m.projects_folder_empty() : m.projects_folder_no_match()));
    };
    fill("");

    const foot = el("div", "flex justify-between gap-2 min-h-4 text-muted text-xs");
    foot.append(el("span", "", designs > 0 ? m.projects_folder_designs({ count: designs }) : ""));
    const hidden = dirs.filter(({ name }) => isHidden(name)).length;
    if (hidden > 0) {
      const toggle = button(
        "p-0 bg-transparent text-primary [font:inherit] underline underline-offset-2",
        isHiddenShown ? m.projects_folder_hide_hidden() : m.projects_folder_show_hidden({ count: hidden }),
        () => {
          isHiddenShown = !isHiddenShown;
          render();
        },
      );
      foot.append(toggle);
    }
    if (shown.length < FILTER_FROM) return [rows, foot];
    const filter = el("input", "input input-sm folder-filter");
    Object.assign(filter, { type: "search", placeholder: m.projects_folder_search(), spellcheck: false });
    filter.setAttribute("aria-label", m.projects_folder_search());
    filter.addEventListener("input", () => fill(filter.value));
    filter.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      rows.querySelector<HTMLButtonElement>(".folder-row")?.click();
    });
    return [filter, rows, foot];
  };

  const render = (): void => {
    element.replaceChildren(drawBar());
    if (error) element.append(alertBox("error", error));
    else if (folder) element.append(...drawFolders(folder));
    else element.append(skeleton("folders"));
  };

  render();
  void browse(initial, true);
  return { element, path: () => (error ? null : (folder?.path ?? null)) };
}
