import { describe, expect, test } from "bun:test";
import { renderMarkdown } from "../../src/exchange/markdown.ts";

describe("renderMarkdown", () => {
  test("renders headings by level", () => {
    expect(renderMarkdown("# Title")).toBe("<h1>Title</h1>");
    expect(renderMarkdown("## Sub")).toBe("<h2>Sub</h2>");
    expect(renderMarkdown("###### Deep")).toBe("<h6>Deep</h6>");
  });

  test("escapes HTML instead of passing it through", () => {
    const html = renderMarkdown('<script>alert("x")</script>');
    expect(html).toBe("<p>&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;</p>");
    expect(html).not.toContain("<script>");
  });

  test("renders fenced code with its language and without inline parsing", () => {
    const html = renderMarkdown("```ts\nconst a = **b** < c;\n```");
    expect(html).toBe('<pre><code class="language-ts"><span class="hl-keyword">const</span> a = **b** &lt; c;</code></pre>');
  });

  test("renders inline code, bold and italic", () => {
    expect(renderMarkdown("Use `bun test` now")).toBe("<p>Use <code>bun test</code> now</p>");
    expect(renderMarkdown("**bold** and *italic*")).toBe("<p><strong>bold</strong> and <em>italic</em></p>");
  });

  test("keeps code spans inert", () => {
    expect(renderMarkdown("`**not bold**`")).toBe("<p><code>**not bold**</code></p>");
  });

  test("renders safe links and drops unsafe ones", () => {
    expect(renderMarkdown("[site](https://example.com)")).toBe(
      '<p><a href="https://example.com" target="_blank" rel="noreferrer">site</a></p>'
    );
    expect(renderMarkdown("[docs](./docs.md)")).toContain('href="./docs.md"');
    const unsafe = renderMarkdown("[bad](javascript:alert(1))");
    expect(unsafe).toBe("<p>bad</p>");
    expect(unsafe).not.toContain("javascript:");
  });

  test("renders unordered and ordered lists", () => {
    expect(renderMarkdown("- one\n- two")).toBe("<ul><li>one</li><li>two</li></ul>");
    expect(renderMarkdown("1. first\n2. second")).toBe("<ol><li>first</li><li>second</li></ol>");
  });

  test("joins indented continuation lines into one list item", () => {
    expect(renderMarkdown("- first part\n  second part\n- next")).toBe(
      "<ul><li>first part second part</li><li>next</li></ul>"
    );
  });

  test("renders tables", () => {
    const html = renderMarkdown("| A | B |\n| --- | --- |\n| 1 | 2 |");
    expect(html).toContain("<table>");
    expect(html).toContain("<th>A</th>");
    expect(html).toContain("<td>2</td>");
  });

  test("renders blockquotes recursively", () => {
    expect(renderMarkdown("> note **here**")).toBe("<blockquote><p>note <strong>here</strong></p></blockquote>");
  });

  test("renders rules and groups paragraphs", () => {
    expect(renderMarkdown("a\nb\n\n---\n\nc")).toBe("<p>a b</p>\n<hr />\n<p>c</p>");
  });
});

describe("renderMarkdown extended", () => {
  test("nests lists by indentation and keeps paragraphs inside items", () => {
    expect(renderMarkdown("- a\n  - b\n    - c\n- d")).toBe(
      "<ul><li>a<ul><li>b<ul><li>c</li></ul></li></ul></li><li>d</li></ul>"
    );
    expect(renderMarkdown("- first\n  continued\n- second")).toBe("<ul><li>first continued</li><li>second</li></ul>");
  });

  test("renders task list checkboxes", () => {
    expect(renderMarkdown("- [x] done\n- [ ] todo")).toBe(
      '<ul><li><input type="checkbox" disabled checked /> done</li><li><input type="checkbox" disabled /> todo</li></ul>'
    );
  });

  test("keeps the start number of an ordered list", () => {
    expect(renderMarkdown("3. three\n4. four")).toBe('<ol start="3"><li>three</li><li>four</li></ol>');
  });

  test("aligns table columns from the separator", () => {
    const html = renderMarkdown("| A | B |\n| :-- | --: |\n| 1 | 2 |");
    expect(html).toContain('<th class="align-left">A</th>');
    expect(html).toContain('<td class="align-right">2</td>');
  });

  test("renders setext headings", () => {
    expect(renderMarkdown("Title\n=====")).toBe("<h1>Title</h1>");
    expect(renderMarkdown("Sub\n---")).toBe("<h2>Sub</h2>");
  });

  test("renders images, autolinks, strikethrough and hard breaks", () => {
    expect(renderMarkdown("![logo](./logo.png)")).toBe('<p><img src="./logo.png" alt="logo" loading="lazy" /></p>');
    expect(renderMarkdown("<https://example.com>")).toBe(
      '<p><a href="https://example.com" target="_blank" rel="noreferrer">https://example.com</a></p>'
    );
    expect(renderMarkdown("~~gone~~")).toBe("<p><del>gone</del></p>");
    expect(renderMarkdown("a  \nb")).toBe("<p>a<br />\nb</p>");
    expect(renderMarkdown("a\\\nb")).toBe("<p>a<br />\nb</p>");
  });

  test("underscores inside words are not emphasis", () => {
    expect(renderMarkdown("snake_case_name")).toBe("<p>snake_case_name</p>");
    expect(renderMarkdown("_em_ __strong__")).toBe("<p><em>em</em> <strong>strong</strong></p>");
  });

  test("honors backslash escapes", () => {
    expect(renderMarkdown("\\*not italic\\*")).toBe("<p>*not italic*</p>");
  });

  test("emphasis and links may span a soft line break", () => {
    expect(renderMarkdown("a **bold\nacross** lines")).toBe("<p>a <strong>bold across</strong> lines</p>");
    expect(renderMarkdown("[two\nlines](https://example.com)")).toBe(
      '<p><a href="https://example.com" target="_blank" rel="noreferrer">two lines</a></p>'
    );
  });

  test("plain relative links are kept, other schemes are dropped", () => {
    expect(renderMarkdown("[page](jsonforms.md)")).toBe('<p><a href="jsonforms.md" target="_blank" rel="noreferrer">page</a></p>');
    expect(renderMarkdown("[x](data:text/html,hi)")).toBe("<p>x</p>");
    expect(renderMarkdown("![x](javascript:alert(1))")).not.toContain("<img");
  });

  test("drops unsafe image sources but keeps the alt text", () => {
    const html = renderMarkdown("![x](javascript:alert(1))");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("javascript:");
  });

  test("renders indented code blocks", () => {
    expect(renderMarkdown("    const a = 1;\n    const b = 2;")).toBe(
      "<pre><code>const a = 1;\nconst b = 2;</code></pre>"
    );
  });

  test("hands mermaid blocks to the renderer and falls back to code", () => {
    const source = "flowchart TD\n  A --> B";
    const calls: string[] = [];
    const html = renderMarkdown("```mermaid\n" + source + "\n```", {
      mermaid: (code) => {
        calls.push(code);
        return '<svg class="diagram"></svg>';
      },
    });
    expect(calls).toEqual([source]);
    expect(html).toBe('<div class="mermaid-block"><svg class="diagram"></svg></div>');

    const fallback = renderMarkdown("```mermaid\n" + source + "\n```", { mermaid: () => null });
    expect(fallback).toBe(`<pre><code class="language-mermaid">${source.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</code></pre>`);
    // Without an option, mermaid is just another language.
    expect(renderMarkdown("```mermaid\nA\n```")).toContain('class="language-mermaid"');
  });
});
