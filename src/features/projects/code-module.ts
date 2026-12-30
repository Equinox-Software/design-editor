// The screens of one module of an app, chosen one by one or all at once.

import type { CodeScreen } from "../../api/projects.ts";
import { m } from "../../paraglide/messages.js";
import { el } from "../../ui/dom.ts";
import { glyphButton } from "../../ui/glyphs.ts";

export interface ModuleHooks {
  /** Other screens are chosen. */
  chosen(): void;
  open(id: string): void;
}

const MODULE =
  "code-module [&>summary]:before:flex-none [&>summary]:before:size-1.25 [&>summary]:before:[margin-inline:2px_1px] [&>summary]:before:border-muted [&>summary]:before:border-r-[1.5px] [&>summary]:before:border-b-[1.5px] [&>summary]:before:transform-[rotate(-45deg)] open:[&>summary]:before:transform-[rotate(45deg)] [&>summary_small]:ml-auto [&>summary_small]:text-muted [&>summary_small]:text-xs [&>summary_small]:font-normal [&>summary_small]:tabular-nums [&>summary]:sticky [&>summary]:top-0 [&>summary]:flex [&>summary]:items-center [&>summary]:gap-1.5 [&>summary]:py-1 [&>summary]:px-1.5 [&>summary]:bg-base-200 [&>summary]:text-sm [&>summary]:cursor-pointer [&>summary]:list-none [&>summary::-webkit-details-marker]:hidden [&>summary_span]:overflow-hidden [&>summary_span]:text-ellipsis [&>summary_span]:whitespace-nowrap motion-safe:details-content:[interpolate-size:allow-keywords] motion-safe:details-content:overflow-clip motion-safe:details-content:[contain:layout] motion-safe:details-content:[transition:block-size_0.18s_var(--ease-out),content-visibility_0.18s] motion-safe:details-content:transition-discrete motion-safe:not-open:details-content:[block-size:0]";
const ROW = "code-screen flex items-center py-0 pr-1 pl-4.5 rounded-lg hover:bg-base-100";
const NAME = "flex-1 flex items-center gap-1.75 min-w-0 py-1 px-0 text-sm";
const CHECKBOX = "flex-none m-0";

const checkbox = (): HTMLInputElement => Object.assign(el("input", CHECKBOX), { type: "checkbox" });

function screenRow({ id, name, file }: CodeScreen, box: HTMLInputElement, open: (id: string) => void): HTMLElement {
  const label = el("label", NAME);
  label.append(box, el("span", "truncate", name));
  label.title = file;
  const row = el("div", ROW);
  row.append(
    label,
    glyphButton("btn btn-link btn-xs", "open", m.open(), m.projects_code_open({ name }), () => open(id)),
  );
  return row;
}

/** `picked` holds the ids of the chosen screens, `unfolded` the names of the modules that are open. */
export function codeModule(module: string, screens: CodeScreen[], picked: Set<string>, unfolded: Set<string>, hooks: ModuleHooks): HTMLDetailsElement {
  const all = checkbox();
  all.setAttribute("aria-label", m.projects_code_choose_all({ module }));
  const boxes = screens.map(checkbox);

  const showChosen = (): void => {
    for (const [index, box] of boxes.entries()) box.checked = picked.has(screens[index].id);
    const count = boxes.filter((box) => box.checked).length;
    all.checked = count === boxes.length;
    all.indeterminate = count > 0 && count < boxes.length;
  };
  const choose = (chosen: CodeScreen[], isOn: boolean): void => {
    for (const { id } of chosen) {
      if (isOn) picked.add(id);
      else picked.delete(id);
    }
    showChosen();
    hooks.chosen();
  };
  for (const [index, box] of boxes.entries()) box.addEventListener("change", () => choose([screens[index]], box.checked));
  all.addEventListener("change", () => choose(screens, all.checked));

  const head = el("summary");
  head.append(all, el("span", "", module), el("small", "", String(screens.length)));
  const group = el("details", MODULE);
  group.append(head, ...screens.map((screen, index) => screenRow(screen, boxes[index], hooks.open)));
  group.addEventListener("toggle", () => {
    if (group.open) unfolded.add(module);
    else unfolded.delete(module);
  });
  showChosen();
  return group;
}
