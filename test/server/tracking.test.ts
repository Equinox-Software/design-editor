import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleAtlassianRequest } from "../../server/atlassian.ts";
import { siteHost } from "../../workspace/atlassian/client.ts";
import { SourceCache } from "../../workspace/atlassian/sources.ts";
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
} from "../../src/core/flow/tracking.ts";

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
  let cache: SourceCache;
  let now = 0;
  /** Changes how the site answers. */
  let site = { isExpired: false, hasRank: true, needsGateway: false, failures: [] as number[], isDown: false };

  const issue = (key: string, level: number, parent?: string) => ({
    id: `id-${key}`,
    key,
    fields: {
      summary: `Title ${key}`,
      status: { name: "Open", statusCategory: { key: "new" } },
      issuetype: { name: level > 0 ? "Epic" : "Story", hierarchyLevel: level },
      ...(parent ? { parent: { key: parent } } : {}),
    },
  });
  const ISSUES = [
    issue("SHOP-1", 1),
    issue("SHOP-2", 0, "SHOP-1"),
    issue("SHOP-3", 0, "SHOP-1"),
    issue("SHOP-4", -1, "SHOP-3"),
    issue("SHOP-7", 0, "OLD-1"),
    issue("OLD-1", 1),
    issue("DONE-5", 0),
  ];
  const FOUND: Array<[query: RegExp, keys: string[]]> = [
    [/^key = "SHOP-1"/, ["SHOP-1", "SHOP-2", "SHOP-3", "SHOP-4"]],
    [/^project = "SHOP"/, ["SHOP-7"]],
    [/^summary ~/, ["SHOP-2", "SHOP-1"]],
  ];

  const request = async (url: string, init: RequestInit): Promise<Response> => {
    sent.push({ url, init });
    if (site.isDown) throw new TypeError("fetch failed");
    const failure = site.failures.shift();
    if (failure) return Response.json({}, { status: failure, headers: { "retry-after": "1" } });
    const { hostname, pathname } = new URL(url);
    if (pathname === "/_edge/tenant_info") return hostname.startsWith("nowhere") ? new Response("", { status: 404 }) : Response.json({ cloudId: "cloud" });
    const isKnown =
      !site.isExpired &&
      String(new Headers(init.headers).get("authorization")).includes(btoa("a@example.com:good")) &&
      site.needsGateway === (hostname === "api.atlassian.com");
    if (pathname.endsWith("/myself")) return Response.json({ displayName: "Somebody" }, { status: isKnown ? 200 : 401 });
    if (pathname.endsWith("/spaces")) return Response.json({}, { status: isKnown ? 200 : 404 });
    if (!isKnown)
      return pathname.includes("/wiki/")
        ? Response.json({}, { status: 404 })
        : Response.json({ issues: [] }, { headers: { "x-seraph-loginreason": "AUTHENTICATED_FAILED" } });
    const body = init.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    if (pathname.endsWith("/jql/parse")) {
      const [query] = body.queries as string[];
      const errors = query.startsWith("foo") ? ["Field 'foo' does not exist"] : !site.hasRank && query.endsWith("rank") ? ["Field 'rank' does not exist"] : [];
      return Response.json({ queries: [{ query, errors }] });
    }
    if (pathname.endsWith("/search/jql")) {
      const jql = String(body.jql);
      if (!site.hasRank && jql.endsWith("rank")) return Response.json({ issues: [] });
      const keys = FOUND.find(([query]) => query.test(jql))?.[1] ?? [];
      if ((body.fields as string[]).includes("summary")) return Response.json({ issues: keys.map((key) => ISSUES.find((entry) => entry.key === key)) });
      const isSecond = body.nextPageToken === "more";
      const page = isSecond ? keys.slice(2) : keys.slice(0, 2);
      return Response.json({ issues: page.map((key) => ({ id: `id-${key}` })), ...(!isSecond && keys.length > 2 ? { nextPageToken: "more" } : {}) });
    }
    if (pathname.endsWith("/issue/bulkfetch")) {
      const wanted = body.issueIdsOrKeys as string[];
      return Response.json({ issues: ISSUES.filter(({ id, key }) => wanted.includes(id) || wanted.includes(key)).reverse() });
    }
    if (pathname.endsWith("/project/search")) return Response.json({ values: [{ key: "SHOP", name: "Shop" }] });
    if (pathname.endsWith("/wiki/rest/api/search"))
      return Response.json({ results: [{ content: { id: "77", title: "Cart" }, resultGlobalContainer: { title: "Docs" } }] });
    if (pathname.endsWith("/pages/77"))
      return Response.json({ title: "Cart", body: { storage: { value: "<table><tr><td>R-1</td><td>Pay</td></tr></table>" } } });
    return Response.json({}, { status: 404 });
  };

  const ask = async (path: string, init: RequestInit = {}, address = "127.0.0.1"): Promise<{ status: number; body: Record<string, unknown>; text: string }> => {
    const response = await handleAtlassianRequest(
      new Request(`http://localhost:5000${path}`, { ...init, headers: { host: "localhost:5000", ...init.headers } }),
      { address, root, file, request, cache, wait: async () => {} },
    );
    const text = await response!.text();
    return { status: response!.status, body: JSON.parse(text) as Record<string, unknown>, text };
  };
  const track = (...tracking: string[]) => Bun.write(join(root, "Shop", ".slate-workspace.json"), JSON.stringify({ tracking }));
  const refsOf = ({ body }: { body: Record<string, unknown> }) => (body.items as TrackedItem[]).map(({ ref }) => ref);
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
    now = 1000;
    cache = new SourceCache(() => now);
    site = { isExpired: false, hasRank: true, needsGateway: false, failures: [], isDown: false };
    await mkdir(join(root, "Shop"));
    await track("SHOP-1", "page:77", "page:78");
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
    expect(connected.body).toEqual({
      connected: true,
      site: "acme.atlassian.net",
      email: "a@example.com",
      name: "Somebody",
      jira: true,
      confluence: true,
    });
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

  test("tells which part of a sign-in is wrong", async () => {
    expect((await connect({ site: "nowhere" })).body).toMatchObject({ trouble: "site" });
    expect((await connect({ token: "bad" })).body).toMatchObject({ trouble: "signIn" });
    expect((await ask("/api/atlassian/site?site=acme")).body).toEqual({ site: "acme.atlassian.net" });
  });

  test("uses the gateway for a token with scopes", async () => {
    site.needsGateway = true;
    expect((await connect()).status).toBe(200);
    expect((await ask("/api/atlassian/items?project=Shop")).status).toBe(200);
    expect(sent.at(-1)!.url).toStartWith("https://api.atlassian.com/ex/");
  });

  test("tells an expired token from an empty answer", async () => {
    await connect();
    site.isExpired = true;
    for (const source of ["SHOP-1", "page:77"]) {
      await track(source);
      expect((await ask("/api/atlassian/items?project=Shop")).body).toMatchObject({ trouble: "signIn" });
    }
  });

  test("names what is wrong with a query, and does without a rank", async () => {
    await connect();
    await track("foo = bar", "SHOP-1");
    site.hasRank = false;
    const answer = await ask("/api/atlassian/items?project=Shop");
    expect(answer.body.failed).toEqual([{ source: "foo = bar", reason: "Field 'foo' does not exist" }]);
    expect(refsOf(answer)).toEqual(["SHOP-1", "SHOP-2", "SHOP-3"]);
  });

  test("finds the epic of a story that is not in the project any more, and pages only the design names", async () => {
    await connect();
    await track("SHOP");
    expect(refsOf(await ask("/api/atlassian/items?project=Shop&refs=GONE-1,DONE-5,page:77%23R-1"))).toEqual([
      "SHOP-7",
      "OLD-1",
      "DONE-5",
      "page:77",
      "page:77#R-1",
    ]);
  });

  test("answers from what it knows until that is old or a refresh is asked for", async () => {
    await connect();
    const items = "/api/atlassian/items?project=Shop";
    await track("SHOP-1");
    await Promise.all([ask(items), ask(items)]);
    const first = sent.length;
    expect((await ask(items)).body.readAt).toBe(1000);
    expect(sent).toHaveLength(first);
    now += 1000;
    expect((await ask(`${items}&fresh=1`)).body.readAt).toBe(2000);
    now += 10 * 60_000;
    site.isDown = true;
    const answer = await ask(items);
    expect(refsOf(answer)).toEqual(["SHOP-1", "SHOP-2", "SHOP-3"]);
    expect(answer.body.failed).toMatchObject([{ source: "SHOP-1" }]);
  });

  test("waits and tries again when the site is busy", async () => {
    await connect();
    await track("page:77");
    site.failures = [429, 503];
    expect(refsOf(await ask("/api/atlassian/items?project=Shop"))).toEqual(["page:77", "page:77#R-1"]);
  });

  test("an issue is found by its key", async () => {
    await connect();
    const { body } = await ask("/api/atlassian/search?q=shop-2");
    expect((body.results as Array<{ source: string }>).filter(({ source }) => source === "SHOP-2")).toHaveLength(1);
    expect((body.results as Array<{ source: string }>)[0].source).toBe("SHOP-2");
  });

  test("searches projects, issues and pages, epics first", async () => {
    await connect();
    const { body } = await ask('/api/atlassian/search?q=ca"rt');
    expect((body.results as Array<{ source: string }>).map(({ source }) => source)).toEqual(["SHOP", "SHOP-1", "SHOP-2", "page:77"]);
    expect(sent.some(({ init }) => String(init.body).includes('summary ~ \\"ca rt*\\"'))).toBe(true);
  });
});
