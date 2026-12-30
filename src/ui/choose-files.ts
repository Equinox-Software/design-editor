import { el } from "./dom.ts";

/** Opens the file chooser of the browser. `accept` is a list as in the attribute of the same name. */
export function chooseFiles({ accept, multiple = false }: { accept: string; multiple?: boolean }, take: (files: File[]) => void): void {
  const input = el("input");
  Object.assign(input, { type: "file", accept, multiple });
  input.addEventListener("change", () => take([...(input.files ?? [])]));
  input.click();
}
