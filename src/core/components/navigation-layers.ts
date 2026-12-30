// Ready-made layers for components that lead through an app.

import { type LayerRecipes, BUTTON_FILL, WHITE, INK, MUTED, SOFT, PANEL_LINE, HAIRLINE, text, box, icon } from "./layer-parts.ts";

export const NAVIGATION_LAYERS = {
  "app-bar": () =>
    box("frame", "App bar", 0, 0, 375, 56, {
      fill: BUTTON_FILL,
      component: "app-bar",
      children: [
        icon("Menu", "Menu", 16, 16, 24, WHITE),
        text("Title", "Title", 56, 16, 240, 24, { textColor: WHITE, fontSize: 18, fontWeight: 600 }),
        icon("Account", "AccountCircle", 335, 16, 24, WHITE),
      ],
    }),
  drawer: () =>
    box("frame", "Drawer", 0, 0, 240, 320, {
      fill: WHITE,
      border: { color: PANEL_LINE, width: 1 },
      component: "drawer",
      children: [
        text("Title", "Menu", 20, 20, 200, 24, { fontSize: 16, fontWeight: 600 }),
        ...[
          ["Home", "Home"],
          ["Orders", "ListAlt"],
          ["Settings", "Settings"],
        ].flatMap(([label, glyph], at) => [icon(`${label} icon`, glyph, 20, 66 + at * 48, 22, SOFT), text(label, label, 56, 67 + at * 48, 164, 20)]),
      ],
    }),
  "bottom-nav": () =>
    box("frame", "Bottom navigation", 0, 0, 375, 64, {
      fill: WHITE,
      border: { color: PANEL_LINE, width: 1 },
      component: "bottom-nav",
      children: [
        ["Home", "Home"],
        ["Search", "Search"],
        ["Profile", "Person"],
      ].flatMap(([label, glyph], at) => {
        const color = at === 0 ? BUTTON_FILL : SOFT;
        return [
          icon(`${label} icon`, glyph, 50 + at * 125, 10, 24, color),
          text(label, label, at * 125, 38, 125, 18, { align: "center", fontSize: 12, textColor: color }),
        ];
      }),
    }),
  tabs: () =>
    box("frame", "Tabs", 0, 0, 280, 44, {
      fill: "none",
      component: "tabs",
      children: [
        box("frame", "Tab one", 0, 0, 120, 40, {
          fill: WHITE,
          radius: 6,
          component: "tab",
          children: [text("Label", "Overview", 0, 10, 120, 20, { align: "center", fontWeight: 600 })],
        }),
        box("frame", "Tab two", 130, 0, 120, 40, {
          fill: "none",
          radius: 6,
          component: "tab",
          children: [text("Label", "Details", 0, 10, 120, 20, { align: "center", textColor: SOFT })],
        }),
      ],
    }),
  tab: () =>
    box("frame", "Tab", 0, 0, 100, 36, {
      fill: WHITE,
      border: { color: PANEL_LINE, width: 1 },
      radius: 6,
      component: "tab",
      children: [text("Label", "Tab", 0, 8, 100, 20, { align: "center", fontWeight: 600 })],
    }),
  menu: () =>
    box("frame", "Menu", 0, 0, 200, 132, {
      fill: WHITE,
      border: { color: PANEL_LINE, width: 1 },
      radius: 8,
      component: "menu",
      children: [
        text("Item one", "Item one", 12, 12, 176, 20),
        text("Item two", "Item two", 12, 56, 176, 20),
        text("Item three", "Item three", 12, 100, 176, 20),
      ],
    }),
  breadcrumbs: () =>
    box("frame", "Breadcrumbs", 0, 0, 260, 24, {
      fill: "none",
      component: "breadcrumbs",
      children: [
        text("Home", "Home", 0, 2, 42, 20, { textColor: SOFT }),
        text("Slash one", "/", 46, 2, 10, 20, { textColor: MUTED }),
        text("Section", "Furniture", 60, 2, 66, 20, { textColor: SOFT }),
        text("Slash two", "/", 130, 2, 10, 20, { textColor: MUTED }),
        text("Page", "Sofas", 144, 2, 100, 20, { fontWeight: 600 }),
      ],
    }),
  pagination: () =>
    box("frame", "Pagination", 0, 0, 212, 36, {
      fill: "none",
      component: "pagination",
      children: ["‹", "1", "2", "3", "›"].map((label, at) =>
        box("frame", `Page ${label}`, at * 44, 0, 36, 36, {
          fill: label === "1" ? BUTTON_FILL : "none",
          radius: 18,
          component: "none",
          children: [text("Label", label, 0, 8, 36, 20, { align: "center", textColor: label === "1" ? WHITE : INK })],
        }),
      ),
    }),
  stepper: () =>
    box("frame", "Stepper", 0, 0, 360, 60, {
      fill: "none",
      component: "stepper",
      children: [
        box("rect", "Line", 60, 13, 240, 2, { fill: HAIRLINE, component: "none" }),
        ...["Cart", "Address", "Payment"].flatMap((label, at) => [
          box("ellipse", `Step ${at + 1}`, 46 + at * 120, 0, 28, 28, {
            fill: at < 2 ? BUTTON_FILL : "#6B6F7A",
            component: "none",
            children: [text("Number", String(at + 1), 0, 5, 28, 18, { align: "center", textColor: WHITE, fontSize: 13, fontWeight: 600 })],
          }),
          text(label, label, at * 120, 36, 120, 18, { align: "center", fontSize: 13 }),
        ]),
      ],
    }),
  footer: () =>
    box("frame", "Footer", 0, 0, 640, 96, {
      fill: "#EDEFF4",
      component: "footer",
      children: [
        text("Copyright", "© Company", 24, 38, 180, 20, { textColor: SOFT }),
        ...["About", "Contact", "Privacy"].map((label, at) => text(label, label, 380 + at * 84, 38, 80, 20)),
      ],
    }),
} satisfies LayerRecipes;
