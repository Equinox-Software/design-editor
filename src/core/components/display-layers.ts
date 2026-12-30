// Ready-made layers for components that show data or how something is going.

import { type LayerRecipes, BUTTON_FILL, WHITE, MUTED, SOFT, LINE, PANEL_LINE, HAIRLINE, text, box } from "./layer-parts.ts";

export const DISPLAY_LAYERS = {
  avatar: () =>
    box("ellipse", "Avatar", 0, 0, 40, 40, {
      fill: BUTTON_FILL,
      component: "avatar",
      children: [text("Initial", "A", 0, 9, 40, 22, { align: "center", textColor: WHITE, fontSize: 16, fontWeight: 600 })],
    }),
  badge: () =>
    box("frame", "Badge", 0, 0, 24, 20, {
      fill: "#C62F3D",
      radius: 10,
      component: "badge",
      children: [text("Count", "4", 0, 2, 24, 16, { align: "center", textColor: WHITE, fontSize: 11, fontWeight: 600 })],
    }),
  chip: () =>
    box("frame", "Chip", 0, 0, 80, 28, {
      fill: "#EEF0FF",
      radius: 14,
      component: "chip",
      children: [text("Label", "Chip", 0, 5, 80, 18, { align: "center", textColor: "#3A4CC7", fontSize: 12, fontWeight: 500 })],
    }),
  kbd: () =>
    box("frame", "Key", 0, 0, 32, 28, {
      fill: "#F4F5F8",
      border: { color: LINE, width: 1 },
      radius: 6,
      component: "kbd",
      children: [text("Label", "K", 0, 4, 32, 20, { align: "center", fontSize: 13, fontWeight: 600 })],
    }),
  list: () =>
    box("frame", "List", 0, 0, 260, 104, {
      fill: WHITE,
      border: { color: PANEL_LINE, width: 1 },
      radius: 8,
      component: "list",
      children: [
        text("Row one", "List item one", 16, 16, 228, 20),
        box("rect", "Divider", 0, 52, 260, 1, { fill: HAIRLINE, radius: 0, component: "divider" }),
        text("Row two", "List item two", 16, 68, 228, 20),
      ],
    }),
  table: () =>
    box("frame", "Table", 0, 0, 320, 170, {
      fill: WHITE,
      border: { color: PANEL_LINE, width: 1 },
      radius: 8,
      component: "table",
      children: [
        box("rect", "Header background", 0, 0, 320, 40, { fill: "#F4F5F8", radius: 0, component: "none" }),
        text("Header one", "Name", 12, 12, 140, 20, { fontSize: 13, fontWeight: 600 }),
        text("Header two", "Status", 180, 12, 128, 20, { fontSize: 13, fontWeight: 600 }),
        box("rect", "Divider", 0, 40, 320, 1, { fill: HAIRLINE, radius: 0, component: "divider" }),
        text("Cell one", "Item 1", 12, 56, 140, 20, { fontSize: 13 }),
        text("Cell two", "Ready", 180, 56, 128, 20, { fontSize: 13, textColor: "#2E7D32" }),
        text("Cell three", "Item 2", 12, 96, 140, 20, { fontSize: 13 }),
        text("Cell four", "Draft", 180, 96, 128, 20, { fontSize: 13, textColor: MUTED }),
      ],
    }),
  "tree-view": () =>
    box("frame", "Tree view", 0, 0, 240, 132, {
      fill: "none",
      component: "tree-view",
      children: [
        ["▾  Living room", 0],
        ["▸  Sofas", 20],
        ["▸  Tables", 20],
        ["▸  Bedroom", 0],
      ].map(([label, indent], at) => text(`Row ${at + 1}`, String(label), 8 + Number(indent), 6 + at * 32, 210 - Number(indent), 20)),
    }),
  timeline: () =>
    box("frame", "Timeline", 0, 0, 260, 168, {
      fill: "none",
      component: "timeline",
      children: [
        box("rect", "Line", 9, 12, 2, 136, { fill: HAIRLINE, component: "none" }),
        ...["Ordered", "Packed", "Delivered"].flatMap((label, at) => [
          box("ellipse", `Dot ${at + 1}`, 4, 8 + at * 62, 12, 12, { fill: at < 2 ? BUTTON_FILL : LINE, component: "none" }),
          text(label, label, 32, 4 + at * 62, 220, 20, { fontWeight: 600 }),
        ]),
      ],
    }),
  stat: () =>
    box("frame", "Stat", 0, 0, 200, 108, {
      fill: WHITE,
      border: { color: PANEL_LINE, width: 1 },
      radius: 12,
      component: "stat",
      children: [
        text("Title", "Orders", 20, 16, 160, 18, { fontSize: 13, textColor: SOFT }),
        text("Value", "1,284", 20, 36, 160, 38, { fontSize: 30, fontWeight: 700 }),
        text("Change", "↑ 12% this month", 20, 78, 160, 18, { fontSize: 12, textColor: "#2E7D32" }),
      ],
    }),
  chat: () =>
    box("frame", "Chat bubble", 0, 0, 260, 56, {
      fill: "#EDEFF4",
      radius: 16,
      component: "chat",
      children: [text("Message", "Is this still available?", 16, 18, 228, 20)],
    }),
  alert: () =>
    box("frame", "Alert", 0, 0, 300, 56, {
      fill: "#EAF4FF",
      border: { color: "#B8DCFF", width: 1 },
      radius: 8,
      component: "alert",
      children: [text("Message", "Important notice", 16, 18, 268, 20, { textColor: "#154A7A" })],
    }),
  snackbar: () =>
    box("frame", "Snackbar", 0, 0, 340, 48, {
      fill: "#323232",
      radius: 6,
      component: "snackbar",
      children: [
        text("Message", "Saved", 16, 14, 220, 20, { textColor: WHITE }),
        text("Action", "Undo", 268, 14, 56, 20, { align: "right", textColor: "#AEBBFF", fontWeight: 600 }),
      ],
    }),
  progress: () =>
    box("frame", "Progress", 0, 0, 220, 8, {
      fill: HAIRLINE,
      radius: 999,
      component: "progress",
      children: [box("rect", "Value", 0, 0, 140, 8, { fill: BUTTON_FILL, radius: 999, component: "none" })],
    }),
  "radial-progress": () =>
    box("ellipse", "Progress ring", 0, 0, 64, 64, {
      fill: "none",
      border: { color: BUTTON_FILL, width: 5 },
      component: "radial-progress",
      children: [text("Value", "70%", 0, 22, 64, 20, { align: "center", fontSize: 13, fontWeight: 600 })],
    }),
  spinner: () =>
    box("ellipse", "Spinner", 0, 0, 28, 28, {
      fill: "none",
      border: { color: LINE, width: 3 },
      component: "spinner",
    }),
  skeleton: () => box("rect", "Skeleton", 0, 0, 220, 16, { fill: "#E7E9EE", radius: 6, component: "skeleton" }),
} satisfies LayerRecipes;
