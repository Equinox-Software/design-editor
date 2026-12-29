import { describe, expect, test } from "bun:test";
import { buildServerNetworkInfo, isShareHostname, parseServerOptions, preferredShareUrl, type ServerNetworkInfo } from "../../src/shared/network.ts";

describe("server options", () => {
  test("defaults to localhost and reads HOST and PORT", () => {
    expect(parseServerOptions([], {})).toEqual({ hostname: "localhost", port: null, help: false });
    expect(parseServerOptions([], { HOST: "0.0.0.0", PORT: "4321" })).toEqual({ hostname: "0.0.0.0", port: 4321, help: false });
  });

  test("parses --host, --lan and --port in their common forms", () => {
    expect(parseServerOptions(["--host"], {})).toMatchObject({ hostname: "0.0.0.0" });
    expect(parseServerOptions(["--host", "192.168.1.20"], {})).toMatchObject({ hostname: "192.168.1.20" });
    expect(parseServerOptions(["--host=10.0.0.4"], {})).toMatchObject({ hostname: "10.0.0.4" });
    expect(parseServerOptions(["--lan"], {})).toMatchObject({ hostname: "0.0.0.0" });
    expect(parseServerOptions(["--host", "--port", "8080"], {})).toMatchObject({ hostname: "0.0.0.0", port: 8080 });
    expect(parseServerOptions(["--port=3000", "--help"], {})).toMatchObject({ port: 3000, help: true });
  });

  test("rejects bad port values", () => {
    expect(() => parseServerOptions(["--port", "nope"], {})).toThrow(/invalid port/);
    expect(() => parseServerOptions(["--port"], {})).toThrow(/--port needs/);
    expect(() => parseServerOptions([], { PORT: "-1" })).toThrow(/invalid port/);
  });

  test("recognizes which hostnames are shared", () => {
    expect(isShareHostname("localhost")).toBe(false);
    expect(isShareHostname("127.0.0.1")).toBe(false);
    expect(isShareHostname("::1")).toBe(false);
    expect(isShareHostname("0.0.0.0")).toBe(true);
    expect(isShareHostname("::")).toBe(true);
    expect(isShareHostname("192.168.1.20")).toBe(true);
  });
});

describe("server network URLs", () => {
  test("localhost binds stay local", () => {
    expect(buildServerNetworkInfo("localhost", 5173, ["192.168.1.20"])).toEqual({
      localUrl: "http://localhost:5173/",
      networkUrls: [],
      shared: false,
    });
    expect(buildServerNetworkInfo("127.0.0.1", 5173, ["192.168.1.20"]).networkUrls).toEqual([]);
  });

  test("wildcard binds list LAN IPv4 addresses and land on localhost", () => {
    const info = buildServerNetworkInfo("0.0.0.0", 5173, ["127.0.0.1", "192.168.1.20", "192.168.1.20", "10.0.0.8", "::1"]);
    expect(info).toEqual({
      localUrl: "http://localhost:5173/",
      networkUrls: ["http://192.168.1.20:5173/", "http://10.0.0.8:5173/"],
      shared: true,
    });
  });

  test("a specific LAN address is both local and the network URL", () => {
    expect(buildServerNetworkInfo("192.168.1.20", 5173, [])).toEqual({
      localUrl: "http://192.168.1.20:5173/",
      networkUrls: ["http://192.168.1.20:5173/"],
      shared: true,
    });
  });

  test("IPv6 loopback is bracketed in URLs", () => {
    expect(buildServerNetworkInfo("::1", 5173, [])).toEqual({
      localUrl: "http://[::1]:5173/",
      networkUrls: [],
      shared: false,
    });
  });
});

describe("share links", () => {
  const info: ServerNetworkInfo = {
    localUrl: "http://localhost:5173/",
    networkUrls: ["http://192.168.1.20:5173/"],
    shared: true,
  };

  test("localhost links switch to the first network address, keeping path and hash", () => {
    expect(preferredShareUrl("http://localhost:5173/?view=review#design=abc", info)).toBe("http://192.168.1.20:5173/?view=review#design=abc");
    expect(preferredShareUrl("http://127.0.0.1:5173/editor/", info)).toBe("http://192.168.1.20:5173/editor/");
    expect(preferredShareUrl("http://[::1]:5173/", info)).toBe("http://192.168.1.20:5173/");
  });

  test("public, already-networked and unshared links stay as they are", () => {
    expect(preferredShareUrl("https://slate.example.com/design?view=review", info)).toBe("https://slate.example.com/design?view=review");
    expect(preferredShareUrl("http://192.168.1.50:5173/", info)).toBe("http://192.168.1.50:5173/");
    expect(preferredShareUrl("http://localhost:5173/", { ...info, networkUrls: [], shared: false })).toBe("http://localhost:5173/");
    expect(preferredShareUrl("http://localhost:5173/", null)).toBe("http://localhost:5173/");
  });
});
