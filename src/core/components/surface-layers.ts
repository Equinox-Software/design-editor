// Ready-made layers for components that hold others or lie above them.

import { type LayerRecipes, BUTTON_FILL, WHITE, MUTED, SOFT, LINE, PANEL_LINE, HAIRLINE, text, box, icon, hairline } from "./layer-parts.ts";

export const SURFACE_LAYERS = {
  card: () =>
    box("frame", "Card", 0, 0, 240, 140, {
      fill: WHITE,
      border: { color: PANEL_LINE, width: 1 },
      radius: 12,
      component: "card",
      children: [
        text("Title", "Card title", 16, 16, 208, 22, { fontSize: 16, fontWeight: 600 }),
        text("Body", "Supporting text for this card.", 16, 44, 208, 64, { fontSize: 13, textColor: SOFT }),
      ],
    }),
  dialog: () =>
    box("frame", "Dialog", 0, 0, 320, 200, {
      fill: WHITE,
      border: { color: PANEL_LINE, width: 1 },
      radius: 12,
      component: "dialog",
      children: [
        text("Title", "Dialog title", 20, 20, 280, 24, { fontSize: 18, fontWeight: 600 }),
        text("Body", "Dialog content goes here.", 20, 52, 280, 72),
        box("frame", "Action button", 200, 144, 100, 36, {
          fill: BUTTON_FILL,
          radius: 8,
          component: "button",
          children: [text("Label", "Action", 0, 8, 100, 20, { align: "center", textColor: WHITE, fontSize: 13, fontWeight: 600 })],
        }),
      ],
    }),
  window: () =>
    box("frame", "Window", 0, 0, 300, 180, {
      fill: "#F8F8F8",
      border: { color: LINE, width: 1 },
      radius: 6,
      component: "window",
      children: [
        text("Title", "Window", 40, 8, 220, 20, { align: "center", fontWeight: 600 }),
        text("Close", "×", 272, 8, 16, 20, { align: "center", textColor: MUTED }),
        hairline(300, 36),
        text("Body", "Window content goes here.", 16, 52, 268, 60),
      ],
    }),
  tooltip: () =>
    box("frame", "Tooltip", 0, 0, 140, 32, {
      fill: "#1F2329",
      radius: 6,
      component: "tooltip",
      children: [text("Label", "Tooltip text", 8, 8, 124, 16, { align: "center", textColor: WHITE, fontSize: 12 })],
    }),
  hero: () =>
    box("frame", "Hero", 0, 0, 640, 280, {
      fill: "#EDEFF4",
      component: "hero",
      children: [
        text("Title", "Say what this is about", 80, 64, 480, 44, { align: "center", fontSize: 32, fontWeight: 700 }),
        text("Body", "One sentence about why it matters.", 80, 120, 480, 24, { align: "center", fontSize: 16, textColor: SOFT }),
        box("frame", "Action button", 250, 176, 140, 44, {
          fill: BUTTON_FILL,
          radius: 8,
          component: "button",
          children: [text("Label", "Get started", 0, 12, 140, 20, { align: "center", textColor: WHITE, fontWeight: 600 })],
        }),
      ],
    }),
  accordion: () =>
    box("frame", "Accordion", 0, 0, 320, 148, {
      fill: WHITE,
      border: { color: PANEL_LINE, width: 1 },
      radius: 8,
      component: "accordion",
      children: [
        text("Open title", "Delivery", 16, 14, 260, 20, { fontWeight: 600 }),
        text("Open mark", "▴", 288, 14, 16, 20, { align: "center", textColor: MUTED }),
        text("Open content", "Arrives within four weeks.", 16, 44, 288, 40, { fontSize: 13, textColor: SOFT }),
        hairline(320, 99),
        text("Closed title", "Payment", 16, 114, 260, 20, { fontWeight: 600 }),
        text("Closed mark", "▾", 288, 114, 16, 20, { align: "center", textColor: MUTED }),
      ],
    }),
  carousel: () =>
    box("frame", "Carousel", 0, 0, 360, 200, {
      fill: "#EDEFF4",
      radius: 12,
      clip: true,
      component: "carousel",
      children: [
        text("Picture", "Picture", 0, 90, 360, 20, { align: "center", textColor: MUTED }),
        ...[
          ["Previous", "ChevronLeft", 12],
          ["Next", "ChevronRight", 312],
        ].map(([name, glyph, x]) =>
          box("ellipse", String(name), Number(x), 82, 36, 36, { fill: WHITE, component: "none", children: [icon("Arrow", String(glyph), 6, 6, 24, SOFT)] }),
        ),
      ],
    }),
  divider: () => box("rect", "Divider", 0, 0, 240, 1, { fill: HAIRLINE, radius: 0, component: "divider" }),
} satisfies LayerRecipes;
