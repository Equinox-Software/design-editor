import { describe, expect, test } from "bun:test";
import de from "../../messages/de.json";
import en from "../../messages/en.json";
import { m } from "../../src/paraglide/messages.js";

const placeholders = (text: unknown): string[] => (JSON.stringify(text).match(/\{\w+\}/g) ?? []).sort();

describe("the texts of the editor", () => {
  test("are there in every language, with the same placeholders", () => {
    expect(Object.keys(de).sort()).toEqual(Object.keys(en).sort());
    const german = de as Record<string, unknown>;
    for (const [key, text] of Object.entries(en)) expect([key, placeholders(german[key])]).toEqual([key, placeholders(text)]);
  });

  test("are compiled; `bun run i18n:build` does that", () => {
    const compiled = m as unknown as Record<string, (inputs: object, options: { locale: string }) => string>;
    for (const [locale, texts] of Object.entries({ en, de })) {
      for (const [key, text] of Object.entries(texts)) {
        if (key === "$schema" || typeof text !== "string" || text.includes("{")) continue;
        expect([key, compiled[key]?.({}, { locale })]).toEqual([key, text]);
      }
    }
  });
});
