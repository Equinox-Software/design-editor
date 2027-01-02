// The part of a design a tool is asked about.

import type { DesignDoc, DesignNode } from "../src/core/design/model.ts";
import { screenIdOf } from "../src/core/flow/screens.ts";
import { nodeAt } from "./design-source.ts";
import type { Args } from "./tool.ts";

const MOST_NAMED = 40;

export const SCOPE_INPUT = {
  screen: { type: "string", description: "Only this screen, by its id." },
  under: { type: "string", description: "Only this node id and what is in it." },
};

/** What narrows a question down; empty texts count as nothing. */
export interface Scope {
  screen?: string;
  under?: string;
  kind?: string;
}

const textOf = (value: unknown): string | undefined => (typeof value === "string" && value.trim() ? value.trim() : undefined);
export const scopeOf = ({ screen, under, kind }: Args): Scope => ({ screen: textOf(screen), under: textOf(under), kind: textOf(kind) });

export const isIn = (id: string, under: string): boolean => id === under || id.startsWith(`${under}.`);

/** The topmost layers of the part, in the order of the design. */
export function layersIn(doc: DesignDoc, { screen, under }: Scope): DesignNode[] {
  const layers = under ? [nodeAt(doc, under)] : doc.root;
  if (!screen) return layers;
  const frames = doc.root.filter((root) => root.type === "frame");
  const wanted = frames.filter((frame) => screenIdOf(frame) === screen);
  if (wanted.length === 0) {
    const names = [...new Set(frames.map(screenIdOf))];
    throw new Error(`no screen "${screen}" - screens: ${names.slice(0, MOST_NAMED).join(", ")}${names.length > MOST_NAMED ? ", …" : ""}`);
  }
  return layers.filter((layer) => wanted.some((frame) => isIn(layer.id, frame.id)));
}
