import { afterEach, beforeEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleDocumentRequest } from "../../server/document-server.ts";
import { type DocumentRequest, pageMarks } from "../../workspace/document/marks.ts";
import { createProject } from "../../workspace/projects/create.ts";
import { findLatex } from "../../workspace/tools/find.ts";
import { projectHistory } from "../../workspace/versions/history.ts";
import { writeProjectFile } from "../../workspace/versions/save.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import { renderMermaid } from "../../src/exchange/diagrams/mermaid.ts";
import { navigationDiagram } from "../../src/exchange/documents/report-diagram.ts";
import { buildReport, type Report, type ReportOptions } from "../../src/exchange/documents/report.ts";
import { reportToTex } from "../../src/exchange/documents/report-tex.ts";
import { readFlow } from "../../src/core/flow/flow.ts";
import { mapAround, screenMapOf, type ScreenMap } from "../../src/exchange/diagrams/screen-map.ts";
import { drawScreenMap, placeOnMap } from "../../src/exchange/diagrams/screen-map-picture.ts";
import { FLOW_PICTURE, placePicture, type PrintReport } from "../../src/exchange/documents/print-report.ts";
import { markdownToTex } from "../../src/exchange/documents/tex-markdown.ts";
import { tex } from "../../src/exchange/documents/tex-text.ts";

const DESIGN = `name "Shop & more"

comment 40 40 author "Ada" {
  **Bigger**, please
}

comment 900 900 author "Lin" resolved {
  Beside everything
}

story "Pay" {
  tracks "SHOP-2"
  as "customer"
  step "Cart" do "Press Pay"
  step "Cart" state "failed" expect "A reason"
}

frame "Cart" 0 0 320 480 {
  start
  rect "Pay" 20 20 200 40 {
    task "Check the 100% case"
    link "Done" when "the card is accepted"
    or "Cart" state "failed" when "it is not"
  }
  text "Total" 20 80 200 20 {
    text "€ 18"
  }
}

frame "Cart failed" 360 0 320 480 {
  screen "Cart"
  state "failed"
  text "Total" 20 80 200 20 {
    text "€ 0"
  }
  text "Reason" 20 120 200 20 {
    text "No money"
  }
}

frame "Done" 720 0 320 480 {
}
`;
const ALL: ReportOptions = { comments: "all", stories: true, flow: true, tasks: true, tokens: false };
const print = (report: Report): PrintReport => ({
  ...report,
  screens: report.screens.map((screen) => ({ ...screen, states: screen.states.map(({ picture: _, ...state }) => state) })),
});
const MARKS = { project: "shop_1", version: "abc1234", versionNote: "Save", exported: "24 December 2026" };
const FONTS = { regular: "a.ttf", mono: "m.ttf" };

describe("the report", () => {
  test("tells what happens under which condition", () => {
    const [cart] = buildReport(parseDesign(DESIGN), ALL).screens;
    expect(cart.links).toEqual([
      { state: "default", layer: "Pay", when: "the card is accepted", screen: "Done", toState: "", isStateChange: false },
      { state: "default", layer: "Pay", when: "it is not", screen: "Cart", toState: "failed", isStateChange: true },
    ]);
    expect(cart.stateFlow).toContain("when it is not");
  });

  test("tells what differs in another state", () => {
    const [cart] = buildReport(parseDesign(DESIGN), ALL).screens;
    expect(cart.states[0].changes).toBeNull();
    expect(cart.states[1].changes).toEqual({ shown: ["“No money”"], hidden: ["Pay"], changed: ["“€ 18” → “€ 0”"] });
  });

  test("leaves out what is not wanted", () => {
    const doc = parseDesign(DESIGN);
    const open = buildReport(doc, { ...ALL, comments: "open", stories: false, flow: false, tasks: false });
    expect([open.otherNotes.length, open.stories.length, open.map, open.screens[0].tasks.length, open.screens[0].stateFlow]).toEqual([0, 0, null, 0, null]);
    expect(buildReport(doc, { ...ALL, frames: [doc.root[2].id] }).screens.map((screen) => screen.name)).toEqual(["Done"]);
  });
});

describe("LaTeX", () => {
  test("never runs what a design says", () => {
    expect(tex("\\input{/etc/passwd} 100% & a_b #1 $x$ ~^")).toBe(
      "\\textbackslash{}input\\{/etc/passwd\\} 100\\% \\& a\\_b \\#1 \\$x\\$ \\textasciitilde{}\\textasciicircum{}",
    );
    const doc = parseDesign(DESIGN.replaceAll("Pay", "\\\\write18{x}"));
    const source = reportToTex(print(buildReport(doc, ALL)), { ...MARKS, project: "\\input{x}" }, new Map(), FONTS);
    expect(source).not.toMatch(/\\write18|\\input\{/);
  });

  test("tells which requirements are designed, and on which page", () => {
    const doc = parseDesign(
      DESIGN.replace(
        'frame "Cart" 0 0',
        'requirement "R-1" title "Pay 100% by card" under "Checkout"\nrequirement "R-2" title "Leave a review" under "Later"\n\nframe "Cart" 0 0',
      ).replace("  start\n", '  start\n  tracks "R-1"\n'),
    );
    const story = {
      ref: "SHOP-2",
      kind: "story",
      type: "Story",
      title: "Pay",
      status: "Open",
      progress: null,
      url: "https://x.dev/SHOP-2",
      parent: null,
    } as const;
    const source = reportToTex(print(buildReport(doc, ALL, { tracked: [story] })), MARKS, new Map(), FONTS);
    expect(source).toContain("2 of 3 requirements are designed.");
    expect(source).toMatch(/R-1 & Pay 100\\% by card & {2}& \\hyperref\[screen:1\]\{Cart\}/);
    expect(source).toMatch(/R-2 & Leave a review & {2}& \\textbf\{not designed\}/);
    expect(source).toMatch(/\\href\{https:\/\/x\.dev\/SHOP-2\}\{SHOP-2\} & Pay & Open & \\hyperref/);
    for (const options of [
      { ...ALL, coverage: false },
      { ...ALL, frames: [doc.root[0].id] },
    ])
      expect(reportToTex(print(buildReport(doc, options)), MARKS, new Map(), FONTS)).not.toContain("requirements are designed");
    expect(buildReport(parseDesign(DESIGN), ALL).coverage).toBeNull();
  });

  test("marks every page", () => {
    const source = reportToTex(print(buildReport(parseDesign(DESIGN), ALL)), MARKS, new Map(), FONTS);
    for (const mark of [
      "\\fancyhead[L]{\\small\\textbf{shop\\_1}}",
      "\\fancyhead[R]{\\small\\texttt{abc1234}}",
      "Exported 24 December 2026",
      "Page \\thepage\\ of \\pageref*{LastPage}",
    ])
      expect(source).toContain(mark);
    expect(source).toContain("\\pageref{screen:2}");
  });

  test("keeps lists, code and safe links of comments", () => {
    const source = markdownToTex("Look:\n- **a**\n  - b\n1. c\n\n```\nx  {y}\n```\n[ok](https://x.dev/a_b?c=1%25) [bad](javascript:alert(1))");
    expect(source.match(/\\begin\{itemize\}/g)).toHaveLength(2);
    expect(source.match(/\\begin/g)!).toHaveLength(source.match(/\\end/g)!.length);
    expect(source).toContain("x~~\\{y\\}");
    expect(source).toContain("\\href{https://x.dev/a\\_b?c=1\\%25}{ok}");
    expect(source).not.toContain("javascript");
  });
});

describe("the map of the screens", () => {
  const map = (text = DESIGN) => {
    const doc = parseDesign(text);
    return screenMapOf(readFlow(doc), doc);
  };

  test("has a line per pair of screens, with all ways and conditions on it", () => {
    const { screens, links } = map(`${DESIGN}\nframe "Help" 1100 0 320 480 {\n  link "Nowhere"\n}\n`);
    expect(screens.map(({ id, states, kind }) => [id, states, kind])).toEqual([
      ["Cart", ["default", "failed"], "screen"],
      ["Done", [], "screen"],
      ["Help", [], "screen"],
      ["Nowhere", [], "missing"],
    ]);
    expect(links.map(({ from, to, ways }) => [from, to, ways.map(({ text, when }) => [text, when])])).toEqual([
      ["Cart", "Done", [["Pay", "the card is accepted"]]],
      ["Help", "Nowhere", [["On its own", ""]]],
    ]);
  });

  test("draws every card inside the picture and none on another", () => {
    const { w, h, areas } = drawScreenMap(manyScreens(12), { cards: "full", direction: "LR" });
    expect(areas).toHaveLength(12);
    for (const area of areas) {
      expect(area.x).toBeWithin(0, w - area.w);
      expect(area.y).toBeWithin(0, h - area.h);
      for (const other of areas)
        if (other !== area)
          expect(area.x + area.w <= other.x || other.x + other.w <= area.x || area.y + area.h <= other.y || other.y + other.h <= area.y).toBe(true);
    }
  });

  test("shows a screen among all others while that can be read, else beside its neighbors", () => {
    const room = { w: 640, h: 180 };
    expect(placeOnMap(manyScreens(4), "S2", room)!.areas).toHaveLength(4);
    const near = placeOnMap(manyScreens(40), "S20", room)!;
    expect(near.areas.map((area) => area.screen).sort()).toEqual(["S19", "S20", "S21"]);
    expect(near.svg).toContain('class="map-card map-screen current"');
    expect(placeOnMap(map(DESIGN.replace(/ {4}link "Done".*\n {4}or .*\n/, "")), "Done", room)).toBeNull();
  });

  test("counts neighbors there is no room for", () => {
    const hub: ScreenMap = {
      screens: manyScreens(12).screens,
      links: Array.from({ length: 11 }, (_, index) => ({ from: "S0", to: `S${index + 1}`, ways: [] })),
    };
    const around = mapAround(hub, "S0");
    expect(around.screens.map((screen) => screen.id)).toEqual(["S0", "S1", "S2", "S3", "S4", "7 others"]);
  });

  test("keeps its ids apart and the names of screens harmless", () => {
    const { svg } = drawScreenMap(map(DESIGN.replaceAll('"Done"', '"<b>Done</b>"')), { cards: "full", direction: "TD" });
    expect(svg).not.toContain("<b>");
    const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const [, id] of svg.matchAll(/url\(#([^)]+)\)/g)) expect(ids).toContain(id);
  });

  test("leads to the pages of the screens in the PDF", () => {
    const report = print(buildReport(parseDesign(DESIGN), ALL));
    const areas = [{ screen: "Done", x: 10, y: 10, w: 50, h: 30, page: { x: 55, y: 30 } }];
    const first = report.screens[0].states[0].frameId;
    const source = reportToTex(
      report,
      MARKS,
      new Map([
        [FLOW_PICTURE, { file: "map.png", w: 100, h: 100, areas }],
        [placePicture(first), { file: "place.png", w: 100, h: 40, areas }],
      ]),
      FONTS,
    );
    expect(source).toContain("\\section{Map of the screens}");
    expect(source.match(/\\hyperref\[screen:2\]\{\\rule/g)).toHaveLength(2);
  });
});

/** Screens in a row, where the last leads back to the first. */
const manyScreens = (count: number): ScreenMap => ({
  screens: Array.from({ length: count }, (_, index) => ({ id: `S${index}`, states: [], isStart: index === 0, kind: "screen", frameId: `f${index}` })),
  links: Array.from({ length: count }, (_, index) => ({
    from: `S${index}`,
    to: `S${(index + 1) % count}`,
    ways: [{ text: "Next", when: index % 3 === 0 ? "everything is filled in and right" : "", nodeId: `n${index}` }],
  })),
});

describe("diagrams", () => {
  test("keep all lines and labels inside, also of ways back", () => {
    const svg = renderMermaid('flowchart LR\n  a["A"] -->|"go on"| b["B"]\n  b --> c["C"]\n  c -->|"back to the start"| a\n  a -->|"again"| a')!;
    const [, w, h] = /width="(\d+)" height="(\d+)"/.exec(svg)!.map(Number);
    const inside = svg.replace(/<defs>.*?<\/defs>/, "");
    for (const [, d] of inside.matchAll(/ d="([^"]+)"/g)) {
      const numbers = d.match(/-?[\d.]+/g)!.map(Number);
      for (let index = 0; index < numbers.length; index += 2) {
        expect(numbers[index]).toBeWithin(-14, w - 13);
        expect(numbers[index + 1]).toBeWithin(-14, h - 13);
      }
    }
    expect(svg).toContain(">go on<");
  });

  test("turn when that makes them larger on a page", () => {
    const long = ["flowchart LR", ...Array.from({ length: 9 }, (_, index) => `  s${index}["A rather long name"] --> s${index + 1}["A rather long name"]`)].join(
      "\n",
    );
    const { w, h } = navigationDiagram(long)!;
    expect(h).toBeGreaterThan(w);
  });
});

describe("the server", () => {
  setDefaultTimeout(120_000);
  let root = "";
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "slate-document-test-"));
    await createProject(root, { name: "shop" });
    await writeProjectFile(root, "shop", "cart.slate", DESIGN);
  });
  afterEach(() => rm(root, { recursive: true, force: true }));

  const asked = (text = DESIGN, source: DocumentRequest["source"] = { project: "shop", path: "cart.slate" }): DocumentRequest => ({
    report: print(buildReport(parseDesign(text), ALL)),
    source,
    text,
    pictures: {},
  });
  const send = async (engine: string | null, address = "127.0.0.1", extra: Record<string, Blob> = {}): Promise<Response> => {
    const body = new FormData();
    body.append("report", JSON.stringify(asked()));
    for (const [key, blob] of Object.entries(extra)) body.append(key, blob);
    return (await handleDocumentRequest(new Request("http://localhost:4780/api/document", { method: "POST", body }), { address, root, engine }))!;
  };

  test("names the version, and whether the design is still the same", async () => {
    const [{ short }] = await projectHistory(root, "shop", "cart.slate");
    const now = new Date(2026, 11, 24, 9, 5);
    expect(await pageMarks(asked(), root, now)).toMatchObject({ project: "shop", version: short, exported: "24 December 2026, 09:05" });
    expect((await pageMarks(asked(DESIGN.replace("0 0 320 480", "0 0 320 500")), root, now)).version).toBe(`${short} + changes`);
    expect(await pageMarks(asked(DESIGN, null), root, now)).toMatchObject({ project: "Shop & more", version: "unsaved" });
  });

  test("answers only this machine, and says when there is no LaTeX", async () => {
    expect((await send(null, "192.168.1.4")).status).toBe(403);
    expect((await send(null)).status).toBe(501);
  });

  test("takes only fonts as fonts", async () => {
    const answer = await send("never-started", "127.0.0.1", { "font-regular": new Blob(["\\input{x}"]) });
    expect(((await answer.json()) as { error: string }).error).toContain("Fonts have to be");
  });

  const latex = findLatex();
  test.if(latex !== null)("typesets a PDF", async () => {
    const answer = await send(latex);
    expect(answer.headers.get("content-type")).toBe("application/pdf");
    expect((await answer.text()).slice(0, 5)).toBe("%PDF-");
  });
});
