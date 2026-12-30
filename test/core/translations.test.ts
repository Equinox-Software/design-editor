import { describe, expect, test } from "bun:test";
import { bpmnXml } from "../../src/exchange/diagrams/bpmn.ts";
import { readFlow } from "../../src/core/flow/flow.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { screenMapOf } from "../../src/exchange/diagrams/screen-map.ts";
import {
  addLanguage,
  missingTexts,
  readLanguage,
  renameKey,
  setTranslation,
  suggestKey,
  targetLanguages,
  textRows,
  translated,
} from "../../src/core/texts/translations.ts";
import { zipFiles } from "../../src/exchange/documents/zip.ts";
import { messageFile, messageFiles, takeMessages } from "../../src/core/texts/message-files.ts";

const DESIGN = `name "App"
language de
translations en {
  "Login_gruss" "Hello {name}"
}

frame "Login" 0 0 320 480 {
  text "Gruß" 20 20 200 24 {
    key "Login_gruss"
    text "Hallo {name}"
  }
  text "Send" 20 60 200 24 {
    text "Größe wählen"
  }
  text "Price" 20 100 200 24 {
    text "12,50"
  }
}
`;

test("looks at each text of a design a few times, however many there are", () => {
  const readsPerText = (count: number): number => {
    const design = createDoc("Many");
    let reads = 0;
    const texts = Array.from({ length: count }, (_, index) => {
      const node = createNode("text", { text: `Text ${index}`, name: `Text ${index}` });
      const { id } = node;
      return Object.defineProperty(node, "id", { get: () => ((reads += 1), id) });
    });
    design.root.push(createNode("frame", { name: "Home", children: texts }));
    expect(textRows(design)).toHaveLength(count);
    return reads / count;
  };
  expect(readsPerText(400)).toBe(readsPerText(20));
});

describe("translations", () => {
  test("languages, keys and texts survive a round trip", () => {
    const doc = parseDesign(DESIGN);
    expect(doc.i18n).toEqual({ language: "de", texts: { en: { Login_gruss: "Hello {name}" } } });
    expect(parseDesign(serializeDesign(doc)).i18n).toEqual(doc.i18n);
    expect(serializeDesign(parseDesign(serializeDesign(doc)))).toBe(serializeDesign(doc));
    expect(serializeDesign(doc)).toContain('key "Login_gruss"');
  });

  test("every text with words gets a key both apps can use", () => {
    expect(suggestKey("Login page", "Forgot password?")).toBe("LoginPage_forgotPassword");
    expect(suggestKey("Übersicht", "Straße")).toBe("Ubersicht_strasse");
    expect(textRows(parseDesign(DESIGN)).map(({ key, source }) => [key, source])).toEqual([
      ["Login_gruss", "Hallo {name}"],
      ["Login_send", "Größe wählen"],
    ]);
  });

  test("two texts never share a key", () => {
    const doc = parseDesign(DESIGN.replace('text "Send"', 'text "Gruß"').replace('    key "Login_gruss"\n', ""));
    const keys = textRows(doc).map(({ key }) => key);
    expect(new Set(keys).size).toBe(2);
  });

  test("a translation shows in the preview and leaves the design alone", () => {
    const doc = parseDesign(DESIGN);
    expect(missingTexts(doc, "en").map(({ key }) => key)).toEqual(["Login_send"]);
    setTranslation(doc, "Login_send", "en", "Choose a size");
    expect(missingTexts(doc, "en")).toEqual([]);
    expect(translated(doc, "en").root[0].children.map(({ text }) => text)).toEqual(["Hello {name}", "Choose a size", "12,50"]);
    expect(doc.root[0].children[1].text).toBe("Größe wählen");
  });

  test("renaming a key takes its translations along", () => {
    const doc = parseDesign(DESIGN);
    expect(renameKey(doc, "Login_gruss", "not a key")).not.toBeNull();
    expect(renameKey(doc, "Login_gruss", "Login_send")).toContain("already stands for");
    expect(renameKey(doc, "Login_gruss", "Welcome")).toBeNull();
    expect(doc.i18n!.texts.en).toEqual({ Welcome: "Hello {name}" });
    expect(doc.root[0].children[0].textKey).toBe("Welcome");
  });

  test("language codes are read in the ways people write them", () => {
    expect([readLanguage("de-at"), readLanguage("EN"), readLanguage("german")]).toEqual(["de_AT", "en", null]);
  });
});

describe("message files", () => {
  test("React gets JSON with English as the default", () => {
    const files = messageFiles(parseDesign(DESIGN), "react");
    expect(files.map(({ name }) => name)).toEqual(["messages.json", "messages_de.json"]);
    expect(JSON.parse(files[0].text)).toEqual({ Login_gruss: "Hello {name}" });
    expect(JSON.parse(files[1].text)).toEqual({ Login_gruss: "Hallo {name}", Login_send: "Größe wählen" });
  });

  test("Tabris gets escaped bundles with German as the default and a class", () => {
    const files = messageFiles(parseDesign(DESIGN), "tabris", { javaPackage: "app.i18n" });
    expect(files.map(({ name }) => name)).toEqual(["messages.properties", "messages_en.properties", "Messages.java"]);
    expect(files[0].text).toContain("Login_gruss=Hallo %1$s");
    expect(files[0].text).toContain("Login_send=Gr\\u00F6\\u00DFe w\\u00E4hlen");
    expect(files[2].text).toContain("package app.i18n;");
    expect(files[2].text).toContain("public String Login_gruss;");
  });

  test("files of the app bring their keys and translations", () => {
    const doc = parseDesign(DESIGN);
    expect(takeMessages(doc, "tabris", "de", { ChooseSize: "Größe wählen", Other: "x" })).toEqual({ used: 1, matched: 1, unknown: 1 });
    takeMessages(doc, "tabris", "en", { ChooseSize: "Choose a size", Login_gruss: "Hi %s" });
    expect(doc.i18n!.texts.en).toEqual({ ChooseSize: "Choose a size", Login_gruss: "Hi {name}" });
  });

  test("an apostrophe before a placeholder survives ICU", () => {
    const doc = parseDesign(DESIGN);
    addLanguage(doc, "fr");
    setTranslation(doc, "Login_gruss", "fr", "L'{name}");
    expect(targetLanguages(doc)).toEqual(["en", "fr"]);
    const written = JSON.parse(messageFile(doc, "react", "fr"));
    expect(written.Login_gruss).toBe("L''{name}");
    takeMessages(doc, "react", "fr", written);
    expect(doc.i18n!.texts.fr.Login_gruss).toBe("L'{name}");
  });
});

test("a zip holds every file under its name", async () => {
  const bytes = zipFiles([
    { name: "a.txt", text: "Größe" },
    { name: "b.json", text: "{}" },
  ]);
  const view = new DataView(bytes.buffer);
  expect(view.getUint32(0, true)).toBe(0x04034b50);
  const size = view.getUint32(18, true);
  const data = bytes.slice(30 + view.getUint16(26, true), 30 + view.getUint16(26, true) + size);
  expect(new TextDecoder().decode(data)).toBe("Größe");
  expect(view.getUint32(14, true)).toBe(Bun.hash.crc32(data));
  const end = bytes.length - 22;
  expect([view.getUint32(end, true), view.getUint16(end + 10, true)]).toEqual([0x06054b50, 2]);
  expect(view.getUint32(view.getUint32(end + 16, true), true)).toBe(0x02014b50);
});

describe("BPMN", () => {
  const xml = (source: string): string => {
    const doc = parseDesign(source);
    return bpmnXml(screenMapOf(readFlow(doc), doc), doc.name);
  };
  const screen = (name: string, x: number, links: string[]): string =>
    `frame "${name}" ${x} 0 320 480 {\n${links.map((target, index) => `  rect "To ${target}" 20 ${20 + index * 60} 200 40 {\n    link "${target}"\n  }\n`).join("")}}\n`;

  test("every reference leads to an element, and every element has a shape", () => {
    const text = xml(`name "A & <B>"\n\n${screen("Home", 0, ["Cart", "Search"])}\n${screen("Cart", 400, [])}\n${screen("Search", 800, ["Home"])}`);
    const ids = new Set([...text.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id));
    const flows = [...text.matchAll(/<bpmn:sequenceFlow id="([^"]+)"[^>]*sourceRef="([^"]+)" targetRef="([^"]+)"/g)];
    expect(flows.length).toBeGreaterThan(3);
    for (const [, , from, to] of flows) expect([ids.has(from), ids.has(to)]).toEqual([true, true]);
    for (const [, element] of text.matchAll(/bpmnElement="([^"]+)"/g)) expect(ids.has(element)).toBe(true);
    expect(text.match(/<bpmn:startEvent/g)).toHaveLength(1);
    expect(text.match(/<bpmn:userTask/g)).toHaveLength(3);
    expect(text).toContain("<bpmn:exclusiveGateway");
    expect(text).toContain("<bpmn:endEvent");
    expect(text).toContain('name="A &amp; &lt;B&gt;"');
  });
});
