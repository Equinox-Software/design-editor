// Links that carry a whole design, compressed, in their address.

import { serializeDesign } from "../../core/format/serialize.ts";
import type { DesignDoc } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { devices } from "../../core/design/devices.ts";
import { viewports } from "../../core/geometry/viewport.ts";
import { isLoopbackHostname } from "../../shared/live-protocol.ts";
import { preferredShareUrl, type ServerNetworkInfo } from "../../shared/network.ts";
import { viewportName } from "../../ui/device-names.ts";
import { FIELD } from "../../ui/classes.ts";
import { el } from "../../ui/dom.ts";
import { createDialog } from "../../ui/dialog.ts";
import { m } from "./i18n.ts";
import { toast } from "./toast.ts";
import { screenIdOf, screenStateOf } from "../../core/flow/screens.ts";

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(encoded: string): Uint8Array<ArrayBuffer> {
  const padded = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function gzip(text: string): Promise<Uint8Array> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function gunzip(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return await new Response(stream).text();
}

const packDesign = async (text: string): Promise<string> => base64UrlEncode(await gzip(text));
export const unpackDesign = (packed: string): Promise<string> => gunzip(base64UrlDecode(packed));

/** The packed design in the address of the page, if it was opened through a link. */
export const linkedDesign = (hash: string): string | null => (hash.startsWith("#design=") ? hash.slice("#design=".length) : null);

let networkInfoRequest: Promise<ServerNetworkInfo | null> | null = null;

/** The local server's LAN addresses, when the page itself is opened on localhost. */
function loadNetworkInfo(): Promise<ServerNetworkInfo | null> {
  if (!isLoopbackHostname(location.hostname)) return Promise.resolve(null);
  networkInfoRequest ??= fetch("api/network", { headers: { accept: "application/json" } })
    .then(async (response) => (response.ok ? ((await response.json()) as ServerNetworkInfo) : null))
    .catch(() => null);
  return networkInfoRequest;
}

export interface ShareOptions {
  /** Open without editing tools, with comments. */
  review?: boolean;
  /** Leave comments out of the shared copy. */
  includeComments?: boolean;
  /** Root frame id to mark as the start screen in the shared copy. */
  startFrameId?: string | null;
  /** Open straight into the preview play mode. */
  play?: boolean;
  /** Preview viewport id from the device list. */
  viewport?: string | null;
}

/** The document that gets packed into a link, with the chosen options applied. */
export function shareDoc(doc: DesignDoc, options: ShareOptions = {}): DesignDoc {
  let result = doc;
  if (options.includeComments === false && doc.comments && doc.comments.length > 0) {
    const { comments: _comments, ...rest } = result;
    result = rest;
  }
  if (options.startFrameId && doc.root.some((frame) => frame.id === options.startFrameId)) {
    result = {
      ...result,
      root: result.root.map((frame) => {
        if (frame.id === options.startFrameId) return { ...frame, screen: { ...(frame.screen ?? {}), start: true } };
        if (!frame.screen?.start) return frame;
        const { start: _start, ...screen } = frame.screen;
        const copy = { ...frame };
        if (Object.keys(screen).length > 0) copy.screen = screen;
        else delete copy.screen;
        return copy;
      }),
    };
  }
  return result;
}

function applyQuery(url: URL, options: ShareOptions): void {
  if (options.review) url.searchParams.set("view", "review");
  else url.searchParams.delete("view");
  if (options.play) url.searchParams.set("play", "1");
  else url.searchParams.delete("play");
  if (options.viewport) url.searchParams.set("viewport", options.viewport);
  else url.searchParams.delete("viewport");
}

export async function shareLink(doc: DesignDoc, optionsOrReview: ShareOptions | boolean = false): Promise<void> {
  const options: ShareOptions = typeof optionsOrReview === "boolean" ? { review: optionsOrReview } : optionsOrReview;
  const encoded = await packDesign(serializeDesign(shareDoc(doc, options)));
  const info = await loadNetworkInfo();
  const share = new URL(preferredShareUrl(location.href, info));
  applyQuery(share, options);
  share.hash = `design=${encoded}`;
  // Keep the address bar on the address this tab was opened from.
  const current = new URL(location.href);
  applyQuery(current, options);
  current.hash = `design=${encoded}`;
  history.replaceState(null, "", `${current.pathname}${current.search}${current.hash}`);
  try {
    await navigator.clipboard.writeText(share.href);
    const local = share.host !== location.host;
    if (options.play) toast(local ? m.share_play_copied_local() : m.share_play_copied(), "success");
    else if (options.review) toast(local ? m.share_review_copied_local() : m.share_review_copied(), "success");
    else toast(local ? m.share_link_copied_local() : m.share_link_copied(), "success");
  } catch {
    toast(m.share_in_address(), "success");
  }
}

export async function shareOnLocalNetwork(doc: DesignDoc): Promise<void> {
  const encoded = await packDesign(serializeDesign(doc));
  const info = await loadNetworkInfo();
  if (isLoopbackHostname(location.hostname) && (!info || info.networkUrls.length === 0)) {
    toast(m.share_network_off(), "warning");
    return;
  }
  const url = new URL(preferredShareUrl(location.href, info));
  url.searchParams.set("view", "review");
  url.hash = `design=${encoded}`;
  try {
    await navigator.clipboard.writeText(url.href);
    toast(m.share_network_copied({ host: url.host }), "success");
  } catch {
    toast(m.share_network_failed(), "error");
  }
}

const option = (label: string, value: string): HTMLOptionElement => {
  const entry = document.createElement("option");
  entry.textContent = label;
  entry.value = value;
  return entry;
};

/** Opens a small dialog to pick what the share link includes. */
export function openShareOptions(editor: Editor): void {
  const includeComments = el(
    "label",
    "checkbox-field cursor-pointer [&_input]:w-auto [&_input]:flex-none [.share-dialog_&]:flex [.share-dialog_&]:items-center [.share-dialog_&]:gap-1.75 [.share-dialog_&]:text-base",
  );
  const commentsInput = el("input");
  commentsInput.type = "checkbox";
  commentsInput.checked = true;
  includeComments.append(commentsInput, el("span", "", m.share_comments()));
  const reviewLabel = el(
    "label",
    "checkbox-field cursor-pointer [&_input]:w-auto [&_input]:flex-none [.share-dialog_&]:flex [.share-dialog_&]:items-center [.share-dialog_&]:gap-1.75 [.share-dialog_&]:text-base",
  );
  const reviewInput = el("input");
  reviewInput.type = "checkbox";
  reviewLabel.append(reviewInput, el("span", "", m.share_review()));
  const playLabel = el(
    "label",
    "checkbox-field cursor-pointer [&_input]:w-auto [&_input]:flex-none [.share-dialog_&]:flex [.share-dialog_&]:items-center [.share-dialog_&]:gap-1.75 [.share-dialog_&]:text-base",
  );
  const playInput = el("input");
  playInput.type = "checkbox";
  playLabel.append(playInput, el("span", "", m.share_play()));

  const startLabel = el("label", FIELD);
  startLabel.append(el("span", "", m.share_start()));
  const startSelect = el("select", "select select-sm");
  startSelect.setAttribute("aria-label", m.share_start());
  startSelect.append(option(m.share_as_designed(), ""));
  for (const frame of editor.doc.root.filter((node) => node.type === "frame")) {
    const state = screenStateOf(frame);
    const label = state === "default" ? screenIdOf(frame) : `${screenIdOf(frame)} · ${state}`;
    startSelect.append(option(label, frame.id));
  }
  startLabel.append(startSelect);

  const viewportLabel = el("label", FIELD);
  viewportLabel.append(el("span", "", m.share_preview_size()));
  const viewportSelect = el("select", "select select-sm");
  viewportSelect.setAttribute("aria-label", m.share_preview_size());
  viewportSelect.append(option(m.share_as_designed(), ""));
  for (const preset of viewports(devices())) {
    if (preset.size === null) continue;
    viewportSelect.append(option(`${viewportName(preset)} · ${preset.size.w} × ${preset.size.h}`, preset.id));
  }
  viewportLabel.append(viewportSelect);

  const copy = el("button", "btn btn-primary btn-sm", m.share_copy());
  copy.type = "submit";
  const dialog = createDialog({
    title: m.share_title(),
    className: "share-dialog [&_.dialog-body]:flex [&_.dialog-body]:flex-col [&_.dialog-body]:gap-2.5",
    onSubmit: () => {
      const options: ShareOptions = {
        review: reviewInput.checked,
        includeComments: commentsInput.checked,
        startFrameId: startSelect.value || null,
        play: playInput.checked,
        viewport: viewportSelect.value || null,
      };
      void shareLink(editor.doc, options);
      dialog.close();
    },
  });
  dialog.body.append(includeComments, reviewLabel, playLabel, startLabel, viewportLabel);
  dialog.foot.append(copy);
  dialog.open(copy);
}
