// Names that tell the Java pages of an app apart.

import type { CodeScreen } from "./code-screen.ts";
import type { JavaPage } from "./java/java-project.ts";
import { titleCase } from "./paths.ts";

/** "com.acme.shop.sales.ui.OrderPage" -> the part of the package that differs between pages. */
function pageModules(ids: string[]): Map<string, string> {
  const packages = ids.map((id) => id.split(".").slice(0, -1));
  let shared = 0;
  while (packages.length > 0 && packages.every((parts) => parts.length > shared + 1 && parts[shared] === packages[0][shared])) shared += 1;
  return new Map(ids.map((id, index) => [id, titleCase(packages[index][shared] ?? packages[index].at(-1) ?? "Pages")]));
}

/** Pages of the same name also get their module, and their folder when that is not enough. */
export function namePages(pages: JavaPage[]): CodeScreen[] {
  const modules = pageModules(pages.map((page) => page.id));
  const isShared = (names: string[], name: string): boolean => names.indexOf(name) !== names.lastIndexOf(name);
  const names = pages.map((page) => page.name);
  const named = pages.map(({ id, name }) => (isShared(names, name) ? `${name} (${modules.get(id)!})` : name));
  return pages.map(({ id, name, file }, index) => {
    const module = modules.get(id)!;
    const folder = titleCase(id.split(".").at(-2) ?? "");
    return { id, name: isShared(named, named[index]) ? `${name} (${module} ${folder})` : named[index], module, kind: "page", file };
  });
}
