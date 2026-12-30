// Puts a captured page into a design, or brings the screen of an earlier capture up to date.

import type { DesignDoc, DesignNode } from "../../../core/design/model.ts";
import { walkNodes } from "../../../core/design/tree.ts";
import { placeBeside } from "../../../core/editing/take-changes.ts";
import { screenFromCapture } from "./captured-screen.ts";

export interface CaptureResult {
  screen: DesignNode;
  images: Record<string, string>;
  updated: boolean;
}

/** What a layer keeps when the page is captured again. */
const KEPT = new Set(["id", "children", "name", "screen"]);
/** A screen also stays where people put it. */
const KEPT_OF_SCREEN = new Set([...KEPT, "x", "y"]);

function takeOver(existing: DesignNode, captured: DesignNode, kept: ReadonlySet<string>): void {
  const record = existing as unknown as Record<string, unknown>;
  for (const key of Object.keys(existing)) if (!kept.has(key)) delete record[key];
  for (const [key, value] of Object.entries(captured)) if (!kept.has(key)) record[key] = structuredClone(value);
}

function syncCaptured(existing: DesignNode, captured: DesignNode, kept: ReadonlySet<string> = KEPT): void {
  const manual = existing.children.filter((child) => !child.selector);
  const known = new Map(existing.children.filter((child) => child.selector).map((child) => [child.selector, child]));
  takeOver(existing, captured, kept);
  const children = captured.children.map((child) => {
    const old = child.selector ? known.get(child.selector) : undefined;
    if (!old) return child;
    known.delete(child.selector);
    syncCaptured(old, child);
    return old;
  });
  existing.children = [...children, ...manual];
}

/** Uses the pictures the design already has; returns the ones it needs besides. */
function reuseImages(doc: DesignDoc, screen: DesignNode, images: Record<string, string>): Record<string, string> {
  const byUrl = new Map<string, string>();
  for (const [name, url] of Object.entries(doc.images ?? {})) if (!byUrl.has(url)) byUrl.set(url, name);
  walkNodes([screen], (node) => {
    const known = node.image && byUrl.get(images[node.image]);
    if (known) node.image = known;
  });
  return Object.fromEntries(Object.entries(images).filter(([, url]) => !byUrl.has(url)));
}

/**
 * Adds a captured page to a design, or updates the screen previously captured
 * from the same URL: layers with the same DOM selector keep their ids and stay
 * in place while geometry, text, pictures and styles follow the page, and
 * layers added by hand (without a selector) are kept.
 */
export function captureIntoDesign(doc: DesignDoc, data: unknown): CaptureResult | null {
  const captured = screenFromCapture(data, doc);
  if (!captured || captured.screen.children.length === 0) return null;
  const { screen } = captured;
  const images = reuseImages(doc, screen, captured.images);
  const existing = screen.liveUrl ? doc.root.find((node) => node.type === "frame" && node.liveUrl === screen.liveUrl) : undefined;
  if (existing) syncCaptured(existing, screen, KEPT_OF_SCREEN);
  else {
    placeBeside(doc, [screen]);
    doc.root.push(screen);
  }
  if (Object.keys(images).length > 0) doc.images = { ...doc.images, ...images };
  return { screen: existing ?? screen, images, updated: existing !== undefined };
}
