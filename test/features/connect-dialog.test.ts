import { afterEach, beforeEach, expect, test } from "bun:test";
import { Window } from "happy-dom";

let window: Window;
let answers: Record<string, () => Response>;
let asked: string[];
const realFetch = globalThis.fetch;

beforeEach(() => {
  window = new Window({ url: "http://localhost/" });
  const names = ["HTMLElement", "HTMLInputElement", "HTMLDialogElement", "Event"] as const;
  Object.assign(globalThis, { window, document: window.document, ...Object.fromEntries(names.map((name) => [name, window[name]])) });
  asked = [];
  answers = {
    "/api/atlassian/site": () => Response.json({ site: "shop.atlassian.net" }),
    "/api/atlassian": () =>
      Response.json({ connected: true, site: "shop.atlassian.net", email: "ann@example.com", name: "Ann", jira: true, confluence: false }),
    "/api/atlassian/search": () => Response.json({ results: [{ source: "SHOP-1", kind: "epic", title: "Checkout", detail: "SHOP-1" }] }),
  };
  globalThis.fetch = (async (path: string) => {
    asked.push(String(path));
    const { pathname } = new URL(String(path), "http://localhost/");
    return answers[pathname]();
  }) as unknown as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  window.close();
});

const refuse = (trouble: string) => () => Response.json({ error: "No", trouble }, { status: 400 });
const settle = (ms = 5): Promise<void> => new Promise((done) => setTimeout(done, ms));
const field = (index = 0): HTMLInputElement => document.querySelectorAll<HTMLInputElement>(".connect input")[index];
const step = (): string => document.querySelector('.connect [aria-current="step"]')!.textContent!;
const submit = async (): Promise<void> => {
  document.querySelector(".connect form")!.dispatchEvent(new window.Event("submit", { cancelable: true }) as unknown as Event);
  await settle();
};

const open = async (): Promise<string[]> => {
  const { openConnectDialog } = await import("../../src/features/tracking/connect-dialog.ts");
  const tracked: string[] = [];
  openConnectDialog({
    known: null,
    project: "shop",
    sources: () => tracked,
    nameOf: (source) => source,
    setSources: async (sources) => void tracked.splice(0, tracked.length, ...sources),
    connected: () => {},
  });
  return tracked;
};

test("leads from the site to what is tracked", async () => {
  const tracked = await open();
  expect(step()).toStartWith("1");
  field().value = "https://shop.atlassian.net/jira";
  await submit();
  expect(step()).toStartWith("2");
  field(0).value = "ann@example.com";
  field(1).value = "token";
  await submit();
  expect(step()).toStartWith("3");
  expect(document.querySelectorAll(".connect-product.on")).toHaveLength(1);

  field().value = "check";
  field().dispatchEvent(new window.Event("input") as unknown as Event);
  await settle(260);
  field().dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter" }) as unknown as Event);
  await settle();
  expect(tracked).toEqual(["SHOP-1"]);
  expect(document.querySelector(".connect-chosen")!.textContent).toContain("SHOP-1");
  await submit();
  expect(document.querySelector<HTMLDialogElement>(".connect")?.open ?? false).toBe(false);
});

test("stays on the step that needs a correction", async () => {
  await open();
  answers["/api/atlassian/site"] = refuse("site");
  field().value = "shoop";
  await submit();
  expect(step()).toStartWith("1");
  expect(field().getAttribute("aria-invalid")).toBe("true");

  answers["/api/atlassian/site"] = () => Response.json({ site: "shop.atlassian.net" });
  await submit();
  answers["/api/atlassian"] = refuse("signIn");
  field(0).value = "ann@example.com";
  field(1).value = "old";
  await submit();
  expect(step()).toStartWith("2");
  expect(field(1).getAttribute("aria-invalid")).toBe("true");
  answers["/api/atlassian"] = refuse("site");
  await submit();
  expect(step()).toStartWith("1");
});
