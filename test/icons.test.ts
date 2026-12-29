import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import {
  IconCatalog,
  iconKey,
  iconLabel,
  parseIconRef,
  parseMuiData,
  sanitizeIconBody,
  type IconCatalogOptions,
} from "../src/icons.ts";

const MUI_DATA = join(import.meta.dir, "..", "data", "mui-icons.json.gz");

type Route = [string, unknown | Response | (() => Response)];

/** A fetch that answers by URL prefix and records the requested URLs. */
function fakeFetch(routes: Route[]): { fetch: NonNullable<IconCatalogOptions["fetch"]>; calls: string[] } {
  const calls: string[] = [];
  const fetchImpl = async (input: string | URL | Request): Promise<Response> => {
    const url = String(input);
    calls.push(url);
    const match = routes.find(([prefix]) => url.startsWith(prefix));
    if (!match) return new Response("not found", { status: 404 });
    const value = typeof match[1] === "function" ? (match[1] as () => Response)() : match[1];
    if (value instanceof Response) return value;
    return Response.json(value);
  };
  return { fetch: fetchImpl, calls };
}

const ICONIFY_ROUTES: Route[] = [
  [
    "https://api.iconify.design/collections",
    {
      mdi: { name: "Material Design Icons", total: 3, samples: ["home"] },
      lucide: { name: "Lucide", total: 1, samples: ["star"] },
    },
  ],
  [
    "https://api.iconify.design/collection?prefix=mdi",
    {
      prefix: "mdi",
      categories: { Navigation: ["home", "arrow"] },
      uncategorized: ["cart"],
      aliases: { house: "home" },
      hidden: ["secret"],
    },
  ],
  [
    "https://api.iconify.design/mdi.json",
    {
      prefix: "mdi",
      width: 24,
      height: 24,
      icons: { home: { body: '<path d="M1 1"/>' }, cart: { body: '<circle r="2"/>' }, star: { body: '<path d="M2 2"/>' } },
      aliases: { house: { parent: "home" } },
    },
  ],
  ["https://api.iconify.design/search", { icons: ["mdi:home", "lucide:star"] }],
];

describe("icon references", () => {
  test("keys and labels are stable per library", () => {
    expect(iconKey({ library: "mui", name: "Home", variant: "outlined" })).toBe("mui:Home:outlined");
    expect(iconKey({ library: "iconify", set: "mdi", name: "home" })).toBe("iconify:mdi:home");
    expect(iconLabel({ library: "mui", name: "Home", variant: "filled" })).toBe("Home · MUI filled");
    expect(iconLabel({ library: "iconify", set: "mdi", name: "home" })).toBe("mdi:home");
  });

  test("parses the formats the format, agent and inspector accept", () => {
    expect(parseIconRef("mui Home outlined")).toEqual({ library: "mui", name: "Home", variant: "outlined" });
    expect(parseIconRef("mui Home")).toEqual({ library: "mui", name: "Home", variant: "filled" });
    expect(parseIconRef("iconify mdi home")).toEqual({ library: "iconify", set: "mdi", name: "home" });
    expect(parseIconRef("mdi:home")).toEqual({ library: "iconify", set: "mdi", name: "home" });
    expect(parseIconRef("Home")).toEqual({ library: "mui", name: "Home", variant: "filled" });
    expect(parseIconRef("   ")).toBeNull();
  });
});

describe("MUI catalog", () => {
  test("loads the vendored data through the injected fetch", async () => {
    const bytes = await Bun.file(MUI_DATA).bytes();
    const { fetch, calls } = fakeFetch([["mui-icons.json.gz", () => new Response(bytes)]]);
    const catalog = new IconCatalog({ fetch, muiUrl: "mui-icons.json.gz" });

    expect(catalog.muiReady()).toBe(false);
    await catalog.loadMui();
    expect(calls).toEqual(["mui-icons.json.gz"]);
    expect(catalog.muiReady()).toBe(true);
    expect(catalog.muiVersion()).toBe("9.6.0");
    expect(catalog.muiNames()).toHaveLength(2202);
    expect(catalog.muiNames()).toContain("Home");
    // Sorted and stable.
    expect(catalog.muiNames()[0]).toBe("Abc");
  });

  test("uses the embedded catalog in a single-file build without fetching", async () => {
    const bytes = new Uint8Array(await Bun.file(MUI_DATA).arrayBuffer());
    const holder = globalThis as unknown as { __SLATE_ASSETS__?: { muiIconsGzipBase64?: string } };
    const previous = holder.__SLATE_ASSETS__;
    holder.__SLATE_ASSETS__ = { muiIconsGzipBase64: Buffer.from(bytes).toString("base64") };
    try {
      const { fetch, calls } = fakeFetch([]);
      const catalog = new IconCatalog({ fetch, muiUrl: "should-not-be-fetched" });
      await catalog.loadMui();
      expect(calls).toEqual([]);
      expect(catalog.muiReady()).toBe(true);
      expect(catalog.muiNames()).toHaveLength(2202);
      expect(catalog.glyph({ library: "mui", name: "Home", variant: "filled" })?.body).toStartWith("<path");
    } finally {
      if (previous === undefined) delete holder.__SLATE_ASSETS__;
      else holder.__SLATE_ASSETS__ = previous;
    }
  });

  test("resolves every theme, falling back when a variant is missing", async () => {
    const bytes = await Bun.file(MUI_DATA).bytes();
    const catalog = new IconCatalog({ fetch: async () => new Response(bytes) });
    await catalog.loadMui();

    const filled = catalog.glyph({ library: "mui", name: "Home", variant: "filled" });
    const outlined = catalog.glyph({ library: "mui", name: "Home", variant: "outlined" });
    expect(filled?.body).toStartWith("<path");
    expect(filled?.width).toBe(24);
    expect(outlined?.body).not.toBe(filled?.body);

    // YouTube only ships filled: asking for another theme still previews it.
    expect(catalog.glyph({ library: "mui", name: "YouTube", variant: "outlined" })).toEqual(
      catalog.glyph({ library: "mui", name: "YouTube", variant: "filled" }),
    );
    expect(catalog.glyph({ library: "mui", name: "Nope", variant: "filled" })).toBeNull();
  });

  test("a failed load keeps the error for the UI", async () => {
    const catalog = new IconCatalog({ fetch: async () => new Response("boom", { status: 500, statusText: "Server Error" }) });
    const revisions: number[] = [];
    catalog.onChange(() => revisions.push(catalog.revision));
    await catalog.loadMui();
    expect(catalog.muiReady()).toBe(false);
    expect(catalog.failure("mui")).toContain("500");
    expect(revisions).toHaveLength(1);

    catalog.clearFailure("mui");
    expect(catalog.failure("mui")).toBeNull();
  });

  test("failed loads are not retried automatically, but can be retried after clearing the failure", async () => {
    const calls: string[] = [];
    const catalog = new IconCatalog({
      fetch: async (input: string | URL | Request) => {
        calls.push(String(input));
        return new Response("boom", { status: 500, statusText: "Server Error" });
      },
    });
    await catalog.loadMui();
    expect(calls).toHaveLength(1);
    await catalog.loadMui();
    await catalog.loadMui();
    expect(calls).toHaveLength(1);

    await catalog.loadCollections();
    expect(calls).toHaveLength(2);
    await catalog.loadCollections();
    await catalog.loadCollections();
    expect(calls).toHaveLength(2);

    catalog.collectionNames("mdi");
    await catalog.loadCollection("mdi");
    await catalog.loadCollection("mdi");
    catalog.collectionNames("mdi");
    expect(calls).toHaveLength(3);
    expect(calls.filter((url) => url.includes("/collection?prefix=mdi"))).toHaveLength(1);

    catalog.search("home");
    await catalog.loadSearch("home");
    catalog.search("home");
    await catalog.loadSearch("home");
    expect(calls).toHaveLength(4);
    expect(calls.filter((url) => url.includes("/search"))).toHaveLength(1);

    catalog.clearFailure("mui");
    await catalog.loadMui();
    expect(calls.filter((url) => url.includes("mui"))).toHaveLength(2);
  });

  test("rejects data that is not an icon map", () => {
    expect(() => parseMuiData("{}")).toThrow(/not MUI icon data/);
    expect(parseMuiData('{"icons":{"Home":{"filled":"<path/>"}}}').icons.Home.filled).toBe("<path/>");
  });
});

describe("Iconify catalog", () => {
  test("loads collections sorted by name", async () => {
    const { fetch } = fakeFetch(ICONIFY_ROUTES);
    const catalog = new IconCatalog({ fetch, iconifyApi: "https://api.iconify.design" });
    await catalog.loadCollections();
    expect(catalog.collections().map((collection) => collection.prefix)).toEqual(["lucide", "mdi"]);
    expect(catalog.collections()[1]).toEqual({
      prefix: "mdi",
      name: "Material Design Icons",
      total: 3,
      category: undefined,
      palette: undefined,
      samples: ["home"],
    });
  });

  test("merges categories, uncategorized names and aliases, dropping hidden ones", async () => {
    const { fetch } = fakeFetch(ICONIFY_ROUTES);
    const catalog = new IconCatalog({ fetch });
    expect(catalog.collectionNames("mdi")).toBeNull();
    await catalog.loadCollection("mdi");
    expect(catalog.collectionNames("mdi")).toEqual(["arrow", "cart", "home", "house"]);
  });

  test("batches glyph loads and resolves aliases", async () => {
    const { fetch, calls } = fakeFetch(ICONIFY_ROUTES);
    const catalog = new IconCatalog({ fetch });
    await catalog.ensure([
      { library: "iconify", set: "mdi", name: "home" },
      { library: "iconify", set: "mdi", name: "house" },
      { library: "iconify", set: "mdi", name: "cart" },
    ]);
    const requests = calls.filter((url) => url.includes("mdi.json"));
    expect(requests).toHaveLength(1);
    expect(requests[0]).toContain("icons=cart,home,house");
    expect(catalog.glyph({ library: "iconify", set: "mdi", name: "home" })?.body).toBe('<path d="M1 1"/>');
    expect(catalog.glyph({ library: "iconify", set: "mdi", name: "house" })?.body).toBe('<path d="M1 1"/>');
    expect(catalog.glyph({ library: "iconify", set: "mdi", name: "cart" })?.body).toBe('<circle r="2"/>');

    // Already cached: no second request.
    await catalog.ensure([{ library: "iconify", set: "mdi", name: "home" }]);
    expect(calls.filter((url) => url.includes("mdi.json"))).toHaveLength(1);
  });

  test("searches and caches the result", async () => {
    const { fetch, calls } = fakeFetch(ICONIFY_ROUTES);
    const catalog = new IconCatalog({ fetch });
    expect(catalog.search("home", 8)).toBeNull();
    await catalog.loadSearch("home", 8);
    expect(catalog.search("home", 8)).toEqual(["mdi:home", "lucide:star"]);
    expect(calls.filter((url) => url.includes("/search")).length).toBe(1);
  });

  test("keeps an error per source and still bumps the revision", async () => {
    const catalog = new IconCatalog({ fetch: async () => new Response("nope", { status: 503, statusText: "Unavailable" }) });
    await catalog.loadCollections();
    expect(catalog.collections()).toEqual([]);
    expect(catalog.failure("iconify")).toContain("503");
  });
});

describe("markup safety", () => {
  test("keeps shape markup and drops anything that could run", () => {
    const body = sanitizeIconBody('<script>alert(1)</script><path d="M0 0" onclick="evil()"/><foreignObject><div/></foreignObject><use href="https://evil"/>');
    expect(body).not.toContain("script");
    expect(body).not.toContain("onclick");
    expect(body).not.toContain("foreignObject");
    expect(body).not.toContain("https://evil");
    expect(body).toContain('<path d="M0 0"/>');
    expect(body).toContain("<use");
    expect(sanitizeIconBody('<path d="M1"/><use href="#local"/>')).toBe('<path d="M1"/><use href="#local"/>');
  });
});
