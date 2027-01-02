// Links that open a copy of the design somewhere else.

import { networkInfo } from "../../api/network.ts";
import type { DesignDoc, DesignNode } from "../../core/design/model.ts";
import { serializeDesign } from "../../core/format/serialize.ts";
import { isLoopbackHostname } from "../../shared/live-protocol.ts";
import { preferredShareUrl } from "../../shared/network.ts";
import { packDesign } from "../base/design-link.ts";
import { m } from "../base/i18n.ts";
import { toast } from "../base/toast.ts";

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

function withoutStart(frame: DesignNode): DesignNode {
  if (!frame.screen?.start) return frame;
  const { screen, ...rest } = frame;
  const { start: _start, ...others } = screen;
  return Object.keys(others).length > 0 ? { ...rest, screen: others } : rest;
}

/** The document that gets packed into a link, with the chosen options applied. */
export function shareDoc(doc: DesignDoc, { includeComments, startFrameId }: ShareOptions = {}): DesignDoc {
  const result = { ...doc };
  if (includeComments === false) delete result.comments;
  if (startFrameId && doc.root.some((frame) => frame.id === startFrameId))
    result.root = doc.root.map((frame) => (frame.id === startFrameId ? { ...frame, screen: { ...frame.screen, start: true } } : withoutStart(frame)));
  return result;
}

/** The address with the design in it, and with what the page does when it opens. */
function addressOf(href: string, packed: string, { review, play, viewport }: ShareOptions): URL {
  const url = new URL(href);
  const query = { view: review && "review", play: play && "1", viewport };
  for (const [name, value] of Object.entries(query)) {
    if (value) url.searchParams.set(name, value);
    else url.searchParams.delete(name);
  }
  url.hash = `design=${packed}`;
  return url;
}

/** What is said about a copied link, also when it leads to this computer from the local network. */
const COPIED = {
  play: { usual: m.share_play_copied, local: m.share_play_copied_local },
  review: { usual: m.share_review_copied, local: m.share_review_copied_local },
  edit: { usual: m.share_link_copied, local: m.share_link_copied_local },
};

export async function shareLink(doc: DesignDoc, options: ShareOptions = {}): Promise<void> {
  const packed = await packDesign(serializeDesign(shareDoc(doc, options)));
  const share = addressOf(preferredShareUrl(location.href, await networkInfo()), packed, options);
  // The address bar stays on the address this tab was opened from.
  const { pathname, search, hash } = addressOf(location.href, packed, options);
  history.replaceState(null, "", `${pathname}${search}${hash}`);
  try {
    await navigator.clipboard.writeText(share.href);
    const copied = COPIED[options.play ? "play" : options.review ? "review" : "edit"];
    toast(copied[share.host === location.host ? "usual" : "local"](), "success");
  } catch {
    toast(m.share_in_address(), "success");
  }
}

export async function shareOnLocalNetwork(doc: DesignDoc): Promise<void> {
  const packed = await packDesign(serializeDesign(doc));
  const info = await networkInfo();
  if (isLoopbackHostname(location.hostname) && (!info || info.networkUrls.length === 0)) {
    toast(m.share_network_off(), "warning");
    return;
  }
  const url = new URL(preferredShareUrl(location.href, info));
  url.searchParams.set("view", "review");
  url.hash = `design=${packed}`;
  try {
    await navigator.clipboard.writeText(url.href);
    toast(m.share_network_copied({ host: url.host }), "success");
  } catch {
    toast(m.share_network_failed(), "error");
  }
}
