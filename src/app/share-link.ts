// Links that carry a whole design, compressed, in their address.

import { screenIdOf, screenStateOf } from "../core/flow.ts";
import { serializeDesign } from "../core/format/serialize.ts";
import type { DesignDoc } from "../core/model.ts";
import type { Editor } from "../core/state.ts";
import { devices } from "../core/devices.ts";
import { viewports } from "../core/viewport.ts";
import { safeLocalStorage } from "../platform/design-storage.ts";
import { isLoopbackHostname } from "../shared/live-protocol.ts";
import { preferredShareUrl, type ServerNetworkInfo } from "../shared/network.ts";
import { el } from "../ui/dom.ts";
import { markOnboardingStep } from "../ui/onboarding.ts";
import { toast } from "./toast.ts";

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

export const packDesign = async (text: string): Promise<string> => base64UrlEncode(await gzip(text));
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
    const what = options.play ? "Play link" : options.review ? "Review link" : "Link";
    if (share.host !== location.host) toast(`${what} copied for your local network`, "success");
    else toast(`${what} copied`, "success");
  } catch {
    toast("Link is in the address bar", "success");
  }
  markOnboardingStep("share", safeLocalStorage());
}

export async function shareOnLocalNetwork(doc: DesignDoc): Promise<void> {
  const encoded = await packDesign(serializeDesign(doc));
  const info = await loadNetworkInfo();
  if (isLoopbackHostname(location.hostname) && (!info || info.networkUrls.length === 0)) {
    toast("Network sharing is off - start Slate with --host (or HOST=0.0.0.0)", "warning");
    return;
  }
  const url = new URL(preferredShareUrl(location.href, info));
  url.searchParams.set("view", "review");
  url.hash = `design=${encoded}`;
  try {
    await navigator.clipboard.writeText(url.href);
    toast(`Network review link copied (${url.host})`, "success");
    markOnboardingStep("share", safeLocalStorage());
  } catch {
    toast("Could not copy the network link", "error");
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
  const dialog = el("dialog", "share-dialog");
  dialog.setAttribute("aria-label", "Share link options");
  const form = el("form");
  const heading = el("h2", "", "Share this design");
  const intro = el("p", "track-note", "The whole design travels in the link. Choose what recipients get.");
  const includeComments = el("label", "checkbox-field");
  const commentsInput = el("input") as HTMLInputElement;
  commentsInput.type = "checkbox";
  commentsInput.checked = true;
  includeComments.append(commentsInput, el("span", "", "Include comments"));
  const reviewLabel = el("label", "checkbox-field");
  const reviewInput = el("input") as HTMLInputElement;
  reviewInput.type = "checkbox";
  reviewLabel.append(reviewInput, el("span", "", "Read-only review mode"));
  const playLabel = el("label", "checkbox-field");
  const playInput = el("input") as HTMLInputElement;
  playInput.type = "checkbox";
  playLabel.append(playInput, el("span", "", "Open in preview play mode"));

  const startLabel = el("label", "field");
  startLabel.append(el("span", "", "Start screen"));
  const startSelect = el("select") as HTMLSelectElement;
  startSelect.setAttribute("aria-label", "Start screen");
  startSelect.append(option("As designed", ""));
  for (const frame of editor.doc.root.filter((node) => node.type === "frame")) {
    const state = screenStateOf(frame);
    const label = state === "default" ? screenIdOf(frame) : `${screenIdOf(frame)} · ${state}`;
    startSelect.append(option(label, frame.id));
  }
  startLabel.append(startSelect);

  const viewportLabel = el("label", "field");
  viewportLabel.append(el("span", "", "Preview size"));
  const viewportSelect = el("select") as HTMLSelectElement;
  viewportSelect.setAttribute("aria-label", "Preview size");
  viewportSelect.append(option("As designed", ""));
  for (const preset of viewports(devices())) {
    if (preset.size === null) continue;
    viewportSelect.append(option(`${preset.label} · ${preset.size.w} × ${preset.size.h}`, preset.id));
  }
  viewportLabel.append(viewportSelect);

  const foot = el("footer");
  const cancel = el("button", "ghost-btn", "Cancel");
  cancel.type = "button";
  const copy = el("button", "primary-btn", "Copy link");
  copy.type = "submit";
  foot.append(cancel, copy);
  form.append(heading, intro, includeComments, reviewLabel, playLabel, startLabel, viewportLabel, foot);
  dialog.append(form);

  cancel.addEventListener("click", () => dialog.close());
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const options: ShareOptions = {
      review: reviewInput.checked,
      includeComments: commentsInput.checked,
      startFrameId: startSelect.value || null,
      play: playInput.checked,
      viewport: viewportSelect.value || null,
    };
    void shareLink(editor.doc, options);
    dialog.close();
  });
  dialog.addEventListener("keydown", (event) => event.stopPropagation());
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
}
