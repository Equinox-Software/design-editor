// Ready-made layers for the components of the frameworks, built around plain
// frames, texts and icons, so a design stays editable down to the last part.

import type { ComponentId } from "./components.ts";
import { muiIcon } from "../icons/mui-icons.ts";
import { createNode, type DesignNode } from "../design/model.ts";

const BUTTON_FILL = "#4F6BF0";
const WHITE = "#FFFFFF";
const INK = "#1F2329";
const MUTED = "#6B6F7A";
const SOFT = "#5A5F6B";
const LINE = "#C4C7CF";
const PANEL_LINE = "#E2E4EA";
const HAIRLINE = "#E4E7EE";

const text = (name: string, value: string, x: number, y: number, w: number, h: number, extra: Partial<DesignNode> = {}): DesignNode =>
  createNode("text", { name, text: value, x, y, w, h, fill: "none", fontSize: 14, ...extra });

const box = (type: "frame" | "rect" | "ellipse", name: string, x: number, y: number, w: number, h: number, extra: Partial<DesignNode> = {}): DesignNode =>
  createNode(type, { name, x, y, w, h, ...extra });

const icon = (name: string, glyph: string, x: number, y: number, size: number, textColor: string): DesignNode =>
  createNode("icon", { name, icon: muiIcon(glyph), x, y, w: size, h: size, textColor });

const hairline = (w: number, y: number): DesignNode => box("rect", "Divider", 0, y, w, 1, { fill: HAIRLINE, radius: 0, component: "divider" });

const field = (name: string, w: number, children: DesignNode[], component: ComponentId): DesignNode =>
  box("frame", name, 0, 0, w, 44, { fill: WHITE, border: { color: LINE, width: 1 }, radius: 8, component, children });

const buttonRow = (name: string, labels: string[], component: ComponentId, isActive: (at: number) => boolean): DesignNode =>
  box("frame", name, 0, 0, labels.length * 88, 40, {
    fill: WHITE,
    border: { color: LINE, width: 1 },
    radius: 8,
    clip: true,
    component,
    children: labels.map((label, at) =>
      box("frame", label, at * 88, 0, 88, 40, {
        fill: isActive(at) ? BUTTON_FILL : "none",
        component: "none",
        children: [
          ...(at > 0 ? [box("rect", "Divider", 0, 0, 1, 40, { fill: LINE, radius: 0, component: "divider" })] : []),
          text("Label", label, 0, 10, 88, 20, { align: "center", fontWeight: 600, textColor: isActive(at) ? WHITE : INK }),
        ],
      }),
    ),
  });

const LAYERS: Record<ComponentId, () => DesignNode> = {
  button: () =>
    box("frame", "Button", 0, 0, 120, 40, {
      fill: BUTTON_FILL,
      radius: 8,
      component: "button",
      children: [text("Label", "Button", 0, 10, 120, 20, { align: "center", textColor: WHITE, fontSize: 14, fontWeight: 600 })],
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
  select: () =>
    box("frame", "Select", 0, 0, 200, 44, {
      fill: WHITE,
      border: { color: LINE, width: 1 },
      radius: 8,
      component: "select",
      children: [text("Value", "Choose…", 12, 12, 160, 20, { textColor: MUTED }), text("Chevron", "▾", 172, 12, 16, 20, { align: "center", textColor: MUTED })],
    }),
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
  chip: () =>
    box("frame", "Chip", 0, 0, 80, 28, {
      fill: "#EEF0FF",
      radius: 14,
      component: "chip",
      children: [text("Label", "Chip", 0, 5, 80, 18, { align: "center", textColor: "#3A4CC7", fontSize: 12, fontWeight: 500 })],
    }),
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
  alert: () =>
    box("frame", "Alert", 0, 0, 300, 56, {
      fill: "#EAF4FF",
      border: { color: "#B8DCFF", width: 1 },
      radius: 8,
      component: "alert",
      children: [text("Message", "Important notice", 16, 18, 268, 20, { textColor: "#154A7A" })],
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
  avatar: () =>
    box("ellipse", "Avatar", 0, 0, 40, 40, {
      fill: BUTTON_FILL,
      component: "avatar",
      children: [text("Initial", "A", 0, 9, 40, 22, { align: "center", textColor: WHITE, fontSize: 16, fontWeight: 600 })],
    }),
  progress: () =>
    box("frame", "Progress", 0, 0, 220, 8, {
      fill: HAIRLINE,
      radius: 999,
      component: "progress",
      children: [box("rect", "Value", 0, 0, 140, 8, { fill: BUTTON_FILL, radius: 999, component: "none" })],
    }),
  spinner: () =>
    box("ellipse", "Spinner", 0, 0, 28, 28, {
      fill: "none",
      border: { color: LINE, width: 3 },
      component: "spinner",
    }),
  knob: () => box("ellipse", "Knob", 0, 0, 20, 20, { fill: BUTTON_FILL, component: "knob" }),
  rail: () => box("rect", "Rail", 0, 0, 64, 240, { fill: "#F1F2F6", radius: 12, component: "rail" }),
  divider: () => box("rect", "Divider", 0, 0, 240, 1, { fill: HAIRLINE, radius: 0, component: "divider" }),
  tooltip: () =>
    box("frame", "Tooltip", 0, 0, 140, 32, {
      fill: "#1F2329",
      radius: 6,
      component: "tooltip",
      children: [text("Label", "Tooltip text", 8, 8, 124, 16, { align: "center", textColor: WHITE, fontSize: 12 })],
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
  skeleton: () => box("rect", "Skeleton", 0, 0, 220, 16, { fill: "#E7E9EE", radius: 6, component: "skeleton" }),
  autocomplete: () =>
    field(
      "Autocomplete",
      240,
      [text("Value", "Oak", 12, 12, 190, 20), text("Chevron", "▾", 212, 12, 16, 20, { align: "center", textColor: MUTED })],
      "autocomplete",
    ),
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
  "color-button": () =>
    box("rect", "Color button", 0, 0, 44, 24, { fill: BUTTON_FILL, border: { color: LINE, width: 1 }, radius: 4, component: "color-button" }),
  rating: () =>
    box("frame", "Rating", 0, 0, 132, 24, {
      fill: "none",
      component: "rating",
      children: [0, 1, 2, 3, 4].map((at) => icon(`Star ${at + 1}`, at < 4 ? "Star" : "StarBorder", at * 27, 0, 24, "#F2A200")),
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
  badge: () =>
    box("frame", "Badge", 0, 0, 24, 20, {
      fill: "#C62F3D",
      radius: 10,
      component: "badge",
      children: [text("Count", "4", 0, 2, 24, 16, { align: "center", textColor: WHITE, fontSize: 11, fontWeight: 600 })],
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
  kbd: () =>
    box("frame", "Key", 0, 0, 32, 28, {
      fill: "#F4F5F8",
      border: { color: LINE, width: 1 },
      radius: 6,
      component: "kbd",
      children: [text("Label", "K", 0, 4, 32, 20, { align: "center", fontSize: 13, fontWeight: 600 })],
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
  "radial-progress": () =>
    box("ellipse", "Progress ring", 0, 0, 64, 64, {
      fill: "none",
      border: { color: BUTTON_FILL, width: 5 },
      component: "radial-progress",
      children: [text("Value", "70%", 0, 22, 64, 20, { align: "center", fontSize: 13, fontWeight: 600 })],
    }),
};

/** A ready-made layer for a framework component, placed at the origin. */
export const createComponentLayer = (component: ComponentId): DesignNode => LAYERS[component]();
