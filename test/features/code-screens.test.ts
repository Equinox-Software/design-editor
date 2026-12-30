import { beforeEach, describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import type { CodeScreen, ProjectInfo } from "../../src/api/projects.ts";
import type { ProjectHooks, ProjectsContext } from "../../src/features/projects/context.ts";

const window = new Window();
/** The constructor happy-dom does not have. */
function Option(text: string, value: string, _isDefault: boolean, isSelected: boolean): HTMLOptionElement {
  return Object.assign(document.createElement("option"), { textContent: text, value, selected: isSelected });
}
Object.assign(globalThis, { window, document: window.document, Option });
const { createCodeScreenList } = await import("../../src/features/projects/code-screens.ts");

const screen = (module: string, name: string): CodeScreen => ({ id: `${module}/${name}`, name, module, kind: "react", file: `${module}/${name}.tsx` });
const SCREENS = [screen("shop", "Cart"), screen("shop", "Checkout"), screen("admin", "Users")];
const PROJECT: ProjectInfo = {
  name: "demo",
  path: "/workspace/demo",
  files: [
    { path: "screens.slate", name: "screens.slate", size: 1, modified: 0 },
    { path: "screens-2.slate", name: "screens-2.slate", size: 1, modified: 0 },
  ],
};

let holder: HTMLElement;
let calls: string[];
let drawn: Array<{ ids: string[] }>;
let opened: Array<[path: string, mode: string]>;
let toasts: string[];
let lang: string;
let answer: (url: string) => Response;

const settle = async (): Promise<void> => {
  for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
  await Bun.sleep(0);
};
const all = <T extends HTMLElement = HTMLElement>(selector: string): T[] => [...holder.querySelectorAll<T>(selector)];
const buttonOf = (label: string): HTMLButtonElement =>
  all<HTMLButtonElement>("button").find((button) => [button.textContent, button.getAttribute("aria-label"), button.title].includes(label))!;
const change = (input: HTMLInputElement | HTMLSelectElement, type = "change"): void => void input.dispatchEvent(new window.Event(type));

async function show(): Promise<void> {
  const request = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push(`${init?.method ?? "GET"} ${String(input)}`);
    if (init?.method !== "POST") return answer(String(input));
    drawn.push(JSON.parse(String(init.body)));
    return answer(String(input));
  }) as typeof fetch;
  const hooks = {
    toast: (message: string) => void toasts.push(message),
    openCode: (_project: string, path: string, _result: unknown, mode: string) => void opened.push([path, mode]),
  } as unknown as ProjectHooks;
  const list = createCodeScreenList({ request, hooks } as ProjectsContext, {
    options: () => ({ lang, width: 390, height: 844 }),
    device: () => "custom",
    change: (next) => void (lang = next.lang ?? lang),
  });
  list.unfold(PROJECT.name);
  list.fill(holder, PROJECT);
  await settle();
}

beforeEach(() => {
  holder = document.createElement("div");
  [calls, drawn, opened, toasts, lang] = [[], [], [], [], "en"];
  answer = () => Response.json({ screens: SCREENS, languages: ["de"], design: "", failed: [] });
});

describe("screens found in code", () => {
  test("stand by module, with their number at the title", async () => {
    await show();
    expect(all(".code-toggle small")[0].textContent).toBe("3");
    expect(all("summary").map((head) => head.textContent)).toEqual(["shop2", "admin1"]);
    expect(calls).toEqual(["GET api/projects/demo/screens?lang=en"]);
  });

  test("are read once, however often the list is folded", async () => {
    await show();
    all(".code-toggle")[0].click();
    expect(all(".code-list")).toEqual([]);
    all(".code-toggle")[0].click();
    await settle();
    expect(all(".code-list")).toHaveLength(1);
    expect(calls).toHaveLength(1);
  });

  test("are narrowed by module and name", async () => {
    await show();
    const filter = all<HTMLInputElement>(".code-filter")[0];
    filter.value = "SHOP ca";
    change(filter, "input");
    expect(all(".code-screen span").map((name) => name.textContent)).toContain("Cart");
    expect(all(".code-module")).toHaveLength(1);
    filter.value = "nowhere";
    change(filter, "input");
    expect(all(".code-list")[0].textContent).toBe("No screen has this name.");
  });

  test("all are opened when none is chosen, under a name that is free", async () => {
    await show();
    buttonOf("Open all 3").click();
    await settle();
    expect(drawn[0]).toMatchObject({ ids: SCREENS.map(({ id }) => id), lang: "en", width: 390, height: 844 });
    expect(opened).toEqual([["screens-3.slate", "open"]]);
  });

  test("a module is chosen at once, and shows when only a part of it is", async () => {
    await show();
    const [shop, cart] = all<HTMLInputElement>(".code-module:first-child input");
    shop.checked = true;
    change(shop);
    buttonOf("Add to canvas").click();
    await settle();
    expect(drawn[0].ids).toEqual(["shop/Cart", "shop/Checkout"]);
    expect(opened).toEqual([["screens-3.slate", "add"]]);
    cart.checked = false;
    change(cart);
    expect([shop.checked, shop.indeterminate]).toEqual([false, true]);
    buttonOf("Choose none").click();
    expect(all<HTMLInputElement>("input:checked")).toEqual([]);
    expect(buttonOf("Open all 3")).toBeDefined();
  });

  test("another language reads the texts again", async () => {
    await show();
    const languages = all<HTMLSelectElement>("select")[0];
    expect([...languages.options].map(({ value }) => value)).toEqual(["de", "en"]);
    languages.value = "de";
    change(languages);
    await settle();
    expect(calls.at(-1)).toBe("GET api/projects/demo/screens?lang=de");
  });
});

describe("when the code cannot be read", () => {
  test("the reason is shown and a second try looks afresh", async () => {
    answer = () => Response.json({ error: "The folder is gone" }, { status: 404 });
    await show();
    expect(holder.textContent).toContain("The folder is gone");
    expect(calls).toHaveLength(1);
    answer = () => Response.json({ screens: SCREENS, languages: [] });
    buttonOf("Try again").click();
    await settle();
    expect(calls.at(-1)).toBe("GET api/projects/demo/screens?lang=en&fresh=1");
    expect(all(".code-module")).toHaveLength(2);
  });

  test("a failed drawing is told and leaves the buttons usable", async () => {
    await show();
    answer = () => Response.json({ error: "Out of paint" }, { status: 500 });
    buttonOf("Open all 3").click();
    expect(buttonOf("Open all 3").disabled).toBe(true);
    await settle();
    expect(toasts).toEqual(["Could not draw the screens: Out of paint"]);
    expect(opened).toEqual([]);
    expect(buttonOf("Open all 3").disabled).toBe(false);
  });

  test("a codebase without screens says what is read", async () => {
    answer = () => Response.json({ screens: [], languages: [] });
    await show();
    expect(holder.textContent).toContain("No screens found");
    expect(buttonOf("Look again")).toBeDefined();
  });
});
