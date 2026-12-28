import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseJava } from "../codebase/java.ts";
import { mergeBundles, parseProperties, registeredPages } from "../codebase/java-project.ts";
import { arrangeScreens, Codebase, schemaFor } from "../codebase/scan.ts";
import { createNode, walkNodes, type DesignNode } from "../src/model.ts";
import { parseDesign, serializeDesign } from "../src/format.ts";

// 40 x 30, only the header is read.
const PNG = Buffer.concat([Buffer.from("89504e470d0a1a0a0000000d49484452", "hex"), Buffer.from([0, 0, 0, 40, 0, 0, 0, 30]), Buffer.from("08060000000000000000", "hex")]);

const FILES: Record<string, string | Buffer> = {
  "garden/src/com/example/garden/GardenPage.java": `package com.example.garden;
import com.eclipsesource.tabris.ui.AbstractPage;
public abstract class GardenPage extends AbstractPage { }`,
  "garden/src/com/example/garden/Messages.java": `package com.example.garden;
import org.eclipse.osgi.util.NLS;
public class Messages extends NLS {
  private static final String BUNDLE_NAME = "com.example.garden.messages";
  public static String title;
  public static String water;
  static { NLS.initializeMessages(BUNDLE_NAME, Messages.class); }
}`,
  "garden/src/com/example/garden/messages.properties": "title=Garden\nwater=Water plants\n",
  "garden/src/com/example/garden/messages_de.properties": "title=Garten\nwater=Pflanzen gie\\u00dfen\n",
  "garden/src/com/example/garden/PlantPage.java": `package com.example.garden;
import com.eclipsesource.tabris.ui.PageData;
import org.eclipse.swt.SWT;
import org.eclipse.swt.graphics.Image;
import org.eclipse.swt.layout.GridData;
import org.eclipse.swt.layout.GridLayout;
import org.eclipse.swt.widgets.*;
public class PlantPage extends GardenPage {
  private static final int ROWS = 3;
  @Override
  public void createContent(Composite parent, PageData data) {
    GridLayout layout = new GridLayout(2, false);
    parent.setLayout(layout);
    for (int i = 0; i < ROWS; i++) {
      Label label = new Label(parent, SWT.NONE);
      label.setText("Plant " + (i + 1));
      Text amount = new Text(parent, SWT.BORDER);
      amount.setLayoutData(new GridData(SWT.FILL, SWT.CENTER, true, false));
    }
    if (ROWS > 5) {
      new Label(parent, SWT.NONE).setText("Never shown");
    }
    Button water = new Button(parent, SWT.PUSH);
    water.setText(Messages.water);
    water.setLayoutData(new GridData(SWT.FILL, SWT.END, true, true, 2, 1));
  }
}`,
  "garden/res/values/colors.xml": '<resources><color name="toolbarColor">#225533</color></resources>',
  "web/forms/plants/search_uiSchema.json": JSON.stringify({
    type: "VerticalLayout",
    elements: [
      { type: "HorizontalLayout", elements: [{ type: "Control", scope: "#/properties/name", label: "${plant.name}" }, { type: "Control", scope: "#/properties/hardy" }] },
      { type: "Control", scope: "#/properties/family" },
    ],
  }),
  "web/forms/plants/search_schema.json": JSON.stringify({
    type: "object",
    properties: { name: { type: "string" }, hardy: { type: "boolean", title: "Hardy" }, family: { type: "string", enum: ["Roses", "Daisies"] } },
  }),
  "web/messages/messages.properties": "plant.name=Plant name\n",
  "web/messages/messages_de.properties": "plant.name=Pflanzenname\n",
  "web/messages/messages.json": JSON.stringify({ plant: { name: "Plant name" } }),
  "web/messages/messages.de.json": JSON.stringify({ plant: { name: { defaultMessage: "Pflanzenname", description: "Name of the plant" } } }),
  "garden/img/leaf.png": PNG,
};

let root = "";
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "slate-code-"));
  for (const [path, content] of Object.entries(FILES)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), content);
  }
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

const layers = (node: DesignNode): DesignNode[] => {
  const found: DesignNode[] = [];
  walkNodes([node], (entry) => void found.push(entry));
  return found;
};
const textsOf = (node: DesignNode): string[] => layers(node).flatMap((entry) => (entry.type === "text" ? [entry.text] : []));

describe("reading a codebase", () => {
  test("pages and forms are listed with their languages", async () => {
    const { screens, languages } = (await Codebase.open(root, "en")).list();
    expect(screens.map((screen) => [screen.kind, screen.name])).toContainEqual(["page", "PlantPage"]);
    expect(screens.filter((screen) => screen.kind === "form")).toHaveLength(1);
    expect(screens.some((screen) => screen.name === "GardenPage")).toBe(false);
    expect(languages).toEqual(["de"]);
  });

  test("a page is drawn by running its code: loops, conditions and translations", async () => {
    const codebase = await Codebase.open(root, "de");
    const id = codebase.list().screens.find((screen) => screen.kind === "page")!.id;
    const { doc, failed } = await codebase.draw([id], "Garden", { w: 400, h: 700 });
    expect(failed).toEqual([]);
    const [page] = doc.root;
    expect(page).toMatchObject({ w: 400, h: 700, source: id });
    const texts = textsOf(page);
    for (const text of ["Plant 1", "Plant 2", "Plant 3", "Pflanzen gießen"]) expect(texts).toContain(text);
    expect(texts).not.toContain("Never shown");
    expect(layers(page).find((node) => node.name === "Title bar")?.fill).toBe("#225533");
  });

  test("a spanning button at the end fills the width at the bottom of the page", async () => {
    const codebase = await Codebase.open(root, "en");
    const id = codebase.list().screens.find((screen) => screen.kind === "page")!.id;
    const { doc } = await codebase.draw([id], "Garden", { w: 400, h: 700 });
    const button = layers(doc.root[0]).find((node) => node.type === "frame" && textsOf(node).includes("Water plants") && node !== doc.root[0])!;
    expect(button.w).toBeGreaterThan(360);
    expect(button.y + button.h).toBeGreaterThan(680);
    expect(button.y + button.h).toBeLessThanOrEqual(700);
  });

  test("a form is drawn with its data schema and translated labels", async () => {
    const codebase = await Codebase.open(root, "de");
    const id = codebase.list().screens.find((screen) => screen.kind === "form")!.id;
    const { doc, failed } = await codebase.draw([id], "Forms");
    expect(failed).toEqual([]);
    expect(textsOf(doc.root[0]).join("|")).toContain("Pflanzenname");
    expect(doc.root[0].formSchema).toBeDefined();
    expect(doc.jsonforms?.messages).toEqual({ "plant.name": "Pflanzenname" });
    const read = parseDesign(serializeDesign(doc));
    expect(serializeDesign(read)).toBe(serializeDesign(doc));
    expect(read.root[0].source).toBe(id);
  });

  test("an unknown screen is named instead of stopping the others", async () => {
    const codebase = await Codebase.open(root, "en");
    const [{ id }] = codebase.list().screens;
    const { doc, failed } = await codebase.draw(["com.example.Gone", id], "Mixed");
    expect(doc.root).toHaveLength(1);
    expect(failed).toEqual([{ name: "com.example.Gone", reason: "not in the codebase" }]);
  });

  test("a changed file makes the codebase stale", async () => {
    const codebase = await Codebase.open(root, "en");
    const id = codebase.list().screens.find((screen) => screen.kind === "form")!.id;
    await codebase.draw([id], "Forms");
    expect(codebase.isStale()).toBe(false);
    const path = join(root, "web/messages/messages.properties");
    writeFileSync(path, "plant.name=Name\n");
    const { utimesSync } = await import("node:fs");
    utimesSync(path, new Date(), new Date(Date.now() + 5000));
    expect(codebase.isStale()).toBe(true);
  });
});

describe("java sources", () => {
  test("classes, enums, lambdas and generics are parsed", () => {
    const file = parseJava(`package com.example;
      import java.util.*;
      public class Shelf<T extends Comparable<T>> {
        enum Size { SMALL(1), LARGE(2); private final int n; Size(int n) { this.n = n; } }
        private final Map<String, List<T>> rows = new HashMap<>();
        void fill() { rows.forEach((key, value) -> { if (value.isEmpty()) { return; } add(key); }); }
      }`);
    expect(JSON.stringify(file)).toContain("SMALL");
    expect(JSON.stringify(file)).toContain("forEach");
  });

  test("properties keep escapes and continued lines", () => {
    expect(parseProperties("# note\na = one\\\n  two\nb:Gr\\u00fcn\n")).toEqual({ a: "onetwo", b: "Grün" });
  });

  test("the wanted language wins over the default texts", () => {
    const files: Record<string, string> = { "m.properties": "a=1\nb=2", "m_de.properties": "a=eins", "m_fr.properties": "a=un" };
    expect(mergeBundles(Object.keys(files), "de", (path) => files[path])).toEqual({ a: "eins", b: "2" });
  });

  test("pages registered in an activator are found by the constant of their id", () => {
    const found = registeredPages("ui.addPageConfiguration(new PageConfiguration(Ids.PLANT_PAGE, PlantPage.class));");
    for (const [constant, page] of found) expect([constant, page]).toEqual(["PLANT_PAGE", expect.stringContaining("PlantPage")]);
  });
});

describe("arranging and matching", () => {
  test("screens fill rows of a sheet and never overlap", () => {
    const screens = Array.from({ length: 23 }, (_, index) => createNode("frame", { w: 390, h: index % 5 === 0 ? 1400 : 844 }));
    arrangeScreens(screens);
    const width = Math.max(...screens.map((node) => node.x + node.w));
    const height = Math.max(...screens.map((node) => node.y + node.h));
    expect(width / height).toBeGreaterThan(0.7);
    expect(width / height).toBeLessThan(3);
    for (const a of screens) for (const b of screens) if (a !== b) expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false);
  });

  test("the data schema of a ui schema is the file named alike beside it", () => {
    expect(schemaFor("forms/a_uiSchema.json", ["forms/a_uiSchema.json", "forms/a_schema.json", "forms/b_schema.json"])).toBe("forms/a_schema.json");
    expect(schemaFor("forms/c_uiSchema.json", ["forms/c_uiSchema.json", "forms/b_schema.json"])).toBeNull();
  });
});
