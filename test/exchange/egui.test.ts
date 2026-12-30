import { describe, expect, test } from "bun:test";
import { createDoc, createNode, type DesignDoc, type DesignNode } from "../../src/core/design/model.ts";
import { walkNodes } from "../../src/core/design/tree.ts";
import { exportEgui, hexColor } from "../../src/exchange/code/egui-export.ts";
import { importEgui } from "../../src/exchange/code/egui-import.ts";
import { rustString, snakeCase } from "../../src/exchange/code/rust-text.ts";

function sampleDoc(): DesignDoc {
  const doc = createDoc('Shop "Pro"');
  doc.tokens = { accent: "#4f6bf0", ink: "@accent", spacing: "8" };
  const screen = createNode("frame", { name: "Home screen" });
  const header = createNode("frame", { name: "Header", stack: { dir: "row", gap: 8, pad: 12 } });
  header.children.push(createNode("text", { text: "Welcome", fontSize: 24, fontWeight: 700 }));
  const buy = createNode("rect", { name: "Buy" });
  buy.children.push(createNode("text", { text: "Buy now", fontSize: 14 }));
  header.children.push(buy);
  screen.children.push(header);
  screen.children.push(createNode("rect", { name: "Divider" }));
  screen.children.push(createNode("text", { text: "Settings", fontSize: 14, link: { screen: "Settings" } }));
  screen.children.push(createNode("ellipse", { name: "Loading" }));
  doc.root.push(screen);
  return doc;
}

function nodes(root: DesignNode[]): DesignNode[] {
  const out: DesignNode[] = [];
  walkNodes(root, (node) => out.push(node));
  return out;
}

describe("egui helpers", () => {
  test("names become Rust identifiers", () => {
    expect(snakeCase("Home screen")).toBe("home_screen");
    expect(snakeCase("TopBar 2")).toBe("top_bar_2");
    expect(snakeCase("2fa")).toBe("_2fa");
    expect(snakeCase("match")).toBe("match_ui");
    expect(snakeCase("…")).toBe("screen");
  });

  test("strings are escaped the way Rust reads them", () => {
    expect(rustString('say "hi"')).toBe('"say \\"hi\\""');
    expect(rustString("a\\b\nc")).toBe('"a\\\\b\\nc"');
  });

  test("colors parse as hex triples only", () => {
    expect(hexColor("#f00")).toEqual([255, 0, 0]);
    expect(hexColor("#4f6bf0")).toEqual([79, 107, 240]);
    expect(hexColor("#4f6bf0ff")).toEqual([79, 107, 240]);
    expect(hexColor("#nope")).toBeNull();
    expect(hexColor("red")).toBeNull();
  });
});

describe("export to egui", () => {
  test("writes tokens, a function per screen and a show helper", () => {
    const code = exportEgui(sampleDoc());
    expect(code).toContain("pub const ACCENT: egui::Color32 = egui::Color32::from_rgb(79, 107, 240);");
    expect(code).toContain("pub const INK: egui::Color32 = egui::Color32::from_rgb(79, 107, 240);");
    expect(code).not.toContain("SPACING");
    expect(code).toContain("pub fn home_screen(ui: &mut egui::Ui) {");
    expect(code).toContain("ui.horizontal(|ui| {");
    expect(code).toContain('ui.heading("Welcome");');
    expect(code).toContain('if ui.button("Buy now").clicked() {');
    expect(code).toContain("ui.separator();");
    expect(code).toContain('if ui.link("Settings").clicked() {');
    expect(code).toContain("// TODO: navigate to Settings");
    expect(code).toContain("ui.spinner();");
    expect(code).toContain("pub fn show(ctx: &egui::Context) {");
    expect(code).toContain("home_screen(ui);");
  });

  test("keeps the design name in the header and quotes it safely", () => {
    expect(exportEgui(sampleDoc())).toContain('// Generated from "Shop \\"Pro\\"" by Slate.');
  });

  test("an empty design still gives a valid module", () => {
    const code = exportEgui(createDoc("Empty"));
    expect(code).toContain("use eframe::egui;");
    expect(code).not.toContain("pub fn show");
  });
});

const LOCAL_LLM_STYLE = `
use eframe::egui;

impl App {
    pub(super) fn settings_page(&mut self, ui: &mut egui::Ui) {
        egui::ScrollArea::vertical().auto_shrink([false, false]).show(ui, |ui| {
            ui.heading("Settings");
            ui.horizontal(|ui| {
                ui.label("Theme");
                if ui.button("Save").clicked() { self.save(); }
                ui.checkbox(&mut self.dark, "Dark mode");
            });
            ui.separator();
            egui::ComboBox::from_label("Language").selected_text("English").show_ui(ui, |ui| {
                ui.selectable_value(&mut self.lang, Lang::En, "English");
            });
            ui.spinner();
        });
    }
}
`;

describe("import from egui", () => {
  test("reads a page function into a screen of frames and widgets", () => {
    const doc = importEgui(LOCAL_LLM_STYLE, "Local LLM");
    expect(doc.name).toBe("Local LLM");
    expect(doc.root).toHaveLength(1);
    const page = doc.root[0];
    expect(page.name).toBe("Settings page");
    expect(page.stack?.dir).toBe("column");

    const scroll = page.children[0];
    expect(scroll.name).toBe("Scroll");
    const names = scroll.children.map((child) => child.name);
    expect(names).toEqual(["Settings", "Row", "Separator", "Combo: Language", "Spinner"]);

    const row = scroll.children[1];
    expect(row.stack?.dir).toBe("row");
    expect(row.children.map((child) => child.type)).toEqual(["text", "rect", "text"]);
    expect(row.children[1].children[0].text).toBe("Save");
    expect(row.children[2].text).toBe("☐ Dark mode");

    const combo = scroll.children[3];
    expect(combo.children.map((child) => child.text)).toEqual(["English"]);
  });

  test("frames are sized around their content and laid out", () => {
    const doc = importEgui(LOCAL_LLM_STYLE);
    const page = doc.root[0];
    expect(page.w).toBeGreaterThan(100);
    expect(page.h).toBeGreaterThan(100);
    // Root frames are placed side by side, not on top of each other.
    const two = importEgui('pub fn a(ui: &mut egui::Ui) { ui.label("A"); }\npub fn b(ui: &mut egui::Ui) { ui.label("B"); }');
    expect(two.root).toHaveLength(2);
    expect(two.root[1].x).toBeGreaterThan(two.root[0].x + two.root[0].w);
  });

  test("unrelated Rust is ignored, malformed code never throws", () => {
    const doc = importEgui(`
      struct Config { name: String }
      fn helper(x: i32) -> i32 { x + 1 }
      let value = match page { Page::Home => 1 };
      ui.horizontal(|ui| {
          ui.label("Only this survives");
    `);
    const texts = nodes(doc.root)
      .filter((node) => node.type === "text")
      .map((node) => node.text);
    expect(texts).toEqual(["Only this survives"]);
    expect(importEgui("").root).toEqual([]);
  });
});

describe("round trip", () => {
  test("export then import keeps the screens and their text", () => {
    const back = importEgui(exportEgui(sampleDoc()), "Shop");
    expect(back.root).toHaveLength(1);
    expect(back.root[0].name).toBe("Home screen");
    const texts = nodes(back.root)
      .filter((node) => node.type === "text")
      .map((node) => node.text);
    expect(texts).toContain("Welcome");
    expect(texts).toContain("Buy now");
    expect(texts).toContain("Settings");
    expect(nodes(back.root).some((node) => node.type === "ellipse")).toBe(true);
    expect(nodes(back.root).some((node) => node.name === "Row" && node.stack?.dir === "row")).toBe(true);
  });

  test("import then export stays valid Rust", () => {
    const code = exportEgui(importEgui(LOCAL_LLM_STYLE));
    expect(code).toContain("pub fn settings_page(ui: &mut egui::Ui) {");
    expect(code).toContain('ui.heading("Settings");');
    expect(code).toContain('if ui.button("Save").clicked() {');
    // Every block that opens is closed again.
    expect(code.match(/\{/g) ?? []).toHaveLength((code.match(/\}/g) ?? []).length);
  });
});
