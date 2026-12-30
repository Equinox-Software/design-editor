// Live spacing measurements while dragging and manually placed ruler guides.
// Pure geometry in world coordinates.

import type { DesignDoc, RulerGuide } from "../design/model.ts";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Measurement {
  /** "x" is a horizontal span (distance along x), "y" a vertical span. */
  axis: "x" | "y";
  /** Cross-axis world coordinate of the line. */
  at: number;
  from: number;
  to: number;
  label: string;
}

const round = (value: number): number => Math.round(value * 10) / 10;

/** Distance lines from a dragged box to the nearest neighbor on each side. */
export function spacingMeasurements(box: Box, neighbors: Box[], maxDistance = 240): Measurement[] {
  const found: Array<{ side: string; measurement: Measurement }> = [];
  const offer = (side: string, axis: "x" | "y", distance: number, at: number, from: number, to: number): void => {
    if (!(distance >= 0) || distance > maxDistance) return;
    const current = found.findIndex((entry) => entry.side === side);
    const candidate: Measurement = { axis, at: round(at), from: round(from), to: round(to), label: String(Math.round(distance)) };
    if (current < 0) found.push({ side, measurement: candidate });
    else if (Math.abs(candidate.to - candidate.from) < Math.abs(found[current].measurement.to - found[current].measurement.from))
      found[current].measurement = candidate;
  };
  for (const other of neighbors) {
    const overlapY = Math.min(box.y + box.h, other.y + other.h) - Math.max(box.y, other.y);
    const overlapX = Math.min(box.x + box.w, other.x + other.w) - Math.max(box.x, other.x);
    if (overlapY > 0.5) {
      const at = (Math.max(box.y, other.y) + Math.min(box.y + box.h, other.y + other.h)) / 2;
      if (other.x >= box.x + box.w - 0.5) offer("right", "x", other.x - (box.x + box.w), at, box.x + box.w, other.x);
      else if (other.x + other.w <= box.x + 0.5) offer("left", "x", box.x - (other.x + other.w), at, other.x + other.w, box.x);
    }
    if (overlapX > 0.5) {
      const at = (Math.max(box.x, other.x) + Math.min(box.x + box.w, other.x + other.w)) / 2;
      if (other.y >= box.y + box.h - 0.5) offer("below", "y", other.y - (box.y + box.h), at, box.y + box.h, other.y);
      else if (other.y + other.h <= box.y + 0.5) offer("above", "y", box.y - (other.y + other.h), at, other.y + other.h, box.y);
    }
  }
  return found.map((entry) => entry.measurement);
}

function nextGuideId(doc: DesignDoc): string {
  const taken = new Set((doc.guides ?? []).map((guide) => guide.id));
  for (let count = (doc.guides?.length ?? 0) + 1; ; count += 1) {
    const id = `g${count}`;
    if (!taken.has(id)) return id;
  }
}

export function addRulerGuide(doc: DesignDoc, axis: "x" | "y", at: number): RulerGuide {
  const guide: RulerGuide = { id: nextGuideId(doc), axis, at: round(at) };
  (doc.guides ??= []).push(guide);
  return guide;
}

export function moveRulerGuide(doc: DesignDoc, id: string, at: number): boolean {
  const guide = doc.guides?.find((entry) => entry.id === id);
  if (!guide) return false;
  guide.at = round(at);
  return true;
}

export function removeRulerGuide(doc: DesignDoc, id: string): boolean {
  if (!doc.guides) return false;
  const index = doc.guides.findIndex((entry) => entry.id === id);
  if (index < 0) return false;
  doc.guides.splice(index, 1);
  if (doc.guides.length === 0) delete doc.guides;
  return true;
}
