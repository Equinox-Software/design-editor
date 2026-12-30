import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { registeredPages } from "../../codebase/java/java-project.ts";
import { parseJava } from "../../codebase/java/parse/parser.ts";
import { arrangeScreens } from "../../codebase/arrange.ts";
import { schemaFor } from "../../codebase/forms.ts";
import { Codebase } from "../../codebase/scan.ts";
import { createNode, type DesignNode } from "../../src/core/design/model.ts";
import { mergeMessageFiles, parseProperties } from "../../src/core/format/i18n.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { walkNodes } from "../../src/core/design/tree.ts";

// Reading a codebase starts git, which takes its time beside other tests.
setDefaultTimeout(30_000);

// 40 x 30, only the header is read.
const PNG = Buffer.concat([
  Buffer.from("89504e470d0a1a0a0000000d49484452", "hex"),
  Buffer.from([0, 0, 0, 40, 0, 0, 0, 30]),
  Buffer.from("08060000000000000000", "hex"),
]);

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
      {
        type: "HorizontalLayout",
        elements: [
          { type: "Control", scope: "#/properties/name", label: "${plant.name}" },
          { type: "Control", scope: "#/properties/hardy" },
        ],
      },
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
  "web/src/pages/plants/PlantSearch.tsx": `import { Alert, Box, Button, Card, CardContent, CardHeader, Checkbox, FormControlLabel, List, ListItem, ListItemText, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from "@mui/material";
import leaf from "../../../../garden/img/leaf.png";

function InternalRow() {
  return <Typography>Internal helper</Typography>;
}

export default function PlantSearch({ title = "Find plants" }: Props) {
  const submit = "Search";
  if (loading) return <Typography>Loading</Typography>;
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2, p: 2 }}>
      <Typography variant="h4">{title}</Typography>
      <Stack direction="row" spacing={1}>
        <TextField label={t("plant.name")} placeholder="Plant name" fullWidth />
        <Button variant="contained">{submit}</Button>
      </Stack>
      <img src={leaf} alt="Leaf" width={64} height={40} />
      <FormControlLabel control={<Checkbox checked />} label="Hardy" />
      <Card>
        <CardHeader title="Family" subheader="Roses and daisies" />
        <CardContent>
          <List>
            <ListItem><ListItemText primary="Roses" secondary="12 plants" /></ListItem>
          </List>
          {error && <Alert severity="error">Could not load</Alert>}
        </CardContent>
      </Card>
      <Table>
        <TableHead><TableRow><TableCell>Name</TableCell><TableCell>Count</TableCell></TableRow></TableHead>
        <TableBody><TableRow><TableCell>Roses</TableCell><TableCell>12</TableCell></TableRow></TableBody>
      </Table>
    </Box>
  );
}

function Hidden() { return <div />; }`,
  "web/src/pages/plants/PlantSearch.test.tsx": `export function TestOnly() { return <div>Should not be listed</div>; }`,
  "web/src/routes/garden/GardenOverview.jsx": `export function GardenOverview() {
  return (
    <div className="min-h-screen bg-base-200 p-4">
      <div className="navbar bg-base-100">
        <span className="text-xl font-bold">Garden</span>
        <button className="btn btn-primary btn-sm">Add</button>
      </div>
      <div className="card bg-base-100 shadow-md">
        <div className="card-body">
          <h2 className="card-title">Watering</h2>
          <label className="input input-bordered flex items-center gap-2">
            <span>Search</span>
            <input type="text" className="grow" placeholder="Plants" />
          </label>
          <label className="label cursor-pointer">
            <span className="label-text">Weekly</span>
            <input type="checkbox" className="toggle" />
          </label>
          <div className="alert alert-success"><span>All watered</span></div>
          <div className="badge badge-primary">3</div>
        </div>
      </div>
    </div>
  );
}`,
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

describe("react sources", () => {
  const reactId = (name: string): string => `web/src/pages/plants/PlantSearch.tsx#${name}`;

  test("React components are listed from TSX and JSX files, test files excluded", async () => {
    const { screens } = (await Codebase.open(root, "en")).list();
    const react = screens.filter((screen) => screen.kind === "react");
    expect(react.map((screen) => [screen.id, screen.name, screen.module])).toEqual([
      ["web/src/routes/garden/GardenOverview.jsx#GardenOverview", "GardenOverview", "Garden"],
      [reactId("PlantSearch"), "PlantSearch", "Plants"],
    ]);
    expect(screens.some((screen) => screen.name === "InternalRow" || screen.name === "TestOnly" || screen.name === "Hidden")).toBe(false);
  });

  test("a React component is drawn from its JSX with props, translations and components", async () => {
    const codebase = await Codebase.open(root, "de");
    const { doc, failed } = await codebase.draw([reactId("PlantSearch")], "Plants", { w: 390, h: 844 });
    expect(failed).toEqual([]);
    const [screen] = doc.root;
    expect(screen).toMatchObject({ w: 390, h: 844, source: reactId("PlantSearch") });
    const texts = textsOf(screen);
    for (const text of [
      "Find plants",
      "Pflanzenname",
      "Plant name",
      "Search",
      "Hardy",
      "Family",
      "Roses and daisies",
      "Roses",
      "12 plants",
      "Could not load",
      "Name",
      "Count",
      "12",
    ]) {
      expect(texts).toContain(text);
    }
    expect(texts).not.toContain("Internal helper");
    expect(texts).not.toContain("Loading");
    expect(texts).not.toContain("Should not be listed");
    const components = new Set(layers(screen).flatMap((node) => (node.component ? [node.component] : [])));
    for (const component of ["input", "button", "checkbox", "card", "alert", "table"]) expect(components.has(component)).toBe(true);
    const image = layers(screen).find((node) => node.name === "Leaf");
    expect(image).toMatchObject({ w: 64, h: 40 });
    expect(image?.image).toBeDefined();
    expect(doc.images?.[image!.image!]).toContain("data:image/png;base64,");
    const read = parseDesign(serializeDesign(doc));
    expect(read.root[0].source).toBe(reactId("PlantSearch"));
    expect(serializeDesign(read)).toBe(serializeDesign(doc));
  });

  test("a daisyUI component is drawn from its classes and translation keys resolve", async () => {
    const codebase = await Codebase.open(root, "en");
    const id = "web/src/routes/garden/GardenOverview.jsx#GardenOverview";
    const { doc, failed } = await codebase.draw([id], "Garden", { w: 390, h: 844 });
    expect(failed).toEqual([]);
    const texts = textsOf(doc.root[0]);
    for (const text of ["Garden", "Add", "Watering", "Search", "Plants", "Weekly", "All watered", "3"]) expect(texts).toContain(text);
    const nodes = layers(doc.root[0]);
    expect(nodes.find((node) => node.component === "button" && node.name === "Add")?.fill).toBe("#570DF8");
    expect(nodes.find((node) => node.component === "card")).toBeDefined();
    expect(nodes.find((node) => node.component === "chip")?.name).toBe("3");
    expect(nodes.find((node) => node.component === "switch" && node.name === "Weekly")).toBeDefined();
    expect(nodes.find((node) => node.component === "alert")?.fill).toBe("#D4F2E8");
  });

  test("a changed React file makes the codebase stale", async () => {
    const dir = mkdtempSync(join(tmpdir(), "slate-react-"));
    try {
      const file = join(dir, "OrdersPage.tsx");
      writeFileSync(file, "export default function OrdersPage() { return <div><h1>Orders</h1></div>; }");
      const codebase = await Codebase.open(dir, "en");
      await codebase.draw(["OrdersPage.tsx#OrdersPage"], "Orders");
      expect(codebase.isStale()).toBe(false);
      writeFileSync(file, "export default function OrdersPage() { return <div><h1>New orders</h1></div>; }");
      const { utimesSync } = await import("node:fs");
      utimesSync(file, new Date(), new Date(Date.now() + 5000));
      expect(codebase.isStale()).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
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
    expect(mergeMessageFiles(Object.keys(files), "de", (path) => files[path])).toEqual({ a: "eins", b: "2" });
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
