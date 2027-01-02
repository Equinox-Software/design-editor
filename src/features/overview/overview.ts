// What the design uses: components, colors and forms.

import type { Editor } from "../../core/editing/state.ts";
import { usageReport } from "../../exchange/diagrams/overview.ts";
import { m } from "../../paraglide/messages.js";
import { button, el } from "../../ui/dom.ts";
import { fillGradually } from "../../ui/fill.ts";
import { layerShape } from "../../ui/layer-shape.ts";
import { stale, staleContent } from "../../ui/stale.ts";

type Report = ReturnType<typeof usageReport>;
type Jump = (id: string) => void;
type MakeRow = () => HTMLElement;

/** Something the design uses: what it is, and a row for each place. */
interface Group {
  head: Array<Node>;
  rows: MakeRow[];
}

interface Column {
  title: string;
  /** What it says without groups. */
  empty: string;
  groups: Group[];
}

const CHIP =
  "usage-chip bg-transparent text-sm min-h-6 py-px px-1.25 ml-1.5 rounded-sm text-left text-base-content max-w-full truncate hover:bg-base-200 hover:text-primary pointer-coarse:py-1 pointer-coarse:px-2";
const GROUP = "overview-group pt-2 pb-1.5 px-0 [.overview-group+&]:border-t [.overview-group+&]:border-t-base-300";

const PART_ROWS = 100;
const ROW_HEIGHT = 24;

/** Adds rows in parts the browser can skip while they are out of sight. */
function* addRows(list: HTMLElement, rows: ReadonlyArray<() => HTMLElement>): Generator<void> {
  for (let start = 0; start < rows.length; start += PART_ROWS) {
    const making = rows.slice(start, start + PART_ROWS);
    const part = list.appendChild(el("div", "flex flex-col items-start [content-visibility:auto] [overflow-clip-margin:4px]"));
    part.style.setProperty("contain-intrinsic-block-size", `auto ${making.length * ROW_HEIGHT}px`);
    for (const make of making) {
      part.append(make());
      yield;
    }
  }
}

const nameLabel = (name: string): HTMLElement => el("span", "flex-1 truncate", name);

function shapeIcon(type: Parameters<typeof layerShape>[0]): HTMLElement {
  const icon = el("span", "size-3.25 flex-none grid place-items-center text-muted");
  icon.append(layerShape(type));
  return icon;
}

function usageChip(label: string, { path, nodeId }: { path: string[]; nodeId: string }, jump: Jump): HTMLButtonElement {
  return button(CHIP, label, () => jump(nodeId), path.join(" / "));
}

/** The layers that use a color, below the name of their screen. */
function colorGroup({ value, resolved, usages }: Report["colors"][number], jump: Jump): Group {
  const swatch = el("span", "size-3.5 rounded-sm border border-hairline flex-none");
  swatch.style.background = resolved;
  const rows = usages.flatMap((usage, index): MakeRow[] => {
    const chip = (): HTMLElement => {
      const node = usageChip(usage.path.slice(1).join(" › ") || m.overview_frame(), usage, jump);
      if (usage.property) node.append(el("span", "text-muted text-xs ml-1.25", usage.property));
      return node;
    };
    const isNewScreen = usage.screen !== usages[index - 1]?.screen;
    return isNewScreen ? [() => el("div", "text-muted text-xs mt-1.25 mb-px mx-0", usage.screen), chip] : [chip];
  });
  const isToken = value.startsWith("@");
  return { head: [swatch, nameLabel(value), ...(isToken ? [el("span", "text-muted text-xs flex-none tabular-nums", resolved)] : [])], rows };
}

/** The places of something, by the layers it is in; `outside` says that it is in none. */
const placeRows = (usages: Array<{ path: string[]; nodeId: string }>, outside: string, jump: Jump): MakeRow[] =>
  usages.map((usage) => () => usageChip(usage.path.slice(0, -1).join(" › ") || outside, usage, jump));

function componentGroup({ kind, name, usages }: Report["components"][number], jump: Jump): Group {
  const mark =
    kind === "mui" ? el("span", "flex-none font-mono text-xs leading-3.5 py-0 px-1 rounded-sm bg-primary-soft text-primary", "MUI") : shapeIcon("frame");
  return { head: [mark, nameLabel(name)], rows: placeRows(usages, m.overview_screen(), jump) };
}

const elementGroup = ({ type, label, usages }: Report["elements"][number], jump: Jump): Group => ({
  head: [shapeIcon(type), nameLabel(label || type)],
  rows: placeRows(usages, m.tab_canvas(), jump),
});

const columnsOf = (report: Report, jump: Jump): Column[] => [
  { title: m.overview_colors(), empty: m.overview_no_colors(), groups: report.colors.map((group) => colorGroup(group, jump)) },
  { title: m.tab_components(), empty: m.overview_no_components(), groups: report.components.map((group) => componentGroup(group, jump)) },
  { title: m.overview_elements(), empty: m.overview_no_elements(), groups: report.elements.map((group) => elementGroup(group, jump)) },
];

function columnSection({ title, empty, groups }: Column): HTMLElement {
  const section = el("section", "overview-section");
  section.append(el("div", "text-sm text-muted pt-2 pb-1 px-0 sticky top-0 bg-base-100 z-1", title));
  if (groups.length === 0) section.append(el("div", "empty-note pt-0.5 pb-1.5 px-1.5 text-muted text-sm leading-[1.5]", empty));
  return section;
}

function* fillColumn(section: HTMLElement, groups: Group[]): Generator<void> {
  for (const { head, rows } of groups) {
    const line = el("div", "flex items-center gap-1.75 text-base min-w-0");
    line.append(...head);
    const list = el("div", "usage-list mt-0.75 pl-5.25");
    const group = el("div", GROUP);
    group.append(line, list);
    section.append(group);
    yield* addRows(list, rows);
  }
}

/** Where every color, component and element is used, as screen/module paths. */
export function renderOverview(editor: Editor, container: HTMLElement, jump: Jump): void {
  if (!stale(container, String(editor.docRevision), editor)) return;
  const report = usageReport(editor.doc);
  if (!staleContent(container, JSON.stringify(report), editor)) return;
  const columns = columnsOf(report, jump).map((column) => ({ section: columnSection(column), groups: column.groups }));
  const grid = el("div", "overview-columns grid grid-cols-3 gap-7 items-start max-md:grid-cols-[1fr]");
  grid.append(...columns.map(({ section }) => section));
  fillGradually(
    container,
    columns.map(({ section, groups }) => fillColumn(section, groups)),
  );
  container.replaceChildren(grid);
}
