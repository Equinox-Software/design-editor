import { beforeEach, describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { createSetup } from "../../src/features/setup/setup.ts";
import type { ToolId, ToolInfo } from "../../src/shared/tools.ts";

const window = new Window();
Object.assign(globalThis, { document: window.document, window, Event: window.Event });
const page = window.document as unknown as Document;

beforeEach(() => page.body.replaceChildren());

/** A server whose installations end at once, failing for the given programs. */
function server(missing: ToolId[], failing: ToolId[] = [], offer: string | null = "Downloads it") {
  const left = new Set(missing);
  const asked: ToolId[] = [];
  const errors: Partial<Record<ToolId, string>> = {};
  const request = (async (_url: string, init?: RequestInit) => {
    if (init?.method === "POST") {
      const { tool } = JSON.parse(String(init.body)) as { tool: ToolId };
      asked.push(tool);
      if (failing.includes(tool)) errors[tool] = "no network.";
      else left.delete(tool);
    }
    const tools = (["git", "latex"] as const).map((id): ToolInfo => ({
      id,
      state: left.has(id) ? "missing" : "ready",
      offer,
      byHand: "Get it yourself.",
      error: errors[id],
    }));
    return Response.json({ tools });
  }) as unknown as typeof fetch;
  return { asked, setup: createSetup({ request, pollMs: 1 }) };
}

const dialog = async (): Promise<HTMLDialogElement> => {
  await Bun.sleep(5);
  return page.querySelector("dialog")!;
};
const press = async (label: string): Promise<void> => {
  [...page.querySelectorAll("button")].find((button) => (button.textContent || button.getAttribute("aria-label")) === label)!.click();
  await Bun.sleep(10);
};

describe("offering missing programs", () => {
  test("asks for nothing when everything is there or nobody can tell", async () => {
    expect(await server([]).setup.offer(["git", "latex"], "Set up")).toBe(true);
    const offline = createSetup({ request: (async () => new Response("<html>")) as unknown as typeof fetch });
    expect(await offline.offer(["git"], "Set up")).toBeNull();
    expect(page.querySelector("dialog")).toBeNull();
  });

  test("installs nothing without permission", async () => {
    const { setup, asked } = server(["git", "latex"]);
    const answer = setup.offer(["git", "latex"], "Set up");
    expect((await dialog()).querySelectorAll("li")).toHaveLength(2);
    await press("Close");
    expect(await answer).toBe(false);
    expect(asked).toEqual([]);
  });

  test("installs only what is ticked", async () => {
    const { setup, asked } = server(["git", "latex"]);
    void setup.offer(["git", "latex"], "Set up");
    const git = (await dialog()).querySelector("input")!;
    git.checked = false;
    git.dispatchEvent(new window.Event("change", { bubbles: true }) as unknown as Event);
    await press("Install");
    expect(asked).toEqual(["latex"]);
  });

  test("says when it is installed", async () => {
    const { setup } = server(["latex"]);
    const answer = setup.offer(["latex"], "Set up");
    await dialog();
    await press("Install");
    expect(page.querySelector(".setup-status")!.textContent).toBe("Installed");
    await press("Close");
    expect(await answer).toBe(true);
  });

  test("says why it failed and how to go on", async () => {
    const { setup, asked } = server(["latex"], ["latex"]);
    void setup.offer(["latex"], "Set up");
    await dialog();
    await press("Install");
    expect(page.querySelector(".setup-status")!.textContent).toBe("Could not install it: no network. Get it yourself.");
    await press("Try again");
    expect(asked).toEqual(["latex", "latex"]);
  });

  test("only explains what it cannot install itself", async () => {
    void server(["git"], [], null).setup.offer(["git"], "Set up");
    const box = await dialog();
    expect(box.textContent).toContain("Get it yourself.");
    expect(box.querySelector(".btn-primary")).toBeNull();
  });
});
