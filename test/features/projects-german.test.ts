import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import type { ProjectHooks } from "../../src/features/projects/context.ts";
import { FRAMEWORKS } from "../../src/core/components/components.ts";
import { devices } from "../../src/core/design/devices.ts";
import { LOOKS } from "../../src/core/components/looks.ts";
import de from "../../messages/de.json";
import en from "../../messages/en.json";
import { getLocale, overwriteGetLocale } from "../../src/paraglide/runtime.js";
import { PROJECT_TEMPLATES } from "../../workspace/projects/templates.ts";

const page = globalThis as unknown as { document: Document; window: unknown; Event: unknown; Option: unknown };
function Option(text: string, value: string, _isDefault: boolean, isSelected: boolean): HTMLOptionElement {
  return Object.assign(document.createElement("option"), { textContent: text, value, selected: isSelected });
}
const setupPage = (): void => {
  const window = new Window();
  Object.assign(page, { document: window.document, window, Event: window.Event, Option });
};
setupPage();
const { createProjectsView } = await import("../../src/features/projects/projects.ts");
const { createGitView } = await import("../../src/features/versions/git-view.ts");
const { templateTexts } = await import("../../src/features/projects/template-texts.ts");

type Language = ReturnType<typeof getLocale>;
const usualLocale = getLocale;
const inLanguage = (language: Language): void => overwriteGetLocale(() => language);

const DATE = "2020-02-03T10:00:00.000Z";
const FILES = Array.from({ length: 8 }, (_, index) => ({ path: `file${index}.slate`, name: `file${index}.slate`, size: 20, modified: 0 }));
const CODE = { path: "/code/app", name: "app", connectedAt: DATE };
const PROJECTS = [
  { name: "demo", path: "/work/demo", files: FILES, codebase: { ...CODE, exists: true }, liveUrl: "http://localhost:3000" },
  { name: "bare", path: "/work/bare", files: [], codebase: null },
  { name: "moved", path: "/work/moved", files: [], codebase: { ...CODE, exists: false } },
  { name: "last", path: "/work/last", files: [], codebase: null },
];
const TEMPLATES = [...PROJECT_TEMPLATES, { id: "custom:mine", label: "Mine", description: "Your own template from .templates", category: "custom" }];

const ANSWERS: Record<string, unknown> = {
  "api/projects": { root: "/work", templates: TEMPLATES, projects: PROJECTS },
  "api/projects/demo/history": { entries: [{ hash: "aaa1111222", short: "aaa1111", subject: "note", author: "Test", date: DATE }] },
  "api/projects/demo/screens": { languages: ["de"], screens: [{ id: "a", name: "Start", module: "shop", file: "a.tsx", kind: "react" }] },
  "api/projects/demo/remote": { url: "https://git.test/a/b.git", suggested: null, branch: "trunk", autoPush: false, ahead: 0, behind: 0 },
  "api/projects/bare/remote": { url: null, suggested: null, branch: "trunk", autoPush: false, ahead: 0, behind: 0 },
  "api/fs/browse": { path: "/home", parent: "/", dirs: [".git", ...FILES.map(({ name }) => name), "x", "y"].map((name) => ({ name, path: name })), designs: 2 },
};
const request = (async (input: RequestInfo | URL) => {
  const path = String(input).split("?")[0];
  const answer = ANSWERS[path] ?? (path.endsWith("/history") ? { entries: [] } : undefined);
  return answer ? Response.json(answer) : new Response("{}", { status: 404 });
}) as typeof fetch;

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 15));

/** What somebody reads or hears in the page, without numbers and signs. */
function wordsOf(root: ParentNode): Set<string> {
  const found = new Set<string>();
  const add = (text: string | null): void => {
    if (text && /\p{L}{2}/u.test(text)) found.add(text.trim());
  };
  for (const element of root.querySelectorAll("*")) {
    for (const child of element.childNodes) if (child.nodeType === 3) add(child.textContent);
    for (const name of ["aria-label", "title", "placeholder", "label"]) add(element.getAttribute(name));
    add((element as HTMLInputElement).placeholder ?? null);
  }
  return found;
}

const click = (selector: string): void => document.querySelectorAll<HTMLElement>(selector).forEach((element) => element.click());

async function panel(language: Language, over: Partial<ProjectHooks> = {}) {
  setupPage();
  inLanguage(language);
  const container = document.body.appendChild(document.createElement("div"));
  const git = createGitView({ toast: () => {}, pulled: () => {} }, request);
  const view = createProjectsView(
    container,
    {
      openFile: () => {},
      active: () => ({ project: "demo", path: "file0.slate" }),
      toast: () => {},
      looseDesign: () => ({ name: "loose", text: "" }),
      code: { options: () => ({ lang: "de", width: 390, height: 844 }), device: () => "custom", change: () => {} },
      compareVersion: () => {},
      openLive: () => {},
      gitRow: git.row,
      ...over,
    },
    { request },
  );
  await view.reload();
  return view;
}

const PROJECT_DATA = ["demo", "bare", "moved", "last", "/work", "/code/app", "http://localhost:3000", "file0", "note", "aaa1111", "shop", "Start", "a.tsx"];
const SAME = new Set([
  ...Object.entries(en)
    .filter(([key, text]) => (de as Record<string, unknown>)[key] === text)
    .map(([, text]) => text),
  ...[...LOOKS, ...FRAMEWORKS].map(({ label }) => label),
  ...FILES.flatMap(({ path }, index) => [path, `file${index}`, `/work/demo/${path} · 20 B`]),
  ...devices().map(({ label, w, h }) => `${label}, ${w} × ${h}`),
  ...PROJECTS.map(({ path }) => path),
  ...PROJECT_DATA,
  new Date(DATE).toLocaleDateString(),
  "Git",
  "Mine",
  "git.test/a/b",
  "https://github.com/owner/repo.git",
]);

/** Texts that are the same in both languages although nothing says they should be. */
async function leftOver(show: (language: Language) => Promise<void>): Promise<string[]> {
  const shown = async (language: Language): Promise<Set<string>> => {
    await show(language);
    await settle();
    return wordsOf(document.body);
  };
  const english = await shown("en");
  const german = await shown("de");
  expect(german.size).toBeGreaterThan(10);
  return [...german].filter((text) => english.has(text) && !SAME.has(text));
}

describe("the projects in German", () => {
  beforeEach(setupPage);
  afterEach(() => overwriteGetLocale(usualLocale));

  test("no English is left in the panel, its settings, versions and screens from code", async () => {
    const left = await leftOver(async (language) => {
      await panel(language);
      click(".history-toggle");
      click(".code-toggle");
      await settle();
    });
    expect(left).toEqual([]);
    const text = document.body.textContent;
    for (const part of ["Neues Projekt", "Alle 8 anzeigen", "Codebasis", "Bildschirme im Code", "Nur auf diesem Computer", "Einstellungen"])
      expect(text).toContain(part);
  });

  test("no English is left in the menus", async () => {
    for (const row of [".project-head", ".project-file-row"]) {
      const left = await leftOver(async (language) => {
        await panel(language);
        document.querySelector<HTMLElement>(`${row} .project-more`)!.click();
      });
      expect(left).toEqual([]);
      expect(document.querySelector(".menu")!.textContent).toContain("Umbenennen…");
    }
  });

  test("no English is left in the wizard, wherever the project comes from", async () => {
    for (const mode of ["new", "files", "git", "folder", "codebase"] as const) {
      const left = await leftOver(async (language) => {
        const view = await panel(language);
        document.body.firstElementChild!.remove();
        view.openWizard(mode);
      });
      expect([mode, left]).toEqual([mode, []]);
      expect(document.querySelector("dialog.wizard")!.textContent).toContain("Projektname");
    }
  });

  test("every built-in template has a German name, and in English the one of the server", () => {
    for (const template of PROJECT_TEMPLATES) {
      inLanguage("en");
      expect(templateTexts(template)).toEqual({ label: template.label, description: template.description });
      inLanguage("de");
      expect(templateTexts(template).description).not.toBe(template.description);
    }
  });
});
