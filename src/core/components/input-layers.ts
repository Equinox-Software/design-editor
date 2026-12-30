// Ready-made layers for components people enter or choose something with.

import { type LayerRecipes, BUTTON_FILL, WHITE, MUTED, LINE, text, box, icon, field, buttonRow } from "./layer-parts.ts";

export const INPUT_LAYERS = {
  button: () =>
    box("frame", "Button", 0, 0, 120, 40, {
      fill: BUTTON_FILL,
      radius: 8,
      component: "button",
      children: [text("Label", "Button", 0, 10, 120, 20, { align: "center", textColor: WHITE, fontSize: 14, fontWeight: 600 })],
    }),
  "button-group": () => buttonRow("Button group", ["Left", "Center", "Right"], "button-group", () => false),
  "toggle-group": () => buttonRow("Toggle buttons", ["Day", "Week", "Month"], "toggle-group", (at) => at === 0),
  fab: () =>
    box("frame", "Floating button", 0, 0, 56, 56, { fill: BUTTON_FILL, radius: 28, component: "fab", children: [icon("Add", "Add", 16, 16, 24, WHITE)] }),
  link: () =>
    box("frame", "Link", 0, 0, 96, 24, {
      fill: "none",
      component: "link",
      children: [text("Label", "Read more", 0, 2, 96, 20, { textColor: "#3A4CC7", fontWeight: 500 })],
    }),
  input: () =>
    box("frame", "Input", 0, 0, 240, 44, {
      fill: WHITE,
      border: { color: LINE, width: 1 },
      radius: 8,
      component: "input",
      children: [text("Placeholder", "Placeholder", 12, 12, 216, 20, { textColor: MUTED })],
    }),
  textarea: () =>
    box("frame", "Text area", 0, 0, 240, 96, {
      fill: WHITE,
      border: { color: LINE, width: 1 },
      radius: 8,
      component: "textarea",
      children: [text("Placeholder", "Write a message…", 12, 12, 216, 72, { textColor: MUTED })],
    }),
  "number-field": () =>
    field(
      "Number field",
      140,
      [
        text("Minus", "−", 12, 12, 16, 20, { align: "center", textColor: MUTED }),
        text("Value", "12", 40, 12, 60, 20, { align: "center" }),
        text("Plus", "+", 112, 12, 16, 20, { align: "center", textColor: MUTED }),
      ],
      "number-field",
    ),
  "date-picker": () =>
    field("Date picker", 200, [text("Value", "24.12.2026", 12, 12, 140, 20), icon("Calendar", "CalendarMonth", 168, 12, 20, MUTED)], "date-picker"),
  "file-input": () =>
    box("frame", "File input", 0, 0, 280, 44, {
      fill: WHITE,
      border: { color: LINE, width: 1 },
      radius: 8,
      clip: true,
      component: "file-input",
      children: [
        box("frame", "Choose file", 0, 0, 112, 44, {
          fill: "#EDEFF4",
          component: "button",
          children: [text("Label", "Choose file", 0, 12, 112, 20, { align: "center", fontWeight: 600 })],
        }),
        text("File", "No file chosen", 124, 12, 144, 20, { textColor: MUTED }),
      ],
    }),
  select: () =>
    box("frame", "Select", 0, 0, 200, 44, {
      fill: WHITE,
      border: { color: LINE, width: 1 },
      radius: 8,
      component: "select",
      children: [text("Value", "Choose…", 12, 12, 160, 20, { textColor: MUTED }), text("Chevron", "▾", 172, 12, 16, 20, { align: "center", textColor: MUTED })],
    }),
  autocomplete: () =>
    field(
      "Autocomplete",
      240,
      [text("Value", "Oak", 12, 12, 190, 20), text("Chevron", "▾", 212, 12, 16, 20, { align: "center", textColor: MUTED })],
      "autocomplete",
    ),
  "color-button": () =>
    box("rect", "Color button", 0, 0, 44, 24, { fill: BUTTON_FILL, border: { color: LINE, width: 1 }, radius: 4, component: "color-button" }),
  checkbox: () =>
    box("frame", "Checkbox", 0, 0, 160, 24, {
      fill: "none",
      component: "none",
      children: [
        box("rect", "Checkbox box", 0, 2, 20, 20, { fill: WHITE, border: { color: LINE, width: 1 }, radius: 4, component: "checkbox" }),
        text("Label", "Checkbox", 28, 2, 132, 20),
      ],
    }),
  radio: () =>
    box("frame", "Radio", 0, 0, 160, 24, {
      fill: "none",
      component: "none",
      children: [
        box("ellipse", "Radio button", 0, 2, 20, 20, { fill: WHITE, border: { color: LINE, width: 1 }, component: "radio" }),
        text("Label", "Option", 28, 2, 132, 20),
      ],
    }),
  switch: () =>
    box("frame", "Switch", 0, 0, 52, 28, {
      fill: BUTTON_FILL,
      radius: 14,
      component: "switch",
      children: [box("ellipse", "Thumb", 24, 2, 24, 24, { fill: WHITE, radius: 12, component: "none" })],
    }),
  slider: () =>
    box("frame", "Slider", 0, 0, 220, 24, {
      fill: "none",
      component: "slider",
      children: [
        box("rect", "Rail", 0, 10, 220, 4, { fill: LINE, radius: 2, component: "rail" }),
        box("ellipse", "Knob", 120, 2, 20, 20, { fill: BUTTON_FILL, component: "knob" }),
      ],
    }),
  knob: () => box("ellipse", "Knob", 0, 0, 20, 20, { fill: BUTTON_FILL, component: "knob" }),
  rail: () => box("rect", "Rail", 0, 0, 64, 240, { fill: "#F1F2F6", radius: 12, component: "rail" }),
  rating: () =>
    box("frame", "Rating", 0, 0, 132, 24, {
      fill: "none",
      component: "rating",
      children: [0, 1, 2, 3, 4].map((at) => icon(`Star ${at + 1}`, at < 4 ? "Star" : "StarBorder", at * 27, 0, 24, "#F2A200")),
    }),
} satisfies LayerRecipes;
