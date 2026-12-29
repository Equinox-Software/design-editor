import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleAtlassianRequest, siteHost } from "../../server/atlassian.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import {
  addReference,
  coverageOf,
  groupItems,
  isReference,
  parseSource,
  readRequirements,
  removeReference,
  sourceText,
  type TrackedItem,
} from "../../src/core/tracking.ts";

const DESIGN =
  'name "Shop"\n\nframe "Cart" 0 0 320 480 {\n  tracks "SHOP-2"\n  rect "Pay" 24 264 272 44 {\n    tracks "SHOP-3"\n    tracks "page:77#R-1"\n  }\n}\n';

const item = (ref: string, kind: TrackedItem["kind"], parent: string | null = null): TrackedItem => ({
  ref,
  kind,
  type: kind,
  title: ref,
  status: null,
  progress: null,
  url: "",
  parent,
});

describe("sources", () => {
  test.each([
    ["shop-12", "SHOP-12"],
    ["https://acme.atlassian.net/browse/SHOP-12?focusedId=1", "SHOP-12"],
    ["https://acme.atlassian.net/jira/software/projects/SHOP/boards/3?selectedIssue=SHOP-9", "SHOP-9"],
    ["https://acme.atlassian.net/jira/software/projects/SHOP/boards/3", "SHOP"],
    ["https://acme.atlassian.net/wiki/spaces/DEV/pages/77/Cart", "page:77"],
    ["SHOP", "SHOP"],
    ["project = SHOP AND labels = ui", "project = SHOP AND labels = ui"],
  ])("reads %s", (typed, kept) => {
    const source = parseSource(typed);
    expect(source && sourceText(source)).toBe(kept);
    expect(parseSource(kept)).toEqual(source);
  });

  test("refuses what is none", () => {
    for (const text of ["", "cart", "https://example.com/x"]) expect(parseSource(text)).toBeNull();
    expect(isReference("SHOP")).toBe(false);
  });
});

describe("requirements of a page", () => {
  test("come from numbered table rows", () => {
    const rows =
      "<h1>Cart</h1><table><tr><th>ID</th><th>Text</th></tr><tr><td><p>R-1</p></td><td><p>Pay &amp; leave</p></td></tr><tr><td>R-2</td><td></td><td>Undo</td></tr></table>";
    expect(readRequirements(rows)).toEqual([
      { id: "R-1", title: "Pay & leave" },
      { id: "R-2", title: "Undo" },
    ]);
  });

  test("else from its headings", () => {
    expect(readRequirements("<h2>Pay by <em>card</em></h2><p>x</p><h2>Undo</h2>").map(({ title }) => title)).toEqual(["Pay by card", "Undo"]);
  });

  test("survive a broken character reference", () => {
    expect(readRequirements("<h2>A&#x99999999;B</h2>")).toHaveLength(1);
  });
});

describe("references in a design", () => {
  test("round trip through the file", () => {
    expect(serializeDesign(parseDesign(DESIGN))).toBe(DESIGN);
  });

  test("name the screens that cover an item", () => {
    const coverage = coverageOf(parseDesign(DESIGN));
    expect([...coverage].map(([ref, places]) => [ref, places.map(({ name }) => name)])).toEqual([
      ["SHOP-2", ["Cart"]],
      ["SHOP-3", ["Cart › Pay"]],
      ["page:77#R-1", ["Cart › Pay"]],
    ]);
  });

  test("are added once and leave nothing behind", () => {
    const [frame] = parseDesign('frame "A" 0 0 10 10 {\n}\n').root;
    addReference([frame], "SHOP-1");
    addReference([frame], "SHOP-1");
    expect(frame.tracks).toEqual(["SHOP-1"]);
    removeReference(frame, "SHOP-1");
    expect("tracks" in frame).toBe(false);
  });

  test("are counted per epic, stories of unknown epics apart", () => {
    const groups = groupItems(
      [item("SHOP-1", "epic"), item("SHOP-2", "story", "SHOP-1"), item("SHOP-4", "story", "SHOP-1"), item("SHOP-9", "story", "OTHER-1")],
      new Map([["SHOP-2", 1]]),
    );
    expect(groups.map(({ head, items, designed }) => [head?.ref ?? null, items.length, designed])).toEqual([
      ["SHOP-1", 2, 1],
      [null, 1, 0],
    ]);
  });
});

describe("the server", () => {
  let root = "";
  let file = "";
  let sent: Array<{ url: string; init: RequestInit }> = [];

  const issue = (key: string, level: number, parent?: string) => ({
    key,
    fields: {
      summary: `Title ${key}`,
      status: { name: "Open", statusCategory: { key: "new" } },
      issuetype: { name: level > 0 ? "Epic" : "Story", hierarchyLevel: level },
      ...(parent ? { parent: { key: parent } } : {}),
    },
  });

  const request = async (url: string, init: RequestInit): Promise<Response> => {
    sent.push({ url, init });
    const { pathname } = new URL(url);
    if (pathname.endsWith("/myself"))
      return Response.json(
        { displayName: "Somebody" },
        { status: String(new Headers(init.headers).get("authorization")).includes(btoa("a@example.com:good")) ? 200 : 401 },
      );
    if (pathname.endsWith("/search/jql")) {
      const { jql, nextPageToken } = JSON.parse(String(init.body)) as { jql: string; nextPageToken?: string };
      if (jql.startsWith("key in")) return Response.json({ issues: [issue("DONE-5", 0)] });
      return nextPageToken
        ? Response.json({ issues: [issue("SHOP-3", 0, "SHOP-1"), issue("SHOP-4", -1, "SHOP-3")] })
        : Response.json({ issues: [issue("SHOP-1", 1), issue("SHOP-2", 0, "SHOP-1")], nextPageToken: "more" });
    }
    if (pathname.endsWith("/pages/77"))
      return Response.json({ title: "Cart", body: { storage: { value: "<table><tr><td>R-1</td><td>Pay</td></tr></table>" } } });
    return Response.json({}, { status: 404 });
  };

  const ask = async (path: string, init: RequestInit = {}, address = "127.0.0.1"): Promise<{ status: number; body: Record<string, unknown>; text: string }> => {
    const response = await handleAtlassianRequest(
      new Request(`http://localhost:5000${path}`, { ...init, headers: { host: "localhost:5000", ...init.headers } }),
      { address, root, file, request },
    );
    const text = await response!.text();
    return { status: response!.status, body: JSON.parse(text) as Record<string, unknown>, text };
  };
  const connect = (values: Record<string, string> = {}) =>
    ask("/api/atlassian", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ site: "acme", email: "a@example.com", token: "good", ...values }),
    });

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "slate-tracking-"));
    file = join(root, "sign-in", "atlassian.json");
    sent = [];
    await mkdir(join(root, "Shop"));
    await Bun.write(join(root, "Shop", ".slate-workspace.json"), JSON.stringify({ tracking: ["SHOP-1", "page:77", "page:78"] }));
  });
  afterEach(() => rm(root, { recursive: true, force: true }));

  test("only ever talks to a site of Atlassian", async () => {
    expect(siteHost("https://Acme.atlassian.net/wiki")).toBe("acme.atlassian.net");
    for (const site of ["evil.example", "acme.atlassian.net.evil.example", "acme.atlassian.net@evil.example", "acme.atlassian.net:8443"])
      expect((await connect({ site })).status).toBe(400);
    expect(sent).toEqual([]);
  });

  test("keeps the token to itself", async () => {
    const connected = await connect();
    expect(connected.body).toEqual({ connected: true, site: "acme.atlassian.net", email: "a@example.com" });
    expect((await ask("/api/atlassian")).text).not.toContain("good");
    expect(await readFile(file, "utf8")).toContain("good");
    expect((await ask("/api/atlassian", { method: "DELETE" })).body).toEqual({ connected: false });
    expect(await Bun.file(file).exists()).toBe(false);
  });

  test("does not keep a sign-in that does not work", async () => {
    const refused = await connect({ token: "bad" });
    expect(refused.status).toBe(400);
    expect(await Bun.file(file).exists()).toBe(false);
  });

  test("answers only the machine it runs on", async () => {
    await connect();
    sent = [];
    expect((await ask("/api/atlassian/items?project=Shop", {}, "192.168.0.7")).status).toBe(403);
    expect((await ask("/api/atlassian", { method: "DELETE", headers: { origin: "https://evil.example" } })).status).toBe(403);
    expect(sent).toEqual([]);
  });

  test("reads all pages of all sources, and what else the design names", async () => {
    await connect();
    const { body } = await ask("/api/atlassian/items?project=Shop&refs=SHOP-2,DONE-5,page:77%23R-1");
    expect((body.items as TrackedItem[]).map(({ ref, parent }) => [ref, parent])).toEqual([
      ["SHOP-1", null],
      ["SHOP-2", "SHOP-1"],
      ["SHOP-3", "SHOP-1"],
      ["page:77", null],
      ["page:77#R-1", "page:77"],
      ["DONE-5", null],
    ]);
    expect(body.failed).toEqual([{ source: "page:78", reason: "it does not exist or you may not see it" }]);
  });
});
