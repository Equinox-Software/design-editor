// The design shown on first run - a small "Moonbox" music app concept that
// exercises frames, stacks, text, icons, shapes and tokens.

import type { DesignDoc } from "../../core/design/model.ts";
import { createNode } from "../../core/design/model.ts";
import { muiIcon } from "../../core/icons/mui-icons.ts";

export function welcomeDoc(): DesignDoc {
  const tokens: Record<string, string> = {
    ink: "#1b1b1a",
    paper: "#faf9f6",
    mist: "#f0eee7",
    muted: "#85827a",
    accent: "#4f6bf0",
    sun: "#f2b84b",
  };

  const text = (
    name: string,
    x: number,
    y: number,
    w: number,
    size: number,
    weight: number,
    color: string,
    extra: Partial<ReturnType<typeof createNode>> = {},
  ) =>
    createNode("text", {
      name,
      text: name,
      x,
      y,
      w,
      h: Math.round(size * 1.4),
      fontSize: size,
      fontWeight: weight,
      textColor: color,
      ...extra,
    });

  const nowPlaying = createNode("frame", {
    name: "Now playing",
    x: 80,
    y: 80,
    w: 360,
    h: 620,
    radius: 28,
    fill: "@paper",
    children: [
      createNode("rect", { name: "Cover", x: 24, y: 24, w: 312, h: 312, radius: 20, fill: "@accent" }),
      createNode("ellipse", { name: "Disc", x: 124, y: 124, w: 112, h: 112, radius: 0, fill: "@paper", opacity: 0.9 }),
      createNode("ellipse", { name: "Disc hole", x: 168, y: 168, w: 24, h: 24, radius: 0, fill: "@ink" }),
      text("Midnight Drive", 24, 352, 300, 26, 600, "@ink"),
      text("Neon Coast", 24, 390, 300, 15, 400, "@muted"),
      createNode("rect", { name: "Progress track", x: 24, y: 442, w: 312, h: 4, radius: 2, fill: "@mist" }),
      createNode("rect", { name: "Progress", x: 24, y: 442, w: 214, h: 4, radius: 2, fill: "@ink" }),
      text("2:14", 24, 454, 40, 11, 400, "@muted"),
      text("4:02", 296, 454, 40, 11, 400, "@muted", { align: "right" }),
      createNode("ellipse", { name: "Play", x: 142, y: 502, w: 76, h: 76, radius: 0, fill: "@ink" }),
      text("▶", 168, 526, 24, 22, 400, "#ffffff", { align: "center", name: "▶" }),
      text("Shuffle", 40, 530, 60, 12, 400, "@muted"),
      text("Queue", 260, 530, 60, 12, 400, "@muted"),
    ],
  });

  const buttons = createNode("frame", {
    name: "Components",
    x: 480,
    y: 80,
    w: 300,
    h: 320,
    radius: 20,
    fill: "@paper",
    stack: { dir: "column", gap: 12, pad: 20 },
    children: [
      text("Buttons", 0, 0, 260, 13, 500, "@muted"),
      createNode("frame", {
        name: "Primary",
        w: 260,
        h: 46,
        radius: 10,
        fill: "@ink",
        stack: { dir: "row", gap: 8, pad: 12 },
        children: [
          createNode("icon", { name: "PlayArrow", w: 18, h: 18, icon: muiIcon("PlayArrow"), textColor: "#ffffff" }),
          text("Play now", 0, 0, 210, 14, 500, "#ffffff"),
        ],
      }),
      createNode("frame", {
        name: "Secondary",
        w: 260,
        h: 46,
        radius: 10,
        fill: "none",
        border: { color: "@ink", width: 1 },
        stack: { dir: "row", gap: 8, pad: 12 },
        children: [
          createNode("icon", { name: "QueueMusic", w: 18, h: 18, icon: muiIcon("QueueMusic", "outlined"), textColor: "@ink" }),
          text("Add to queue", 0, 0, 210, 14, 500, "@ink"),
        ],
      }),
      createNode("frame", {
        name: "Accent",
        w: 260,
        h: 46,
        radius: 10,
        fill: "@accent",
        stack: { dir: "row", gap: 8, pad: 12 },
        children: [
          createNode("icon", { name: "Share", w: 18, h: 18, icon: muiIcon("Share", "rounded"), textColor: "#ffffff" }),
          text("Share mix", 0, 0, 210, 14, 500, "#ffffff"),
        ],
      }),
      text("Radii and fills come from tokens.", 0, 0, 260, 11.5, 400, "@muted"),
    ],
  });

  const tokenNames = Object.keys(tokens);
  const tokenFrame = createNode("frame", {
    name: "Tokens",
    x: 820,
    y: 80,
    w: 210,
    h: 60 + tokenNames.length * 36,
    radius: 20,
    fill: "@paper",
    stack: { dir: "column", gap: 8, pad: 16 },
    children: [
      text("Colors", 0, 0, 178, 13, 500, "@muted"),
      ...tokenNames.map((name) => createNode("rect", { name, w: 178, h: 28, radius: 8, fill: `@${name}`, border: { color: "#00000018", width: 1 } })),
    ],
  });

  const watch = createNode("frame", {
    name: "Watch",
    x: 480,
    y: 440,
    w: 190,
    h: 230,
    radius: 44,
    fill: "@ink",
    children: [
      createNode("rect", { name: "Watch cover", x: 22, y: 24, w: 146, h: 146, radius: 14, fill: "@accent" }),
      text("Midnight Drive", 22, 180, 146, 11, 500, "#ffffff"),
      text("2:14 / 4:02", 22, 198, 146, 10, 400, "@muted"),
    ],
  });

  return {
    name: "moonbox",
    tokens,
    root: [nowPlaying, buttons, tokenFrame, watch],
  };
}
