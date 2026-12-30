// Pulsing layout placeholders for views whose content loads asynchronously.
// Each kind mirrors the shape of the real content so the layout does not jump.

import { m } from "../paraglide/messages.js";

export type SkeletonKind =
  | "projects"
  | "history"
  | "folders"
  | "code-screens"
  | "diff"
  | "docs"
  | "docs-nav"
  | "icons"
  | "icon-sets"
  | "versions"
  | "changes"
  | "requirements"
  | "web-page";

function make(tag: string, className?: string): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function block(width?: number | string, height?: number | string, extra = "rounded-sm"): HTMLElement {
  const node = make("div", `relative overflow-hidden bg-base-content/16 flex-none animate-loading skeleton${extra ? ` ${extra}` : ""}`);
  node.setAttribute("aria-hidden", "true");
  if (width !== undefined) node.style.width = typeof width === "number" ? `${width}px` : width;
  if (height !== undefined) node.style.height = typeof height === "number" ? `${height}px` : height;
  return node;
}

function row(children: HTMLElement[], className = "flex items-center gap-2 min-w-0"): HTMLElement {
  const node = make("div", className);
  node.setAttribute("aria-hidden", "true");
  node.append(...children);
  return node;
}

function wrapper(kind: SkeletonKind, label: string, className = ""): HTMLElement {
  const root = make("div", `relative min-w-0 skeleton-${kind}${className ? ` ${className}` : ""}`);
  root.setAttribute("role", "status");
  root.setAttribute("aria-busy", "true");
  root.setAttribute("aria-label", label);
  const text = make("span", "sr-only absolute size-px p-0 -m-px overflow-hidden [clip:rect(0,0,0,0)] whitespace-nowrap");
  text.textContent = label;
  root.appendChild(text);
  return root;
}

function projects(): HTMLElement {
  const root = wrapper("projects", m.ui_loading_projects(), "flex flex-col gap-3");
  const grid = make(
    "div",
    "grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-3 [&_.skeleton-card]:gap-2.25 [&_.skeleton-card]:p-3 [&_.skeleton-card]:rounded-xl [&_.skeleton-card]:bg-base-100",
  );
  grid.setAttribute("aria-hidden", "true");
  for (let index = 0; index < 3; index += 1) {
    const card = make("div", "skeleton-card flex flex-col gap-2 py-2.5 px-3 border border-base-300 rounded-xl bg-base-200");
    card.append(
      row([block(30, 30, "skeleton-avatar rounded-lg"), block("54%", 12), block(44, 9)], "flex items-center min-w-0 gap-2.25"),
      block("100%", 56, "skeleton-files rounded-lg"),
      row([block(54, 9), block("46%", 20, "skeleton-pill rounded-xl")], "flex items-center gap-2 min-w-0 [&_.skeleton-pill]:last:ml-auto"),
      row([block(54, 9), block(112, 20, "skeleton-pill rounded-xl")], "flex items-center gap-2 min-w-0 [&_.skeleton-pill]:last:ml-auto"),
    );
    grid.appendChild(card);
  }
  root.appendChild(grid);
  return root;
}

function history(): HTMLElement {
  const root = wrapper("history", m.ui_loading_history());
  const list = make("div", "flex flex-col gap-1");
  list.setAttribute("aria-hidden", "true");
  for (let index = 0; index < 3; index += 1) {
    list.appendChild(row([block(52, 10), block(`${54 + (index % 2) * 14}%`, 10), block(64, 10), block(48, 10)], "py-1.25 px-0.5 justify-start"));
  }
  root.appendChild(list);
  return root;
}

function folders(): HTMLElement {
  const root = wrapper("folders", m.ui_loading_folders());
  const list = make("div", "flex flex-col border border-base-300 rounded-lg bg-base-200 overflow-hidden");
  list.setAttribute("aria-hidden", "true");
  for (const width of ["34%", "48%", "28%", "56%", "40%"]) {
    list.appendChild(row([block(width, 10)], "py-2.25 px-2.5 border-t border-t-base-300"));
  }
  root.appendChild(list);
  return root;
}

function codeScreens(): HTMLElement {
  const root = wrapper("code-screens", m.ui_loading_code_screens());
  const body = make("div", "flex flex-col gap-2 mt-2");
  body.setAttribute("aria-hidden", "true");
  body.append(
    row(
      [block(84, 26, "skeleton-pill rounded-xl"), block(118, 26, "skeleton-pill rounded-xl"), block(26, 26, "skeleton-square rounded-sm")],
      "skeleton-code-options gap-1.5",
    ),
    block("100%", 28, "skeleton-input rounded-lg"),
  );
  const module = make("div", "flex flex-col gap-2 py-2 px-2.5 border border-base-300 rounded-lg bg-base-200");
  module.append(
    row([block(14, 14, "skeleton-square rounded-sm"), block("32%", 11), block(22, 16, "skeleton-pill rounded-xl")], "skeleton-module-head"),
    ...["46%", "38%", "52%"].map((width) => row([block(13, 13, "skeleton-square rounded-sm"), block(width, 10), block(42, 9)], "skeleton-screen-row pl-1")),
  );
  body.appendChild(module);
  body.appendChild(row([block(62, 28, "skeleton-pill rounded-xl"), block(104, 28, "skeleton-pill rounded-xl")], "skeleton-code-foot mt-0.5"));
  root.appendChild(body);
  return root;
}

function diff(): HTMLElement {
  const root = wrapper("diff", m.ui_loading_diff());
  const body = make("div", "flex flex-col gap-1.75 p-3 rounded-[1px]");
  body.setAttribute("aria-hidden", "true");
  for (const [width, indent] of [
    ["38%", 0],
    ["60%", 12],
    ["72%", 12],
    ["48%", 12],
    ["30%", 0],
    ["58%", 0],
  ] as const) {
    const line = block(width, 9);
    line.style.marginLeft = indent ? `${indent}px` : "";
    body.appendChild(line);
  }
  root.appendChild(body);
  return root;
}

function docs(): HTMLElement {
  const root = wrapper("docs", m.ui_loading_doc());
  const body = make("div", "flex flex-col gap-3 py-2 px-1");
  body.setAttribute("aria-hidden", "true");
  body.append(block("46%", 24), block("28%", 10));
  for (const width of ["100%", "96%", "90%", "72%"]) body.appendChild(block(width, 11));
  body.append(block("32%", 15));
  for (const width of ["100%", "94%", "84%"]) body.appendChild(block(width, 11));
  body.append(block("64%", 96, "skeleton-panel rounded-lg"));
  root.appendChild(body);
  return root;
}

function docsNav(): HTMLElement {
  const root = wrapper("docs-nav", m.ui_loading_docs());
  const nav = make("div", "flex flex-col gap-2.5 py-1.5 px-1");
  nav.setAttribute("aria-hidden", "true");
  for (const width of ["68%", "52%", "76%", "60%", "44%", "70%"]) nav.appendChild(block(width, 12));
  root.appendChild(nav);
  return root;
}

function icons(): HTMLElement {
  const root = wrapper("icons", m.ui_loading_icons());
  const grid = make("div", "grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-1.5");
  grid.setAttribute("aria-hidden", "true");
  for (let index = 0; index < 30; index += 1) grid.appendChild(block(undefined, undefined, "skeleton-icon aspect-square rounded-lg"));
  root.appendChild(grid);
  return root;
}

function iconSets(): HTMLElement {
  const root = wrapper("icon-sets", m.ui_loading_icon_sets());
  const grid = make("div", "grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-2");
  grid.setAttribute("aria-hidden", "true");
  for (let index = 0; index < 6; index += 1) {
    const card = make("div", "flex flex-col gap-2 py-2.5 px-3 border border-base-300 rounded-xl bg-base-200");
    const samples = row(
      Array.from({ length: 5 }, () => block(16, 16, "skeleton-icon aspect-square rounded-lg")),
      "skeleton-set-samples gap-1.5",
    );
    card.append(block("58%", 12), block("42%", 9), samples);
    grid.appendChild(card);
  }
  root.appendChild(grid);
  return root;
}

function versions(): HTMLElement {
  const root = wrapper("versions", m.ui_loading_versions());
  const list = make("div", "flex flex-col gap-2.5 [.skeleton-changes_&]:gap-1.75 [.skeleton-changes_&]:py-1 [.skeleton-changes_&]:px-0");
  list.setAttribute("aria-hidden", "true");
  for (const width of ["42%", "30%", "54%", "36%"]) {
    const card = make("div", "skeleton-card flex flex-col gap-2 py-2.5 px-3 border border-base-300 rounded-xl bg-base-200");
    card.append(row([block(44, 11), block(width, 12), block(70, 10)]), block("58%", 9), block("40%", 9));
    list.appendChild(card);
  }
  root.appendChild(list);
  return root;
}

function changes(): HTMLElement {
  const root = wrapper("changes", m.ui_loading_changes());
  const lines = make("div", "flex flex-col gap-2.5 [.skeleton-changes_&]:gap-1.75 [.skeleton-changes_&]:py-1 [.skeleton-changes_&]:px-0");
  lines.setAttribute("aria-hidden", "true");
  lines.append(block("52%", 9), block("36%", 9));
  root.appendChild(lines);
  return root;
}

function requirements(): HTMLElement {
  const root = wrapper("requirements", m.ui_loading_requirements());
  const list = make("div", "flex flex-col gap-2.5 [.skeleton-changes_&]:gap-1.75 [.skeleton-changes_&]:py-1 [.skeleton-changes_&]:px-0");
  list.setAttribute("aria-hidden", "true");
  for (const items of [3, 2]) {
    const card = make("div", "skeleton-card flex flex-col gap-2 py-2.5 px-3 border border-base-300 rounded-xl bg-base-200");
    card.appendChild(row([block(14, 14, "skeleton-square rounded-sm"), block(62, 11), block("34%", 12)]));
    for (let index = 0; index < items; index += 1)
      card.appendChild(row([block(54, 10), block(`${46 + index * 9}%`, 10), block(72, 18, "skeleton-pill rounded-xl")]));
    list.appendChild(card);
  }
  root.appendChild(list);
  return root;
}

function webPage(): HTMLElement {
  const root = wrapper("web-page", m.ui_loading_web_page());
  const page = make("div", "flex flex-col gap-4 max-w-225 my-0 mx-auto p-7");
  page.setAttribute("aria-hidden", "true");
  const cards = row(
    Array.from({ length: 3 }, () => block("100%", 120, "skeleton-panel rounded-lg")),
    "flex gap-4 [&>*]:flex-1",
  );
  page.append(
    row([block(110, 22), block(64, 12), block(64, 12), block(64, 12)]),
    block("46%", 30),
    block("70%", 13),
    block("62%", 13),
    cards,
    block("100%", 13),
    block("88%", 13),
  );
  root.appendChild(page);
  return root;
}

/** A shimmering placeholder shaped like the content that is loading. */
export function skeleton(kind: SkeletonKind, label?: string): HTMLElement {
  const root = (() => {
    switch (kind) {
      case "projects":
        return projects();
      case "history":
        return history();
      case "folders":
        return folders();
      case "code-screens":
        return codeScreens();
      case "diff":
        return diff();
      case "docs":
        return docs();
      case "docs-nav":
        return docsNav();
      case "icons":
        return icons();
      case "icon-sets":
        return iconSets();
      case "versions":
        return versions();
      case "changes":
        return changes();
      case "requirements":
        return requirements();
      case "web-page":
        return webPage();
    }
  })();
  if (label) {
    root.setAttribute("aria-label", label);
    const text = root.querySelector<HTMLElement>(".sr-only");
    if (text) text.textContent = label;
  }
  return root;
}
