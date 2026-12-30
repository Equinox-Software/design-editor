import { describe, expect, test } from "bun:test";
import { createRouter, onlyLocal, onlyOwnWrites } from "../../server/router.ts";

const request = (method: string, path: string, headers: Record<string, string> = {}): Request => new Request(`http://localhost${path}`, { method, headers });

describe("router", () => {
  const route = createRouter<{ greeting: string }>(
    {
      "GET /things/:name": ({ greeting, params, query }) => ({ text: `${greeting} ${params.name}${query.get("end") ?? ""}` }),
      "DELETE /things/:name": () => new Response("gone"),
      "* /things/:name/state": ({ request: { method } }) => ({ method }),
      "POST /things": () => {
        throw new RangeError("too many");
      },
    },
    {
      refuse: onlyOwnWrites,
      explain: (error) => (error instanceof RangeError ? { status: 409, details: { most: 3 } } : null),
      headers: { "cache-control": "no-store" },
    },
  );
  const ask = (method: string, path: string, headers?: Record<string, string>): Promise<Response | null> =>
    route(request(method, path, headers), { greeting: "Hello" });

  test("gives a route its words, its query and the context", async () => {
    const response = await ask("GET", "/things/big%20cat?end=!");
    expect(await response!.json()).toEqual({ text: "Hello big cat!" });
    expect(response!.headers.get("cache-control")).toBe("no-store");
  });

  test("leaves other paths alone and refuses other methods", async () => {
    expect(await ask("GET", "/elsewhere")).toBeNull();
    expect(await ask("GET", "/things/cat/")).toBeNull();
    expect((await ask("PUT", "/things/cat"))!.status).toBe(404);
  });

  test("takes responses as they are, and * for any method", async () => {
    expect(await (await ask("DELETE", "/things/cat"))!.text()).toBe("gone");
    expect(await (await ask("PATCH", "/things/cat/state"))!.json()).toEqual({ method: "PATCH" });
  });

  test("turns errors into answers", async () => {
    const response = await ask("POST", "/things");
    expect(response!.status).toBe(409);
    expect(await response!.json()).toEqual({ error: "too many", most: 3 });
    expect((await ask("GET", "/things/%zz"))!.status).toBe(400);
  });

  test("only lets the own page write", async () => {
    expect((await ask("DELETE", "/things/cat", { origin: "https://elsewhere.example" }))!.status).toBe(403);
    expect((await ask("GET", "/things/cat", { origin: "https://elsewhere.example" }))!.status).toBe(200);
  });

  test("answers for paths it owns, and only this machine where that is asked for", async () => {
    const local = createRouter<{ address: string | null }>(
      { "GET /own": () => ({ ok: true }) },
      { owns: /^\/own/, refuse: onlyLocal("This can only be used") },
    );
    expect((await local(request("GET", "/own/unknown"), { address: "127.0.0.1" }))!.status).toBe(404);
    const refused = await local(request("GET", "/own/unknown"), { address: "192.168.0.7" });
    expect(refused!.status).toBe(403);
    expect(await refused!.json()).toEqual({ error: "This can only be used from the machine the editor runs on" });
  });
});
