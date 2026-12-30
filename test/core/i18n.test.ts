import { describe, expect, test } from "bun:test";
import {
  isMessageFile,
  mergeMessageFiles,
  messagesLanguage,
  messagesToJson,
  messagesToProperties,
  parseMessagesJson,
  parseProperties,
} from "../../src/core/format/i18n.ts";

describe("message catalogs", () => {
  test("reads flat, nested and react-intl messages.json files", () => {
    expect(parseMessagesJson(JSON.stringify({ "plant.name": "Plant name" }))).toEqual({ "plant.name": "Plant name" });
    expect(parseMessagesJson(JSON.stringify({ plant: { name: "Plant name", water: "Water" } }))).toEqual({
      "plant.name": "Plant name",
      "plant.water": "Water",
    });
    expect(parseMessagesJson(JSON.stringify({ plant: { name: { defaultMessage: "Plant name", description: "..." } } }))).toEqual({
      "plant.name": "Plant name",
    });
    expect(parseMessagesJson(JSON.stringify({ translation: { plant: { name: "Plant name" } } }))).toEqual({ "plant.name": "Plant name" });
  });

  test("writes React messages.json and Java/Tabris properties", () => {
    const messages = { "plant.name": "Pflanzenname", "plant.water": "Pflanzen gießen" };
    expect(JSON.parse(messagesToJson(messages))).toEqual(messages);
    expect(messagesToJson(messages)).toContain('"plant.name": "Pflanzenname"');
    const properties = messagesToProperties(messages);
    expect(properties).toContain("plant.name=Pflanzenname");
    expect(properties).toContain("\\u00DF");
    expect(parseProperties(properties)).toEqual(messages);
    expect(parseProperties(messagesToProperties({ "a.b": "one\ntwo", spaced: " leading" }))).toEqual({ "a.b": "one\ntwo", spaced: " leading" });
  });

  test("finds languages in suffixes and locale folders", () => {
    expect(messagesLanguage("app/messages/messages_de.properties")).toBe("de");
    expect(messagesLanguage("app/messages/messages_de_AT.properties")).toBe("de");
    expect(messagesLanguage("app/messages/messages.json")).toBeNull();
    expect(messagesLanguage("app/locales/de/messages.json")).toBe("de");
    expect(messagesLanguage("app/locales/en-US/messages.json")).toBe("en");
    expect(messagesLanguage("app/i18n/fr/messages.properties")).toBe("fr");
    expect(messagesLanguage("app/messages/messages.de.json")).toBe("de");
    expect(isMessageFile("app/messages/messages_de.properties")).toBe(true);
    expect(isMessageFile("app/locales/de/messages.json")).toBe(true);
    expect(isMessageFile("app/forms/plant_uiSchema.json")).toBe(false);
  });

  test("merges the default catalog with the chosen language on top", () => {
    const files: Record<string, string> = {
      "messages/messages.json": JSON.stringify({ title: "Garden", "plant.name": "Plant name" }),
      "messages/messages.de.json": JSON.stringify({ title: "Garten" }),
      "messages/messages_fr.properties": "title=Jardin",
      "messages/notes.txt": "ignored",
    };
    expect(mergeMessageFiles(Object.keys(files), "de", (path) => files[path])).toEqual({ title: "Garten", "plant.name": "Plant name" });
    expect(mergeMessageFiles(Object.keys(files), "nl", (path) => files[path])).toEqual({ title: "Garden", "plant.name": "Plant name" });
  });

  test("one malformed catalog does not block the others", () => {
    const files: Record<string, string> = { "messages/messages.json": "{ broken", "messages/messages_fr.json": JSON.stringify({ title: "Jardin" }) };
    expect(mergeMessageFiles(Object.keys(files), "fr", (path) => files[path])).toEqual({ title: "Jardin" });
  });
});
