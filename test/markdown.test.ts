import { describe, expect, test } from "bun:test";
import { renderMarkdown } from "../src/markdown.ts";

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
    expect(html).toBe('<pre><code class="language-ts">const a = **b** &lt; c;</code></pre>');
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
