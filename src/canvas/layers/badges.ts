// What a layer means besides its look: its form control, link, requirements,
// and the screen it is.

import type { DesignNode } from "../../core/design/model.ts";
import { linkOf } from "../../core/flow/links.ts";
import { screenIdOf, screenStateOf } from "../../core/flow/screens.ts";
import { controlInfo } from "../../core/jsonforms/controls.ts";
import { el } from "../../ui/dom.ts";
import type { LayerView } from "./layer-view.ts";

/** The requirements a layer covers. */
export function updateTracks(view: LayerView, node: DesignNode): void {
  const [first, ...more] = node.tracks ?? [];
  const label = first === undefined ? "" : `${first}${more.length > 0 ? ` +${more.length}` : ""}`;
  if (label === view.tracksValue) return;
  view.tracksValue = label;
  if (!view.tracks) {
    view.tracks = el(
      "span",
      "track-badge [.preview-world_&]:hidden! [#stage.no-links_&]:hidden absolute top-0 right-0 py-0 px-1 rounded-sm bg-brand-sun text-[color:#1b1b1a] font-mono text-xs leading-3.5 text-left whitespace-nowrap pointer-events-none [#world>*>.node>&]:top-auto [#world>*>.node>&]:bottom-full [#world>*>.node>&]:mb-[calc(5px_/_var(--zoom,1))] [#world>*>.node>&]:transform-[scale(calc(1_/_var(--zoom,1)))] [#world>*>.node>&]:origin-bottom-right",
    );
    view.wrapper.append(view.tracks);
  }
  view.tracks.textContent = label;
  view.tracks.style.display = label ? "" : "none";
}

export function updateControl(view: LayerView, { jsonforms: meta }: DesignNode, dataSchema: unknown): void {
  const key = meta ? `${meta.type}|${typeof meta.scope === "string" ? meta.scope : ""}|${JSON.stringify(meta.options ?? {})}` : "";
  if (key === view.controlKey) return;
  view.controlKey = key;
  if (meta) view.wrapper.dataset.jf = meta.type === "Control" ? controlInfo(meta, dataSchema).mui : meta.type;
  else delete view.wrapper.dataset.jf;
}

export function updateLink(view: LayerView, node: DesignNode): void {
  const link = linkOf(node);
  const label = link ? `→ ${link.screen}${link.state ? ` · ${link.state}` : ""}` : "";
  if (label === view.linkValue) return;
  view.linkValue = label;
  view.link.textContent = label;
  view.link.style.display = link ? "" : "none";
  if (link) view.wrapper.dataset.link = link.screen;
  else delete view.wrapper.dataset.link;
}

/** Tells the id, state and start of a screen to the styles around the canvas. */
export function updateScreen(view: LayerView, node: DesignNode): void {
  const id = screenIdOf(node);
  const state = screenStateOf(node);
  const isStart = Boolean(node.screen?.start);
  const before = view.screen;
  if (before?.id === id && before.state === state && before.isStart === isStart) return;
  view.screen = { id, state, isStart };
  const { dataset } = view.wrapper;
  dataset.screen = id;
  dataset.state = state;
  if (isStart) dataset.start = "true";
  else delete dataset.start;
}
