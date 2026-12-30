import { describe, expect, test } from "bun:test";
import { LAYOUT_LINES } from "../../src/core/format/layout-lines.ts";
import { LOOK_LINES } from "../../src/core/format/look-lines.ts";
import { ROLE_LINES } from "../../src/core/format/role-lines.ts";
import { TEXT_LINES } from "../../src/core/format/text-lines.ts";
import { uiSchemaValues } from "../../src/core/jsonforms/controls.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { SLATE_PROPERTIES } from "../../src/core/format/words.ts";
import { checkJson, formatJson } from "../../src/exchange/code/json-text.ts";
import { checkSlate } from "../../src/exchange/code/slate-check.ts";
import { deletePair, indentLines, matchingBrackets, moveLines, newLine, toggleComment, typeCharacter } from "../../src/exchange/code/typing.ts";
import { findMatches, replaceMatches } from "../../src/exchange/code/find-text.ts";
import { formatSlate } from "../../src/exchange/code/slate-format.ts";
import { suggestJson, suggestSlate } from "../../src/exchange/code/suggestions.ts";
import type { Edit, Selection } from "../../src/exchange/code/text-edit.ts";

/** Reads "|" as the caret, or two of them as the selection. */
function parse(marked: string): { text: string; selection: Selection } {
  const start = marked.indexOf("|");
  const end = marked.lastIndexOf("|");
  return { text: marked.replaceAll("|", ""), selection: { start, end: end === start ? start : end - 1 } };
}

function after(marked: string, change: (text: string, selection: Selection) => Edit | null): string | null {
  const { text, selection } = parse(marked);
  const edit = change(text, selection);
  if (!edit) return null;
  const next = text.slice(0, edit.from) + edit.insert + text.slice(edit.to);
  return edit.start === edit.end
    ? `${next.slice(0, edit.start)}|${next.slice(edit.start)}`
    : `${next.slice(0, edit.start)}|${next.slice(edit.start, edit.end)}|${next.slice(edit.end)}`;
}

describe("typing", () => {
  test("a new line goes as far in as its surroundings", () => {
    expect(after("  fill #fff|", newLine)).toBe("  fill #fff\n  |");
    expect(after('  frame "A" {|', newLine)).toBe('  frame "A" {\n    |');
    expect(after("{|}", newLine)).toBe("{\n  |\n}");
  });

  test("brackets and quotes come in pairs", () => {
    const type = (char: string) => (text: string, selection: Selection) => typeCharacter(text, selection, char);
    expect(after("|", type("{"))).toBe("{|}");
    expect(after("|word", type("{"))).toBeNull();
    expect(after("[|]", type("]"))).toBe("[]|");
    expect(after("|abc|", type('"'))).toBe('"|abc|"');
    expect(after('"a|', type('"'))).toBeNull();
    expect(after('"a|"', type('"'))).toBe('"a"|');
    expect(after("a {\n    |", type("}"))).toBe("a {\n  }|");
    expect(after("{|}", deletePair)).toBe("|");
    expect(after("{ |}", deletePair)).toBeNull();
  });

  test("moves, indents and comments whole lines", () => {
    expect(after("a\nb|\nc", (text, selection) => moveLines(text, selection, -1))).toBe("b|\na\nc");
    expect(after("a|\nb\nc", (text, selection) => moveLines(text, selection, 1))).toBe("b\na|\nc");
    expect(after("a|\nb", (text, selection) => moveLines(text, selection, -1))).toBeNull();
    expect(after("|a\nb\n|c", (text, selection) => indentLines(text, selection, false))).toBe("|  a\n  b|\nc");
    expect(after("    a|", (text, selection) => indentLines(text, selection, true))).toBe("  a|");
    const comment = (text: string, selection: Selection) => toggleComment(text, selection, "#");
    expect(after("|  a\n\n  b|", comment)).toBe("|  # a\n\n  # b|");
    expect(after("|  # a\n\n  # b|", comment)).toBe("|  a\n\n  b|");
  });

  test("finds the other half of a bracket, but not in texts", () => {
    expect(matchingBrackets('{ "a": "}" }', 1)).toEqual([0, 11]);
    expect(matchingBrackets("[[1], 2]", 8)).toEqual([0, 7]);
    expect(matchingBrackets('"{"', 2)).toBeNull();
    expect(matchingBrackets("{", 1)).toBeNull();
  });
});

describe("find and replace", () => {
  const plain = { isCase: false, isRegex: false };
  const regex = { isCase: true, isRegex: true };

  test("finds texts literally unless asked for a pattern", () => {
    expect(findMatches("a.b A.B axb", "a.b", plain)).toHaveLength(2);
    expect(findMatches("a.b A.B axb", "a.b", regex)).toHaveLength(2);
    expect(findMatches("abc", "x*", regex)).toEqual([]);
    expect(() => findMatches("abc", "(", regex)).toThrow();
  });

  test("replaces, with groups only in a pattern", () => {
    const replace = (text: string, query: string, by: string, options = plain) => replaceMatches(text, findMatches(text, query, options), query, by, options);
    expect(replace("cost cost", "COST", "$1")).toBe("$1 $1");
    expect(replace("size 12 600\nsize 14 400", "^size (\\d+) \\d+$", "size $1 500", regex)).toBe("size 12 500\nsize 14 500");
    expect(replace("ab ac", "a(?=c)", "[$&$$]", regex)).toBe("ab [a$]c");
  });
});

describe("JSON", () => {
  const mistakes = (text: string) => checkJson(text).map(({ line, start, end, message }) => `${line} ${text.slice(start, end)}: ${message}`);

  test("shows every mistake with its place", () => {
    expect(mistakes('{ "a": 1, "b": [true, null, -1.5e3], "c": {} }')).toEqual([]);
    expect(mistakes('{\n  "a": 1\n  "b": 2,\n}')).toEqual(["2 1: Missing comma after this", "3 ,: Remove this comma: } follows"]);
    expect(mistakes("{ a: 'x', \"b\": True }")).toEqual([
      '1 a: Keys need double quotes: "a"',
      "1 'x': Texts need double quotes, not single ones",
      "1 True: Use true here",
    ]);
    expect(mistakes('{ "a": }')).toEqual(['1 :: Missing value of "a"']);
    expect(mistakes('{ "a": [1, 2 }')).toEqual(["1 }: Expected ] to close the [, not }", "1 {: This { is never closed"].reverse());
    expect(mistakes('{ "a": "x\n}')[0]).toBe('1 "x: This text is never closed');
    expect(mistakes("{} x")).toEqual(["1 x: Nothing may follow the end of the JSON"]);
    expect(mistakes('{ "a": 1, "a": 2 }')).toEqual(['1 "a": "a" is there twice; only the last one counts']);
    expect(mistakes("[1, // one\n2]")).toEqual(["1 // one: JSON has no comments"]);
  });

  test("agrees with the browser on what is valid", () => {
    const samples = [
      "0",
      "-0",
      "01",
      "1.",
      ".5",
      "+1",
      "1e5",
      '"\\u00e9"',
      '"\\x"',
      '"\\u12"',
      "[,1]",
      "[1,,2]",
      "[]",
      "{}",
      "nul",
      "[1 2]",
      '{"a" 1}',
      '{"a":1,}',
      '{"a":{"b":[{}]}}',
      "tru e",
      "[",
      "]",
      '{"a":"b" "c"}',
      "NaN",
    ];
    for (const text of samples) {
      let isValid = true;
      try {
        JSON.parse(text);
      } catch {
        isValid = false;
      }
      expect([text, checkJson(text).every(({ severity }) => severity === "warning")]).toEqual([text, isValid]);
    }
  });

  test("ends on any broken text", () => {
    const parts = ["{", "}", "[", "]", ",", ":", '"a"', "1", "x", "'", '"', "/*", "\n"];
    let seed = 7;
    for (let round = 0; round < 3000; round += 1) {
      const text = Array.from({ length: 12 }, () => parts[(seed = (seed * 48271) % 2147483647) % parts.length]).join("");
      expect(checkJson(text).length).toBeLessThanOrEqual(50);
    }
  });

  test("tidies up without changing a value", () => {
    expect(formatJson('{"b":[1.0,2],"a":{"n":12345678901234567890,"e":[]},"l":[{"x":1}]}')).toBe(
      '{\n  "b": [1.0, 2],\n  "a": {\n    "n": 12345678901234567890,\n    "e": []\n  },\n  "l": [\n    {\n      "x": 1\n    }\n  ]\n}\n',
    );
    expect(formatJson('{"a":1,}')).toBeNull();
  });
});

describe(".slate", () => {
  const DESIGN = 'name "A"\ntoken ink #111111\n\nframe "Home" 0 0 100 100 {\n  fill @ink\n  text "Hi" 0 0 10 10 {\n    size 12\n  }\n}\n';
  const mistakes = (text: string) =>
    checkSlate(text).map(({ line, start, end, message, severity }) => `${severity} ${line} ${text.slice(start, end)}: ${message}`);

  test("a sound design has none", () => {
    expect(mistakes(DESIGN)).toEqual([]);
    expect(mistakes(`${DESIGN}\ncomment 1 2 author "You" {\n  @nobody { fil\n}\n`)).toEqual([]);
  });

  test("goes on after a mistake and warns about what has no effect", () => {
    const text = DESIGN.replace("fill @ink", "fill @inc\n  raduis 4\n  opacity half").replace('text "Hi"', 'texte "Hi"');
    expect(mistakes(text)).toEqual([
      'warning 5 @inc: There is no token @inc - did you mean "ink"?',
      'warning 6 raduis: "raduis" is unknown and has no effect - did you mean "radius"?',
      'error 7 half: Invalid number "half"',
      'error 8 texte: Unknown node type "texte" - did you mean "text"?',
    ]);
  });

  test("knows the lines of a story, and of a link with conditions", () => {
    const text = `${DESIGN.replace("  fill @ink\n", '  fill @ink\n  link "Home" when "it is open"\n  or "Home" state "closed" when "it is not"\n')}\nstory "Visit" {\n  as "guest"\n  step "Home" do "Look @around"\n}\n`;
    expect(mistakes(text)).toEqual([]);
    expect(formatSlate(text)).toBe(text);
    expect(mistakes(text.replace('as "guest"', 'like "guest"'))).toEqual([
      'error 14 like: Unexpected "like" in a story - expected tracks, as, want, so or step',
    ]);
    expect(suggestSlate(text, text.indexOf('as "guest"') + 1)?.items.map(({ label }) => label)).toEqual(["as", "tracks", "want"]);
  });

  test("finds a block that is never closed", () => {
    expect(mistakes(DESIGN.slice(0, -2))[0]).toStartWith('error 4 frame "Home" 0 0 100 100 {: Unclosed block');
  });

  test("tidies up, keeps comments and draws the same design", () => {
    const messy =
      '# keep  me\nname   "A  b"\n\n\n\nframe "Home"  0 0 100 100{\n\nfill   @ink\n# why\n      text "a  {b" 0 0 10 10 {\nsize 12\n}\n\n}\nframe "Next" 0 0 1 1 {\n}\njf-data {\n{"type":"object",\n"properties":{}}\n}\n';
    const tidy = formatSlate(messy);
    expect(tidy).toBe(
      '# keep  me\nname "A  b"\n\nframe "Home" 0 0 100 100 {\n  fill @ink\n  # why\n  text "a  {b" 0 0 10 10 {\n    size 12\n  }\n}\n\nframe "Next" 0 0 1 1 {\n}\njf-data {\n  {\n    "type": "object",\n    "properties": {}\n  }\n}\n',
    );
    expect(formatSlate(tidy)).toBe(tidy);
    expect(serializeDesign(parseDesign(tidy))).toBe(serializeDesign(parseDesign(messy)));
  });

  test("knows exactly the properties the parser reads", () => {
    const read = Object.keys({ ...LOOK_LINES, ...LAYOUT_LINES, ...TEXT_LINES, ...ROLE_LINES });
    expect(Object.keys(SLATE_PROPERTIES).sort()).toEqual([...read, "set"].sort());
  });

  test("leaves tokens alone that may come from a library", () => {
    expect(mistakes('name "A"\nframe "F" 0 0 9 9 {\n  fill @brand\n}\n')).toHaveLength(1);
    expect(mistakes('name "A"\nuse "design-system.slate"\nframe "F" 0 0 9 9 {\n  fill @brand\n}\n')).toEqual([]);
  });

  test("keeps the samples as they are drawn", async () => {
    for await (const file of new Bun.Glob("*.slate").scan(new URL("../../samples", import.meta.url).pathname.replace(/^\/(\w:)/, "$1"))) {
      const text = await Bun.file(new URL(`../../samples/${file}`, import.meta.url)).text();
      expect(serializeDesign(parseDesign(formatSlate(text)))).toBe(serializeDesign(parseDesign(text)));
      expect([file, checkSlate(text)]).toEqual([file, []]);
    }
  });
});

describe("suggestions", () => {
  const slate = (marked: string) => {
    const { text, selection } = parse(marked);
    return suggestSlate(text, selection.start)?.items.map(({ label }) => label);
  };

  test("offer properties, tokens, screens and values", () => {
    expect(slate("  rad|")).toEqual(["radius"]);
    expect(slate("fr|")).toEqual(["frame"]);
    expect(slate("token ink #111\ntoken paper #fff\n  fill @pa|")).toEqual(["@paper"]);
    expect(slate('  screen "Home"\n  screen "Cart"\n  link "C|')).toEqual(["Cart"]);
    expect(slate("  align c|")).toEqual(["center"]);
    expect(slate("  # ra|")).toBeUndefined();
  });

  test("offer the element types and the scopes of the data schema", () => {
    const values = uiSchemaValues('{"properties":{"name":{"type":"string"},"home":{"properties":{"city":{"type":"string"}}}}}');
    const json = (marked: string) => {
      const { text, selection } = parse(marked);
      return suggestJson(text, selection.start, values)?.items.map(({ label }) => label);
    };
    expect(json('{ "type": "Con|')).toEqual(["Control", "Icon"]);
    expect(json('"scope": "|"')).toEqual(["#/properties/name", "#/properties/home", "#/properties/home/properties/city"]);
    expect(json('"label": "|"')).toBeUndefined();
    expect(uiSchemaValues("{").scope).toEqual([]);
  });
});
