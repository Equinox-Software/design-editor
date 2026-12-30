import { describe, expect, test } from "bun:test";
import { highlightHtml, START, tokenizeLine, type Language, type LineState } from "../../src/exchange/code/highlight.ts";
import { renderMarkdown } from "../../src/exchange/documents/markdown.ts";

/** The colored pieces of a text, as "kind:text". */
function pieces(language: Language, code: string): string[] {
  let state: LineState = START;
  return code.split("\n").flatMap((line) => {
    const result = tokenizeLine(language, line, state);
    state = result.state;
    expect(result.tokens.map(([text]) => text).join("")).toBe(line);
    return result.tokens.flatMap(([text, kind]) => (kind ? [`${kind}:${text}`] : []));
  });
}

describe("slate", () => {
  test("colors layers, properties, texts, numbers and colors", () => {
    expect(pieces("slate", 'frame "A \\"b\\" c" 0 -8.5 320 480 {')).toEqual([
      "keyword:frame",
      'string:"A \\"b\\" c"',
      "number:0",
      "number:-8.5",
      "number:320",
      "number:480",
    ]);
    expect(pieces("slate", "  fill @paper\n  border #4F6BF0 1")).toEqual(["key:fill", "color:@paper", "key:border", "color:#4F6BF0", "number:1"]);
    expect(pieces("slate", "  icon iconify ic baseline-home")).toEqual(["keyword:icon", "name:iconify", "name:ic", "name:baseline-home"]);
  });

  test("a line that starts with # is a comment", () => {
    expect(pieces("slate", '# a "comment" 12')).toEqual(['comment:# a "comment" 12']);
  });

  test("form data over several lines is JSON until its last brace", () => {
    expect(pieces("slate", 'jf-data {\n  "a": { "b": "}" },\n  "ok": true\n}\nname "x"')).toEqual([
      "key:jf-data",
      'key:"a"',
      'key:"b"',
      'string:"}"',
      'key:"ok"',
      "keyword:true",
      "keyword:name",
      'string:"x"',
    ]);
  });
});

test("JSON tells keys from texts, also while a text is not closed yet", () => {
  expect(pieces("json", '{ "type": "object", "n": -1.5e3, "x": null }')).toEqual([
    'key:"type"',
    'string:"object"',
    'key:"n"',
    "number:-1.5e3",
    'key:"x"',
    "keyword:null",
  ]);
  expect(pieces("json", '{ "type": "obj')).toEqual(['key:"type"', 'string:"obj']);
});

describe("rust", () => {
  test("colors words, types, macros, texts and comments", () => {
    expect(pieces("rust", "let x: Vec2 = vec2(1.0, 20f32); // size")).toEqual(["keyword:let", "name:Vec2", "number:1.0", "number:20f32", "comment:// size"]);
    expect(pieces("rust", 'format!("{x} // no")')).toEqual(["name:format", 'string:"{x} // no"']);
  });

  test("comments and texts go on over lines", () => {
    expect(pieces("rust", "/* a\nb */ fn")).toEqual(["comment:/* a", "comment:b */", "keyword:fn"]);
    expect(pieces("rust", 'let a = "one\ntwo"; let')).toEqual(["keyword:let", 'string:"one', 'string:two"', "keyword:let"]);
  });
});

test("very long lines stay plain", () => {
  expect(pieces("json", `"${"x".repeat(6000)}"`)).toEqual([]);
});

test("markup in code stays text", () => {
  expect(highlightHtml('{ "a": "<img src=x>" }', "json")).toBe(
    '{ <span class="hl-key">&quot;a&quot;</span>: <span class="hl-string">&quot;&lt;img src=x&gt;&quot;</span> }',
  );
});

test("Markdown code blocks are colored when their language is known", () => {
  expect(renderMarkdown("```json\n1\n```")).toBe('<pre><code class="language-json"><span class="hl-number">1</span></code></pre>');
  expect(renderMarkdown("```constructor\n1\n```")).toBe('<pre><code class="language-constructor">1</code></pre>');
});
