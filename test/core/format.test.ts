import { describe, expect, test } from "bun:test";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { createNode, type DesignDoc, type DesignNode } from "../../src/core/design/model.ts";

/** Strips ids recursively - ids are regenerated on every parse - keeping everything else. */
type NormalizedNode = Omit<DesignNode, "id" | "children"> & { children: NormalizedNode[] };

function stripId(node: DesignNode): NormalizedNode {
  const { id: _id, ...rest } = node;
  return { ...rest, children: node.children.map(stripId) };
}

function normalize(doc: DesignDoc): unknown {
  return { name: doc.name, tokens: { ...doc.tokens }, root: doc.root.map(stripId) };
}

const SAMPLE = `# Moonbox sample
name "Moonbox"

token surface #16181D
token ink #F5F6F8

frame "Screen" 0 0 375 812 {
  fill @surface
  radius 24
  opacity 0.95
  border #FFFFFF22 1
  stack column gap 12 pad 16

  # a nested card
  frame "Card" 16 80 343 420 {
    fill #FFFFFF
    radius 16
    hidden

    text "Headline" 24 24 295 40 {
      size 24 600
      color #1A1C22
      align center
    }

    rect "Divider" 24 72 295 1 {
      fill #E7E9EE
      radius 0
    }
  }

  ellipse "Avatar" -8 12.5 32 32 {
    fill none
  }
}
`;

describe("parseDesign", () => {
  test("parses a full sample", () => {
    const doc = parseDesign(SAMPLE);
    expect(doc.name).toBe("Moonbox");
    expect(doc.tokens).toEqual({ surface: "#16181D", ink: "#F5F6F8" });
    expect(doc.root).toHaveLength(1);

    const screen = doc.root[0];
    expect(screen.type).toBe("frame");
    expect(screen.name).toBe("Screen");
    expect([screen.x, screen.y, screen.w, screen.h]).toEqual([0, 0, 375, 812]);
    expect(screen.fill).toBe("@surface");
    expect(screen.radius).toBe(24);
    expect(screen.opacity).toBe(0.95);
    expect(screen.border).toEqual({ color: "#FFFFFF22", width: 1 });
    expect(screen.stack).toEqual({ dir: "column", gap: 12, pad: 16 });
    expect(screen.children).toHaveLength(2);

    const card = screen.children[0];
    expect(card.name).toBe("Card");
    expect([card.x, card.y, card.w, card.h]).toEqual([16, 80, 343, 420]);
    expect(card.visible).toBe(false);
    expect(card.children).toHaveLength(2);

    const headline = card.children[0];
    expect(headline.type).toBe("text");
    expect(headline.name).toBe("Headline");
    expect(headline.text).toBe("Headline");
    expect([headline.w, headline.h]).toEqual([295, 40]);
    expect(headline.fontSize).toBe(24);
    expect(headline.fontWeight).toBe(600);
    expect(headline.textColor).toBe("#1A1C22");
    expect(headline.align).toBe("center");

    const divider = card.children[1];
    expect(divider.type).toBe("rect");
    expect(divider.radius).toBe(0);
    expect(divider.h).toBe(1);

    const avatar = screen.children[1];
    expect(avatar.type).toBe("ellipse");
    expect([avatar.x, avatar.y, avatar.w, avatar.h]).toEqual([-8, 12.5, 32, 32]);
    expect(avatar.fill).toBe("none");
  });

  test("uses createNode defaults when nothing is specified", () => {
    const doc = parseDesign('frame "A" {\n}\n');
    expect(stripId(doc.root[0])).toEqual(stripId(createNode("frame", { name: "A" })));
  });

  test("text nodes use the quoted string for name and content", () => {
    const doc = parseDesign('text "Hello" {\n}\n');
    const node = doc.root[0];
    expect(node.name).toBe("Hello");
    expect(node.text).toBe("Hello");
    expect([node.w, node.h]).toEqual([200, 32]);
    expect(node.fill).toBe("none");
  });

  test("a text property overrides content but not the layer name", () => {
    const doc = parseDesign('text "Body" {\n  text "Override"\n}\n');
    expect(doc.root[0].name).toBe("Body");
    expect(doc.root[0].text).toBe("Override");
  });

  test("parses tokens and defaults the document name", () => {
    const doc = parseDesign("token brand #0078FF\ntoken alias @brand\n");
    expect(doc.name).toBe("Untitled");
    expect(doc.tokens).toEqual({ brand: "#0078FF", alias: "@brand" });
    expect(doc.root).toEqual([]);
  });

  test("nests frames inside frames", () => {
    const doc = parseDesign(`frame "Outer" {
  frame "Middle" {
    frame "Inner" {
      rect "Leaf" 1 2 3 4 {
      }
    }
  }
}
`);
    const outer = doc.root[0];
    const middle = outer.children[0];
    const inner = middle.children[0];
    const leaf = inner.children[0];
    expect(outer.name).toBe("Outer");
    expect(middle.name).toBe("Middle");
    expect(inner.name).toBe("Inner");
    expect(leaf.name).toBe("Leaf");
    expect([leaf.x, leaf.y, leaf.w, leaf.h]).toEqual([1, 2, 3, 4]);
  });

  test("skips comments and blank lines everywhere", () => {
    const doc = parseDesign(`# leading comment

frame "A" {
  # inside a block
  fill #112233

  # between properties
  radius 4
}

# trailing comment
`);
    expect(doc.root).toHaveLength(1);
    expect(doc.root[0].fill).toBe("#112233");
    expect(doc.root[0].radius).toBe(4);
  });

  test("supports escaped quotes and backslashes in strings", () => {
    const doc = parseDesign('text "say \\"hi\\" \\\\ bye" {\n}\n');
    expect(doc.root[0].name).toBe('say "hi" \\ bye');
    expect(doc.root[0].text).toBe('say "hi" \\ bye');
  });

  test("ignores unknown property lines", () => {
    const doc = parseDesign('frame "A" {\n  glow huge\n  fill #ABCDEF\n  wobble 7\n}\n');
    expect(doc.root[0].fill).toBe("#ABCDEF");
  });

  test("parses size with only a font size", () => {
    const doc = parseDesign('text "T" {\n  size 18\n}\n');
    expect(doc.root[0].fontSize).toBe(18);
    expect(doc.root[0].fontWeight).toBe(400);
  });

  test("shadow, selector and live-url survive a round trip", () => {
    const source = `name "test"

frame "Card" 0 0 100 50 {
  shadow #00000033 0 4 12 2
  selector "#app > div.card"
  live-url "http://localhost:3000/"
}
`;
    const doc = parseDesign(source);
    expect(doc.root[0].shadow).toEqual({ color: "#00000033", x: 0, y: 4, blur: 12, spread: 2 });
    expect(doc.root[0].selector).toBe("#app > div.card");
    expect(doc.root[0].liveUrl).toBe("http://localhost:3000/");
    expect(serializeDesign(doc)).toBe(source);
    expect(parseDesign('frame "A" {\n  shadow none\n}').root[0].shadow).toBeUndefined();
    expect(() => parseDesign('frame "A" {\n  shadow bad\n}')).toThrow(/shadow expects/);
  });

  test("accepts decimal and negative numbers", () => {
    const doc = parseDesign('rect "R" -12.5 0.25 10 -3 {\n  radius 2.5\n  opacity 0.3\n}\n');
    const node = doc.root[0];
    expect([node.x, node.y, node.w, node.h]).toEqual([-12.5, 0.25, 10, -3]);
    expect(node.radius).toBe(2.5);
    expect(node.opacity).toBe(0.3);
  });

  describe("errors", () => {
    test("unknown node type names the line", () => {
      const source = 'name "X"\n\nframe "A" {\n  blob "B" {\n  }\n}\n';
      expect(() => parseDesign(source)).toThrow(/^line 4: unknown node type "blob"$/);
    });

    test("missing opening brace", () => {
      expect(() => parseDesign('frame "A" 0 0 10 10\n')).toThrow(/^line 1: expected "\{" at the end of the "frame" header$/);
    });

    test("non-numeric coordinate", () => {
      const source = '# header\nframe "A" 0 zero 10 10 {\n}\n';
      expect(() => parseDesign(source)).toThrow(/^line 2: invalid number "zero"$/);
    });

    test("wrong number of coordinates", () => {
      expect(() => parseDesign('frame "A" 0 0 10 {\n}\n')).toThrow(/^line 1: expected 0 or 4 numbers/);
    });

    test("unclosed block points at the opening line", () => {
      expect(() => parseDesign('frame "A" {\n  fill #fff\n')).toThrow(/^line 1: unclosed block/);
    });

    test("bad stack line", () => {
      expect(() => parseDesign('frame "A" {\n  stack diagonal gap 4 pad 8\n}\n')).toThrow(/^line 2: stack expects "row" or "column"$/);
      expect(() => parseDesign('frame "A" {\n  stack row gap 4\n}\n')).toThrow(/^line 2: stack expects gap and pad$/);
    });

    test("unexpected closing brace", () => {
      expect(() => parseDesign("}\n")).toThrow(/^line 1: unexpected "\}"$/);
    });

    test("unterminated quoted string", () => {
      expect(() => parseDesign('text "oops {\n}\n')).toThrow(/^line 1: unterminated quoted string$/);
    });

    test("invalid align value", () => {
      expect(() => parseDesign('text "T" {\n  align sideways\n}\n')).toThrow(/^line 2: invalid align "sideways"$/);
    });

    test("unexpected top-level line", () => {
      expect(() => parseDesign("fill #fff\n")).toThrow(/^line 1: unexpected line "fill #fff"$/);
    });
  });
});

describe("serializeDesign", () => {
  test("is deterministic and sorts tokens by name", () => {
    const doc: DesignDoc = {
      name: "Sorting",
      tokens: { zebra: "#000000", alpha: "#FFFFFF", middle: "@alpha" },
      root: [createNode("rect", { name: "Box" })],
    };
    const first = serializeDesign(doc);
    expect(serializeDesign(doc)).toBe(first);
    expect(first.indexOf("token alpha")).toBeLessThan(first.indexOf("token middle"));
    expect(first.indexOf("token middle")).toBeLessThan(first.indexOf("token zebra"));
  });

  test("writes the name, a blank line, tokens, a blank line and indented nodes", () => {
    const doc: DesignDoc = {
      name: "Layout",
      tokens: { ink: "#111111" },
      root: [
        createNode("frame", {
          name: "Outer",
          children: [createNode("text", { name: "Label", text: "Label", children: [] })],
        }),
      ],
    };
    const source = serializeDesign(doc);
    expect(source.startsWith('name "Layout"\n\ntoken ink #111111\n\nframe "Outer"')).toBe(true);
    expect(source).toContain('\n  text "Label" 0 0 200 32 {\n  }\n');
  });

  test("always emits x y w h and only non-default properties", () => {
    const source = serializeDesign({ name: "D", tokens: {}, root: [createNode("rect", { name: "Plain" })] });
    expect(source).toContain('rect "Plain" 0 0 240 160 {');
    expect(source).not.toContain("fill");
    expect(source).not.toContain("radius");
    expect(source).not.toContain("opacity");
    expect(source).not.toContain("hidden");
  });

  test("emits stack, border, hidden, size, color and align when set", () => {
    const doc: DesignDoc = {
      name: "Props",
      tokens: {},
      root: [
        createNode("frame", {
          name: "F",
          stack: { dir: "row", gap: 8, pad: 4 },
          border: { color: "#00000022", width: 1 },
          opacity: 0.5,
          radius: 2,
          fill: "#123456",
          visible: false,
          children: [
            createNode("text", {
              name: "T",
              text: "Different",
              fontSize: 20,
              fontWeight: 700,
              textColor: "@ink",
              align: "right",
            }),
          ],
        }),
      ],
    };
    const source = serializeDesign(doc);
    expect(source).toContain("  fill #123456");
    expect(source).toContain("  radius 2");
    expect(source).toContain("  opacity 0.5");
    expect(source).toContain("  border #00000022 1");
    expect(source).toContain("  stack row gap 8 pad 4");
    expect(source).toContain("  hidden");
    expect(source).toContain("    size 20 700");
    expect(source).toContain("    color @ink");
    expect(source).toContain("    align right");
    expect(source).toContain('    text "Different"');
  });

  test("round-trips through parseDesign", () => {
    const doc = parseDesign(SAMPLE);
    const again = parseDesign(serializeDesign(doc));
    expect(normalize(again)).toEqual(normalize(doc));
  });

  test("round-trips edge-case values", () => {
    const doc: DesignDoc = {
      name: 'Weird "name" \\ here',
      tokens: { b: "@a", a: "#112233" },
      root: [
        createNode("frame", {
          name: "Root",
          x: -4.5,
          y: 3,
          w: 0.25,
          h: 100,
          stack: { dir: "row", gap: 4, pad: 8 },
          border: { color: "#00000022", width: 1.5 },
          opacity: 0.5,
          radius: 0,
        }),
        createNode("text", {
          name: "Label",
          text: "Different content",
          fontSize: 18,
          fontWeight: 700,
          align: "right",
          textColor: "@ink",
        }),
        createNode("rect", { name: "Hidden", visible: false, x: -10.5, y: -2 }),
      ],
    };
    expect(normalize(parseDesign(serializeDesign(doc)))).toEqual(normalize(doc));
  });

  test("serialization is stable across parse/serialize cycles", () => {
    const doc = parseDesign(SAMPLE);
    const once = serializeDesign(doc);
    const twice = serializeDesign(parseDesign(once));
    expect(twice).toBe(once);
  });

  test("empty document serializes to just its name", () => {
    expect(serializeDesign({ name: "Untitled", tokens: {}, root: [] })).toBe('name "Untitled"\n');
  });
});

describe("JSONForms metadata", () => {
  const SOURCE = `name "Search"

jf-data {
  {
    "type": "object",
    "properties": { "query": { "type": "string", "title": "Search" } }
  }
}

frame "Filters" 0 0 480 120 {
  jf {"type":"HorizontalLayout","options":{"align":"center"}}

  frame "Query" 0 0 240 64 {
    jf {"scope":"#/properties/query","type":"Control"}
  }
}
`;

  test("parses jf on nodes and the multi-line jf-data block", () => {
    const doc = parseDesign(SOURCE);
    expect(doc.jsonforms?.dataSchema).toEqual({
      type: "object",
      properties: { query: { type: "string", title: "Search" } },
    });
    expect(doc.root[0].jsonforms).toEqual({ type: "HorizontalLayout", options: { align: "center" } });
    expect(doc.root[0].children[0].jsonforms).toEqual({ scope: "#/properties/query", type: "Control" });
  });

  test("serializes metadata in the order of its keys", () => {
    const source = serializeDesign(parseDesign(SOURCE));
    expect(source).toContain('jf {"type":"HorizontalLayout","options":{"align":"center"}}');
    expect(source.indexOf('"type"')).toBeLessThan(source.indexOf('"properties"'));
    expect(source).toContain('  "type": "object"');
  });

  test("round-trips metadata through the format", () => {
    const doc = parseDesign(SOURCE);
    const again = parseDesign(serializeDesign(doc));
    expect(again.jsonforms).toEqual(doc.jsonforms);
    expect(again.root[0].jsonforms).toEqual(doc.root[0].jsonforms);
    expect(again.root[0].children[0].jsonforms).toEqual(doc.root[0].children[0].jsonforms);
  });

  test("accepts an inline jf-data value", () => {
    const doc = parseDesign('name "X"\njf-data {"type":"object"}\n');
    expect(doc.jsonforms?.dataSchema).toEqual({ type: "object" });
  });

  test("keeps unknown element keys for forward compatibility", () => {
    const doc = parseDesign('name "X"\ntext "T" 0 0 10 10 {\n  jf {"type":"Label","text":"Hi","i18n":"label.key"}\n}\n');
    expect(doc.root[0].jsonforms).toEqual({ type: "Label", text: "Hi", i18n: "label.key" });
  });

  test("reports bad metadata with line numbers", () => {
    expect(() => parseDesign('name "X"\nframe "F" 0 0 10 10 {\n  jf nope\n}\n')).toThrow(/line 3: jf expects JSON/);
    expect(() => parseDesign('name "X"\nframe "F" 0 0 10 10 {\n  jf {"type":1}\n}\n')).toThrow(/line 3: jf expects a JSON object with a string "type"/);
    expect(() => parseDesign('name "X"\nframe "F" 0 0 10 10 {\n  jf [1,2]\n}\n')).toThrow(/line 3: jf expects a JSON object/);
    expect(() => parseDesign('name "X"\njf-data {\n  {"type":"object"}\n')).toThrow(/line 2: unclosed jf-data block/);
    expect(() => parseDesign('name "X"\njf-data { oops }\n')).toThrow(/line 2: jf-data expects valid JSON/);
  });
});

describe("screen and link metadata", () => {
  const SOURCE = `name "Flow"

frame "Login" 0 0 320 480 {
  screen "Login"
  state "error"
  start

  frame "Button" 10 10 100 40 {
    link "Home" state "loading"
  }
  text "Back" 0 0 80 20 {
    link "Login"
  }
}

frame "Home" 400 0 320 480 {
  link "Login"
}
`;

  test("parses screen, state, start and links", () => {
    const doc = parseDesign(SOURCE);
    const login = doc.root[0];
    expect(login.screen).toEqual({ id: "Login", state: "error", start: true });
    expect(login.children[0].link).toEqual({ screen: "Home", state: "loading" });
    expect(login.children[1].link).toEqual({ screen: "Login" });
    expect(doc.root[1].link).toEqual({ screen: "Login" });
  });

  test("serializes them in a fixed order", () => {
    const source = serializeDesign(parseDesign(SOURCE));
    expect(source).toContain('  screen "Login"\n  state "error"\n  start\n');
    expect(source).toContain('    link "Home" state "loading"');
    expect(source).toContain('    link "Login"');
  });

  test("round-trips through the format", () => {
    const doc = parseDesign(SOURCE);
    expect(normalize(parseDesign(serializeDesign(doc)))).toEqual(normalize(doc));
  });

  test("escapes quotes in screen names and states", () => {
    const doc = parseDesign('frame "A" {\n  screen "say \\"hi\\""\n  link "B \\\\ c" state "x \\"y\\""\n}\n');
    expect(doc.root[0].screen?.id).toBe('say "hi"');
    expect(doc.root[0].link).toEqual({ screen: "B \\ c", state: 'x "y"' });
    expect(normalize(parseDesign(serializeDesign(doc)))).toEqual(normalize(doc));
  });

  test("reports bad metadata with line numbers", () => {
    expect(() => parseDesign('frame "A" {\n  link nope\n}\n')).toThrow(/line 2: expected a quoted string/);
    expect(() => parseDesign('frame "A" {\n  link "B" somewhere\n}\n')).toThrow(/line 2: link expects/);
    expect(() => parseDesign('frame "A" {\n  state\n}\n')).toThrow(/line 2: expected a quoted string/);
  });
});

describe("icon layers", () => {
  const SOURCE = `name "Icons"

icon "Home" 10 10 24 24 {
  icon mui Home filled
  color @ink
}

icon "Cart" 40 10 24 24 {
  icon iconify mdi cart
}

icon "Plain" 0 0 24 24 {
}
`;

  test("parses both libraries and defaults", () => {
    const doc = parseDesign(SOURCE);
    expect(doc.root[0].type).toBe("icon");
    expect(doc.root[0].icon).toEqual({ set: "ic", name: "baseline-home" });
    expect(doc.root[1].icon).toEqual({ set: "mdi", name: "cart" });
    expect(doc.root[2].icon).toBeUndefined();
  });

  test("an icon header without coordinates uses the icon defaults", () => {
    const node = parseDesign('icon "Star" {\n  icon mui Star\n}\n').root[0];
    expect([node.w, node.h]).toEqual([24, 24]);
    expect(node.fill).toBe("none");
    expect(node.icon).toEqual({ set: "ic", name: "baseline-star" });
  });

  test("serializes the reference after the text property", () => {
    const source = serializeDesign(parseDesign(SOURCE));
    expect(source).toContain('icon "Home" 10 10 24 24 {\n  color @ink\n  icon iconify ic baseline-home\n');
    expect(source).toContain("  icon iconify mdi cart\n");
  });

  test("round-trips through the format", () => {
    const doc = parseDesign(SOURCE);
    expect(normalize(parseDesign(serializeDesign(doc)))).toEqual(normalize(doc));
  });

  test("reports bad icon metadata with line numbers", () => {
    expect(() => parseDesign('icon "A" {\n  icon mui\n}\n')).toThrow(/line 2: icon expects/);
    expect(() => parseDesign('icon "A" {\n  icon nope Home\n}\n')).toThrow(/line 2: icon expects/);
    expect(() => parseDesign('icon "A" {\n  icon mui Home huge\n}\n')).toThrow(/line 2: unknown MUI icon variant "huge"/);
    expect(() => parseDesign('icon "A" {\n  icon iconify mdi\n}\n')).toThrow(/line 2: icon expects/);
    expect(() => parseDesign('icon "A" {\n  icon iconify mdi home extra\n}\n')).toThrow(/line 2: icon expects/);
  });
});

describe("layout comments", () => {
  const stripCommentIds = (doc: DesignDoc): unknown[] => (doc.comments ?? []).map(({ id: _id, ...rest }) => rest);

  const SOURCE = `name "Review"

comment 120 80 {
  Is this button **too low**?

  - [ ] align with the card
  - [x] check contrast
}

comment 240 160 author "Nina" resolved {
  Good now.
}
`;

  test("parses the position, author, resolved flag and Markdown body", () => {
    const doc = parseDesign(SOURCE);
    expect(doc.comments?.length).toBe(2);
    expect(doc.comments?.[0]).toMatchObject({ x: 120, y: 80, author: "You", resolved: false });
    expect(doc.comments?.[0].text).toBe("Is this button **too low**?\n\n- [ ] align with the card\n- [x] check contrast");
    expect(doc.comments?.[1]).toMatchObject({ x: 240, y: 160, author: "Nina", resolved: true, text: "Good now." });
    // Comments are not layers.
    expect(doc.root).toEqual([]);
  });

  test("a fenced block may contain braces and blank lines", () => {
    const doc = parseDesign(`comment 10 20 {
  Flow:

  \`\`\`mermaid
  flowchart TD
    A{Choice} --> B
  }
  \`\`\`

  After.
}
`);
    expect(doc.comments?.[0].text).toContain("A{Choice} --> B\n}");
    expect(doc.comments?.[0].text.endsWith("After.")).toBe(true);
  });

  test("serializes comments after tokens and before the node tree", () => {
    const doc = parseDesign(SOURCE);
    doc.tokens.ink = "#111111";
    doc.root.push(createNode("frame", { name: "Screen" }));
    const text = serializeDesign(doc);
    expect(text.indexOf("token ink")).toBeLessThan(text.indexOf("comment 120 80"));
    expect(text.indexOf("comment 120 80")).toBeLessThan(text.indexOf('frame "Screen"'));
    expect(text).toContain('comment 240 160 author "Nina" resolved {');
    expect(text).toContain("  Is this button **too low**?");
  });

  test("round-trips Markdown bodies through the format", () => {
    const doc = parseDesign(SOURCE);
    expect(stripCommentIds(parseDesign(serializeDesign(doc)))).toEqual(stripCommentIds(doc));
  });

  test("reports malformed comment blocks with line numbers", () => {
    expect(() => parseDesign("comment 10 20 {\n  no end\n")).toThrow(/line 1: unclosed comment block/);
    expect(() => parseDesign("comment 10 {\n}\n")).toThrow(/line 1: comment expects a position/);
    expect(() => parseDesign("comment 10 20 weird {\n}\n")).toThrow(/line 1: unexpected "weird"/);
    expect(() => parseDesign("comment 10 20\n")).toThrow(/line 1: expected "\{"/);
    expect(() => parseDesign("comment 10 20 author {\n}\n")).toThrow(/line 1: expected a quoted string/);
  });
});

test("a text layer without its block is reported instead of losing its place", () => {
  expect(() => parseDesign('frame "Card" 0 0 100 100 {\n  text "Title" 24 24 200 24\n}\n')).toThrow(/line 2: unexpected "24 24 200 24"/);
  expect(parseDesign('text "Title" 0 0 100 20 {\n  text "Hello"\n}\n').root[0].text).toBe("Hello");
});
