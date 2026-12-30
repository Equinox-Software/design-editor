// The connection to Jira and Confluence in the Requirements tab: the sources, what went wrong and how to connect.

import { getLocale } from "../../paraglide/runtime.js";
import { m } from "../../paraglide/messages.js";
import { alertBox } from "../../ui/alert.ts";
import { button, el } from "../../ui/dom.ts";
import { glyph, glyphButton, showGlyph } from "../../ui/glyphs.ts";
import { REMARK } from "./looks.ts";
import { sourcePicker } from "./source-picker.ts";
import type { TrackedSources } from "./tracked-sources.ts";

const SOURCE = "inline-flex items-center gap-1 max-w-full py-0.75 pr-1 pl-2.25 border rounded-lg text-sm wrap-anywhere";
const CONNECT_CARD = "flex flex-wrap items-center gap-3 py-3.5 px-4 border border-base-300 rounded-xl bg-base-200 [&>svg]:flex-none [&>svg]:text-primary";

function sourceChip(tracked: TrackedSources, source: string): HTMLElement {
  const { sources, failed } = tracked.state;
  const title = tracked.titleOf(source);
  const reason = failed.find((entry) => entry.source === source)?.reason;
  const chip = el("span", `${SOURCE} ${reason ? "failed border-error text-error" : "border-base-300"}`);
  const name = el("span", "truncate max-w-65", title);
  name.title = reason ? `${source}: ${reason}` : source;
  const stop = m.track_stop({ source: title });
  const remove = glyphButton("btn btn-ghost btn-xs", "close", stop, stop, () => void tracked.setSources(sources.filter((other) => other !== source)));
  if (reason) chip.append(glyph("warning"));
  chip.append(name, remove);
  return chip;
}

function refreshButton({ state, load }: TrackedSources): HTMLElement {
  const { readAt, isLoading } = state;
  const refresh = button("btn btn-outline btn-sm", "", () => void load(true));
  const time = readAt && new Date(readAt).toLocaleTimeString(getLocale(), { hour: "2-digit", minute: "2-digit" });
  showGlyph(refresh, "refresh", isLoading ? m.track_loading() : m.track_refresh(), time ? m.track_read_at({ time }) : m.track_refresh());
  refresh.classList.toggle("is-busy", isLoading);
  return refresh;
}

function sourceBar(tracked: TrackedSources): HTMLElement {
  const { state } = tracked;
  const picker = sourcePicker(
    (source) => {
      if (!state.sources.includes(source)) return tracked.setSources([...state.sources, source]);
    },
    () => state.sources,
  );
  const bar = el("div", "flex flex-wrap items-center gap-1.5");
  bar.append(...state.sources.map((source) => sourceChip(tracked, source)), picker, refreshButton(tracked));
  return bar;
}

/** The sources of the project, and which of them could not be read or only in part. */
export function sourceParts(tracked: TrackedSources): HTMLElement[] {
  const { connection, failed, cut } = tracked.state;
  if (!connection?.connected || !tracked.project()) return [];
  return [
    sourceBar(tracked),
    ...failed.map(({ source, reason }) => alertBox("warning", `${tracked.titleOf(source)}: ${reason}`)),
    ...cut.map((source) => alertBox("info", m.track_cut({ source: tracked.titleOf(source) }))),
  ];
}

function connectCard(connect: () => void): HTMLElement {
  const card = el("section", CONNECT_CARD);
  const words = el("div", "flex-[1_1_240px]");
  words.append(el("h3", "m-0 text-base", m.track_connect_title()), el("p", "mt-0.5 mb-0 mx-0 text-muted text-base leading-[1.5]", m.track_connect_hint()));
  card.append(glyph("link"), words, button("btn btn-primary btn-sm", m.track_connect(), connect));
  return card;
}

function trouble({ state, project }: TrackedSources, connect: () => void): HTMLElement[] {
  if (state.isSignedOut) return [alertBox("warning", m.track_signed_out(), button("btn btn-outline btn-xs", m.track_sign_in_again(), connect))];
  if (state.problem) return [alertBox("info", m.track_unreadable({ reason: state.problem }))];
  return state.connection?.connected && !project() ? [alertBox("info", m.track_needs_project())] : [];
}

/** Whether Jira and Confluence are connected, and what to do about it. */
export function connectionParts(tracked: TrackedSources, connect: () => void): HTMLElement[] {
  const parts = trouble(tracked, connect);
  const { connection } = tracked.state;
  if (!connection) return parts;
  if (!connection.connected) return [...parts, connectCard(connect)];
  const site = m.track_connected({ site: connection.site ?? "", name: connection.name || connection.email || "" });
  const foot = el("p", REMARK, `${site} `);
  foot.append(glyphButton("btn btn-link btn-xs", "unlink", m.track_disconnect(), m.track_disconnect(), () => void tracked.disconnect()));
  return [...parts, foot];
}
