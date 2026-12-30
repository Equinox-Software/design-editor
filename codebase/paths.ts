// Paths inside a codebase, with "/" between folders, and the names made from them.

export const folderOf = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf("/")));
export const fileOf = (path: string): string => path.slice(path.lastIndexOf("/") + 1);

/** How many folders two paths have in common from the top. */
export function sharedFolders(a: string, b: string): number {
  const [left, right] = [a.split("/"), b.split("/")];
  let count = 0;
  while (count < left.length - 1 && left[count] === right[count]) count += 1;
  return count;
}

/** "customerEdit_form" -> "Customer Edit form" */
export const titleCase = (text: string): string =>
  text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[-_.]+/g, " ")
    .trim()
    .replace(/^./, (first) => first.toUpperCase());
