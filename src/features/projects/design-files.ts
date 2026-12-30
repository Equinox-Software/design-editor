// Picks designs from the computer, by choosing files or dropping them.

import type { NewDesign } from "../../api/projects.ts";
import { DESIGN_FILES, designNameOf, isDesignFile, readDesignFile } from "../../core/editing/design-file.ts";
import { serializeDesign } from "../../core/format/serialize.ts";
import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import { alertBox } from "../../ui/alert.ts";
import { button, el } from "../../ui/dom.ts";
import { glyph, glyphButton } from "../../ui/glyphs.ts";

export interface ReadDesigns {
  designs: NewDesign[];
  /** What was wrong with the files that could not be read. */
  problems: string[];
}

/** Reads design files; forms and app modules become designs too. */
export async function readDesigns(files: Iterable<File>): Promise<ReadDesigns> {
  const designs: NewDesign[] = [];
  const problems: string[] = [];
  for (const file of files) {
    if (!isDesignFile(file.name)) {
      problems.push(m.projects_file_unknown({ file: file.name }));
      continue;
    }
    try {
      const text = await file.text();
      const doc = await readDesignFile(file.name, text);
      const isSlate = /\.slate$/i.test(file.name);
      designs.push({ path: `${designNameOf(file.name) || "design"}.slate`, text: isSlate ? text : serializeDesign(doc) });
    } catch (cause) {
      problems.push(`${file.name}: ${errorMessage(cause)}`);
    }
  }
  return { designs, problems };
}

/** Takes files dropped on an element, and marks it while they are held over it. */
export function acceptFiles(element: HTMLElement, take: (files: File[]) => void): void {
  let depth = 0;
  const mark = (isOver: boolean): void => {
    if (!isOver) depth = 0;
    element.classList.toggle("drop-target", isOver);
  };
  const hasFiles = (event: DragEvent): boolean => event.dataTransfer?.types.includes("Files") ?? false;
  element.addEventListener("dragenter", (event) => {
    if (!hasFiles(event)) return;
    depth += 1;
    mark(true);
  });
  element.addEventListener("dragleave", (event) => {
    if (hasFiles(event) && --depth <= 0) mark(false);
  });
  element.addEventListener("dragover", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer!.dropEffect = "copy";
  });
  element.addEventListener("drop", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    mark(false);
    take([...event.dataTransfer!.files]);
  });
}

/** Opens the file chooser of the browser. */
export function chooseFiles(take: (files: File[]) => void): void {
  const input = el("input");
  Object.assign(input, { type: "file", accept: DESIGN_FILES, multiple: true });
  input.addEventListener("change", () => take([...(input.files ?? [])]));
  input.click();
}

export interface FilePicker {
  element: HTMLElement;
  designs(): NewDesign[];
  add(files: File[]): Promise<void>;
}

export function createFilePicker(onAdd: (designs: NewDesign[]) => void): FilePicker {
  const element = el("div", "flex flex-col gap-2");
  const list = el("ul", "flex flex-col gap-0.5 max-h-45 m-0 p-0 overflow-auto list-none");
  const problems = el("div", "picked-problems empty:hidden");
  let picked: NewDesign[] = [];

  const add = async (files: File[]): Promise<void> => {
    const read = await readDesigns(files);
    const added = new Set(read.designs.map(({ path }) => path));
    picked = [...picked.filter(({ path }) => !added.has(path)), ...read.designs];
    problems.replaceChildren(...read.problems.map((problem) => alertBox("warning", problem)));
    draw();
    if (picked.length > 0) onAdd(picked);
  };

  const draw = (): void => {
    list.replaceChildren(
      ...picked.map((design) => {
        const row = el(
          "li",
          "picked-file flex items-center gap-2 py-0.5 pr-1 pl-2 rounded-lg bg-base-200 text-sm [&>span]:flex-1 [&>span]:min-w-0 [&>span]:overflow-hidden [&>span]:text-ellipsis [&>span]:whitespace-nowrap [&>.glyph]:flex-none [&>.glyph]:text-muted",
        );
        const remove = glyphButton("btn btn-ghost btn-xs", "close", m.projects_file_leave_out_of({ file: design.path }), m.projects_file_leave_out(), () => {
          picked = picked.filter((other) => other !== design);
          draw();
        });
        row.append(glyph("layer-frame"), el("span", "", design.path), remove);
        return row;
      }),
    );
  };

  const zone = button(
    "drop-zone flex flex-col items-center gap-1 py-6.5 px-4 border-[1.5px] border-dashed border-line-strong rounded-lg bg-base-200 text-muted text-sm [&_strong]:text-base-content [&_strong]:text-base [&_strong]:font-semibold [&_.glyph]:size-5 hover:border-primary hover:[&_.glyph]:text-primary",
    "",
    () => chooseFiles((files) => void add(files)),
  );
  zone.append(glyph("upload"), el("strong", "", m.projects_file_drop()), el("span", "", m.projects_file_kinds()));
  acceptFiles(zone, (files) => void add(files));
  element.append(zone, list, problems);
  return { element, designs: () => picked, add };
}
