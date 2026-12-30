// The translated texts of a codebase.

import { isMessageFile, mergeMessageFiles, messagesLanguage, type Messages } from "../src/core/format/i18n.ts";
import { folderOf, sharedFolders } from "./paths.ts";
import type { SourceFiles } from "./source-files.ts";

/** Languages the texts exist in, besides the default ones. */
export function messageLanguages(paths: string[]): string[] {
  const languages = paths.filter((path) => path.endsWith(".properties") || isMessageFile(path)).map(messagesLanguage);
  return [...new Set(languages.flatMap((language) => language || []))].sort();
}

/** Texts for a screen: every catalog in a messages folder, those closest to its file last. */
export function messagesFor(files: SourceFiles, file: string, language: string): Messages {
  const catalogs = files.paths.filter(isMessageFile);
  const folders = [...new Set(catalogs.map(folderOf))].sort((a, b) => sharedFolders(a, file) - sharedFolders(b, file));
  const read = (path: string): string => files.text(path);
  return Object.assign(
    {},
    ...folders.map((folder) =>
      mergeMessageFiles(
        catalogs.filter((path) => folderOf(path) === folder),
        language,
        read,
      ),
    ),
  ) as Messages;
}
