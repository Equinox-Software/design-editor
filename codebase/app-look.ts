// What the pages of a Java app have in common: its colors, its menu and its pictures.

import type { CodeScreen } from "./code-screen.ts";
import { type AppLook, DEFAULT_LOOK, type StoredPicture } from "./java/draw/shapes.ts";
import type { JavaProject } from "./java/java-project.ts";
import type { Picture, ScreenSize } from "./java/widgets.ts";
import type { DrawnPictures } from "./pictures.ts";
import type { SourceFiles } from "./source-files.ts";

/** Colors of the app's own Android theme, by name. */
function themeColors(files: SourceFiles): Record<string, string> {
  const colors: Record<string, string> = {};
  for (const path of files.paths) {
    if (!path.endsWith("/values/colors.xml")) continue;
    for (const [, name, value] of files.text(path).matchAll(/<color\s+name="(\w+)">\s*(#[0-9a-fA-F]{6})\s*</g)) colors[name] ??= value.toUpperCase();
  }
  return colors;
}

interface JavaApp {
  files: SourceFiles;
  java: JavaProject;
  pages: CodeScreen[];
  hasMenu: boolean;
}

export function appLook({ files, java, pages, hasMenu }: JavaApp, screen: ScreenSize, pictures: DrawnPictures): AppLook {
  const { toolbarColor: bar = DEFAULT_LOOK.bar, colorPrimary: button = DEFAULT_LOOK.button } = themeColors(files);
  const known = new Map<string, StoredPicture | null>();
  const picture = ({ file }: Picture): StoredPicture | null => {
    if (!file) return null;
    const key = `${file.loader}\n${file.path}`;
    let stored = known.get(key);
    if (stored === undefined) {
      const name = pictures.add(file.path, java.fileOf(file.loader) ?? file.loader);
      known.set(key, (stored = name === null ? null : { name }));
    }
    return stored;
  };
  return { pages: new Map(pages.map(({ id, name }) => [id.slice(id.lastIndexOf(".") + 1), name])), bar, button, hasMenu, screen, picture };
}
