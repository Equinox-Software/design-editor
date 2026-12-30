import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { IconCatalog, type IconCatalogOptions } from "../../src/core/icons/icons.ts";
import { MUI_SET, MUI_VARIANTS, muiIcon, muiNameOf, muiNames } from "../../src/core/icons/mui-icons.ts";
import { glyphOf, parseIconSet, sanitizeIconBody, type IconSetData } from "../../src/core/icons/icon-set.ts";
import { iconKey, iconLabel, iconName, parseIconRef } from "../../src/core/icons/icon-ref.ts";

const MATERIAL_ICONS = join(import.meta.dir, "../..", "data", "icons-ic.json.gz");
const materialIcons = parseIconSet(new TextDecoder().decode(Bun.gunzipSync(await Bun.file(MATERIAL_ICONS).bytes())));

type Route = [string, unknown];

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
  test("keys, names and labels use the MUI name where there is one", () => {
    const home = { set: "ic", name: "outline-home" };
    expect(iconKey(home)).toBe("ic:outline-home");
    expect(iconName(home)).toBe("Home");
    expect(iconLabel(home)).toBe("Home · MUI outlined");
    expect(iconName({ set: "mdi", name: "home" })).toBe("mdi:home");
    expect(iconLabel({ set: "ic", name: "baseline-paypal" })).toBe("ic:baseline-paypal");
  });

  test("parses the forms the format, agent and inspector accept", () => {
    expect(parseIconRef("mui Home outlined")).toEqual({ set: "ic", name: "outline-home" });
    expect(parseIconRef("mui PlayArrow")).toEqual({ set: "ic", name: "baseline-play-arrow" });
    expect(parseIconRef("iconify mdi home")).toEqual({ set: "mdi", name: "home" });
    expect(parseIconRef("mdi:home")).toEqual({ set: "mdi", name: "home" });
    expect(parseIconRef("Home")).toEqual({ set: "ic", name: "baseline-home" });
    expect(parseIconRef("   ")).toBeNull();
  });
});

describe("MUI names", () => {
  const names = Object.keys(materialIcons.icons).concat(Object.keys(materialIcons.aliases ?? {}));

  test("lists what @mui/icons-material exports", () => {
    const all = muiNames(names);
    expect(all).toHaveLength(2202);
    for (const name of ["Abc", "Crop169", "EightKPlus", "GitHub", "Grid3x3", "Home", "PlayArrow", "WhatsApp"]) expect(all).toContain(name);
  });

  test("every name in every style leads to an existing icon and back", () => {
    const known = new Set(names);
    for (const name of muiNames(names)) {
      for (const variant of MUI_VARIANTS) {
        const ref = muiIcon(name, variant);
        if (ref.set !== MUI_SET) continue;
        expect(known.has(ref.name)).toBe(true);
        const back = muiNameOf(ref);
        if (back) expect(muiIcon(back.name, back.variant)).toEqual(ref);
      }
    }
  });

  test("uses the embedded catalog in a single-file build without fetching", async () => {
    const bytes = new Uint8Array(await Bun.file(MATERIAL_ICONS).arrayBuffer());
    const holder = globalThis as unknown as { __SLATE_ASSETS__?: { muiIconsGzipBase64?: string } };
    const previous = holder.__SLATE_ASSETS__;
    holder.__SLATE_ASSETS__ = { muiIconsGzipBase64: Buffer.from(bytes).toString("base64") };
    try {
      const { fetch, calls } = fakeFetch([]);
      const catalog = new IconCatalog({ fetch });
      await catalog.loadCollection(MUI_SET);
      expect(calls).toEqual([]);
      expect(catalog.muiNames()).toHaveLength(2202);
      expect(catalog.glyph(muiIcon("Home"))?.body).toStartWith("<path");
    } finally {
      if (previous === undefined) delete holder.__SLATE_ASSETS__;
      else holder.__SLATE_ASSETS__ = previous;
    }
  });

  test("brand and newer icons come from other sets", () => {
    expect(muiIcon("GitHub", "outlined")).toEqual({ set: "mdi", name: "github" });
    expect(muiIcon("EditSquare", "outlined")).toEqual({ set: "material-symbols", name: "edit-square-outline" });
    expect(muiIcon("constructor")).toEqual({ set: "ic", name: "baseline-constructor" });
  });
});

describe("bundled set", () => {
  test("loads once, without asking the API", async () => {
    const bytes = await Bun.file(MATERIAL_ICONS).bytes();
    const { fetch, calls } = fakeFetch([["icons-ic.json.gz", () => new Response(bytes)]]);
    const catalog = new IconCatalog({ fetch, bundled: { ic: "icons-ic.json.gz" } });
    const home = muiIcon("Home");
    expect(catalog.glyph(home)).toBeNull();
    await Promise.all([catalog.ensure([home]), catalog.loadCollection("ic"), catalog.ensure([muiIcon("Star", "twoTone")])]);
    expect(calls).toEqual(["icons-ic.json.gz"]);
    expect(catalog.glyph(home)).toMatchObject({ width: 24, height: 24 });
    expect(catalog.glyph(home)?.body).toStartWith("<path");
    expect(catalog.glyph(muiIcon("Home", "outlined"))?.body).not.toBe(catalog.glyph(home)?.body);
    expect(catalog.glyph(muiIcon("Nope"))).toBeNull();
    expect(catalog.collectionNames("ic")).toContain("sharp-home");
  });

  test("a failed load keeps the error for the UI", async () => {
    const catalog = new IconCatalog({ fetch: async () => new Response("boom", { status: 500, statusText: "Server Error" }) });
    const revisions: number[] = [];
    catalog.onChange(() => revisions.push(catalog.revision));
    await catalog.loadCollection("ic");
    expect(catalog.failure("ic")).toContain("500");
    expect(revisions).toHaveLength(1);
    catalog.clearFailure("ic");
    expect(catalog.failure("ic")).toBeNull();
  });

  test("failed loads are not retried automatically, but can be retried after clearing the failure", async () => {
    const calls: string[] = [];
    const catalog = new IconCatalog({
      fetch: async (input: string | URL | Request) => {
        calls.push(String(input));
        return new Response("boom", { status: 500, statusText: "Server Error" });
      },
    });
    await catalog.loadCollection("ic");
    expect(calls).toHaveLength(1);
    await catalog.loadCollection("ic");
    await catalog.loadCollection("ic");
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

    catalog.clearFailure("ic");
    await catalog.loadCollection("ic");
    expect(calls.filter((url) => url.includes("icons-ic"))).toHaveLength(2);
  });

  test("rejects data that is not an icon set", () => {
    expect(() => parseIconSet("{}")).toThrow(/not an Iconify icon set/);
    expect(() => parseIconSet("null")).toThrow(/not an Iconify icon set/);
  });
});

describe("aliases", () => {
  const set: IconSetData = {
    prefix: "demo",
    width: 24,
    height: 16,
    icons: { arrow: { body: '<path d="M0 0"/>' }, offset: { body: '<path d="M9 9"/>', left: 8, top: 4 } },
    aliases: {
      back: { parent: "arrow", hFlip: true },
      forth: { parent: "back", hFlip: true },
      down: { parent: "arrow", rotate: 1 },
      loop: { parent: "loop" },
    },
  };

  test("apply their flips and turns", () => {
    expect(glyphOf(set, "back")?.body).toBe('<g transform="translate(24 0) scale(-1 1)"><path d="M0 0"/></g>');
    expect(glyphOf(set, "forth")?.body).toBe('<path d="M0 0"/>');
    expect(glyphOf(set, "down")).toEqual({ body: '<g transform="translate(16 0) rotate(90)"><path d="M0 0"/></g>', width: 16, height: 24 });
  });

  test("move offset icons to the origin and survive broken data", () => {
    expect(glyphOf(set, "offset")?.body).toBe('<g transform="translate(-8 -4)"><path d="M9 9"/></g>');
    expect(glyphOf(set, "loop")).toBeNull();
    expect(glyphOf(set, "missing")).toBeNull();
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
      { set: "mdi", name: "home" },
      { set: "mdi", name: "house" },
      { set: "mdi", name: "cart" },
    ]);
    const requests = calls.filter((url) => url.includes("mdi.json"));
    expect(requests).toHaveLength(1);
    expect(requests[0]).toContain("icons=cart,home,house");
    expect(catalog.glyph({ set: "mdi", name: "home" })?.body).toBe('<path d="M1 1"/>');
    expect(catalog.glyph({ set: "mdi", name: "house" })?.body).toBe('<path d="M1 1"/>');
    expect(catalog.glyph({ set: "mdi", name: "cart" })?.body).toBe('<circle r="2"/>');

    // Already cached: no second request.
    await catalog.ensure([{ set: "mdi", name: "home" }]);
    expect(calls.filter((url) => url.includes("mdi.json"))).toHaveLength(1);
  });

  test("searches and caches the result", async () => {
    const { fetch, calls } = fakeFetch(ICONIFY_ROUTES);
    const catalog = new IconCatalog({ fetch });
    expect(catalog.search("home", 8)).toBeNull();
    await catalog.loadSearch("home", 8);
    expect(catalog.search("home", 8)).toEqual(["mdi:home", "lucide:star"]);
    expect(calls.filter((url) => url.includes("/search"))).toHaveLength(1);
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
