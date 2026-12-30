// Draws the empty state that fits a screen: an icon, two texts and a button.

import { createNode, type DesignDoc, type DesignNode } from "../../../core/design/model.ts";

const HEIGHT = 240;

interface Colors {
  accent: string;
  ink: string;
  muted: string;
}

const colorsOf = ({ tokens }: DesignDoc): Colors => ({
  accent: tokens.accent ? "@accent" : tokens.primary ? "@primary" : "#4F6BF0",
  ink: tokens.ink ? "@ink" : tokens.text ? "@text" : "#1B1B1A",
  muted: tokens.muted ? "@muted" : "#67645E",
});

/** Below what is on the screen, or in the middle of an empty one. */
function placeIn(frame: DesignNode): number {
  if (frame.children.length === 0) return Math.round(Math.max(24, (frame.h - HEIGHT) / 2));
  const bottom = frame.children.filter((child) => child.visible).reduce((max, child) => Math.max(max, child.y + child.h), 0);
  return Math.round(bottom + 24);
}

const symbol = (width: number, { accent }: Colors): DesignNode[] => [
  createNode("ellipse", { name: "Empty state icon background", x: (width - 56) / 2, y: 22, w: 56, h: 56, fill: accent, opacity: 0.16 }),
  createNode("text", {
    name: "Empty state symbol",
    x: (width - 56) / 2,
    y: 36,
    w: 56,
    h: 28,
    text: "◇",
    fontSize: 24,
    textColor: accent,
    align: "center",
  }),
];

const words = (width: number, { ink, muted }: Colors): DesignNode[] => [
  createNode("text", {
    name: "Empty state title",
    x: 16,
    y: 98,
    w: width - 32,
    h: 26,
    text: "Nothing here yet",
    fontSize: 18,
    fontWeight: 600,
    textColor: ink,
    align: "center",
  }),
  createNode("text", {
    name: "Empty state message",
    x: 16,
    y: 130,
    w: width - 32,
    h: 42,
    text: "When you add items, they will show up here.",
    fontSize: 13,
    textColor: muted,
    align: "center",
  }),
];

const action = (width: number, { accent }: Colors): DesignNode =>
  createNode("frame", {
    name: "Empty state action",
    x: (width - 140) / 2,
    y: 186,
    w: 140,
    h: 40,
    radius: 10,
    fill: accent,
    children: [
      createNode("text", {
        name: "Empty state action label",
        x: 0,
        y: 10,
        w: 140,
        h: 20,
        text: "Get started",
        fontSize: 14,
        fontWeight: 600,
        textColor: "#FFFFFF",
        align: "center",
      }),
    ],
  });

export function addEmptyState(doc: DesignDoc, frame: DesignNode): DesignNode {
  const colors = colorsOf(doc);
  const width = Math.min(300, Math.max(200, frame.w - 48));
  const empty = createNode("frame", {
    name: "Empty state",
    x: Math.round((frame.w - width) / 2),
    y: placeIn(frame),
    w: width,
    h: HEIGHT,
    fill: "none",
    radius: 0,
    children: [...symbol(width, colors), ...words(width, colors), action(width, colors)],
  });
  frame.children.push(empty);
  return empty;
}
