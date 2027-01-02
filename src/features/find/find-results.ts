// The layers that were found, each with a button to replace only there.

import type { DesignDoc } from "../../core/design/model.ts";
import { type FindMatch, isInCopy } from "../../core/editing/find.ts";
import { m } from "../../paraglide/messages.js";
import { button, el } from "../../ui/dom.ts";
import { glyphButton } from "../../ui/glyphs.ts";

const FIELD_LABELS: Record<FindMatch["field"], string> = {
  text: m.find_kind_text(),
  name: m.find_field_name(),
  fill: m.find_field_fill(),
  textColor: m.find_field_text_color(),
  border: m.find_field_border(),
  fontSize: m.find_kind_size(),
  token: m.find_field_token(),
  label: m.find_field_label(),
};
const MAX_ROWS = 300;
/** Fields whose value says by itself what it is. */
const PLAIN_FIELDS: ReadonlySet<FindMatch["field"]> = new Set(["text", "name", "label"]);
const PLACE =
  "flex-1 min-w-0 py-1 px-0 bg-transparent text-left text-base [&_span]:block [&_span]:overflow-hidden [&_span]:text-ellipsis [&_span]:whitespace-nowrap [&_small]:block [&_small]:overflow-hidden [&_small]:text-ellipsis [&_small]:whitespace-nowrap [&_small]:text-muted [&_small]:text-xs";

export interface ResultActions {
  jump(id: string): void;
  replace(match: FindMatch): void;
}

function resultRow(doc: DesignDoc, match: FindMatch, { jump, replace }: ResultActions): HTMLElement {
  const { id, field, value, path } = match;
  const go = button(PLACE, "", () => id && jump(id));
  go.disabled = id === null;
  go.append(el("span", "", PLAIN_FIELDS.has(field) ? value : `${FIELD_LABELS[field]} ${value}`), el("small", "", path));
  const isFixed = isInCopy(doc, match);
  const title = isFixed ? m.find_replace_fixed() : m.find_replace_one_title();
  const one = glyphButton("btn btn-outline btn-xs", "replace", m.find_replace_one(), title, () => replace(match));
  one.disabled = isFixed;
  const row = el("div", "flex items-center gap-1.5 py-0 px-1 rounded-lg hover:bg-base-200");
  row.append(go, one);
  return row;
}

export function resultRows(doc: DesignDoc, matches: readonly FindMatch[], actions: ResultActions): HTMLElement[] {
  const rows = matches.slice(0, MAX_ROWS).map((match) => resultRow(doc, match, actions));
  const left = matches.length - MAX_ROWS;
  return left > 0 ? [...rows, el("p", "empty-note pt-0.5 pb-1.5 px-1.5 text-muted text-sm leading-[1.5]", m.find_more({ count: left }))] : rows;
}
