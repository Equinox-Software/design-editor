// The templates a new project can start from, as cards by category with a search.

import type { ProjectTemplate } from "../../api/projects.ts";
import { m } from "../../paraglide/messages.js";
import { button, el } from "../../ui/dom.ts";
import { groupTemplates, type TemplateCategory } from "./template-categories.ts";
import { templateTexts } from "./template-texts.ts";
import { WIZARD_LABEL } from "./wizard-fields.ts";

const CARD =
  "template-card relative grid [grid-template-areas:'icon_label'_'icon_desc'] grid-cols-[22px_1fr] gap-x-2.25 content-center items-center text-left border border-base-300 rounded-lg bg-base-100 text-base-content py-2.5 pr-7 pl-2.5 after:absolute after:top-2 after:right-2 after:size-3.5 after:border after:border-base-300 after:rounded-full after:bg-base-100 before:absolute before:top-2.75 before:right-3 before:z-1 before:w-1.5 before:h-[3.5px] before:border-l-[1.5px] before:border-l-primary-content before:border-b-[1.5px] before:border-b-primary-content before:transform-[rotate(-45deg)_scale(0)] hover:border-primary focus-visible:border-primary aria-checked:border-primary aria-checked:bg-primary-soft aria-checked:text-primary aria-checked:after:border-primary aria-checked:after:bg-primary aria-checked:before:transform-[rotate(-45deg)_scale(1)] control-motion motion-safe:after:[transition:background-color_0.14s_ease,border-color_0.14s_ease] motion-safe:before:[transition:transform_0.14s_ease]";
const MARK =
  "grid place-items-center size-5.5 border border-base-300 rounded-lg bg-base-100 text-muted [.template-card>&]:[grid-area:icon] [&_svg]:size-3.5 [&_svg]:fill-none [&_svg]:stroke-current [&_svg]:stroke-[1.4] [&_svg]:[stroke-linecap:round] [&_svg]:[stroke-linejoin:round] [.template-card[aria-checked=true]_&]:border-primary/40 [.template-card[aria-checked=true]_&]:bg-base-100 [.template-card[aria-checked=true]_&]:text-primary";

interface Card {
  id: string;
  element: HTMLElement;
  /** What the search looks in. */
  words: string;
}

interface Group {
  element: HTMLElement;
  cards: Card[];
}

function categoryMark({ icon }: TemplateCategory): HTMLElement {
  const mark = el("span", MARK);
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = `<svg viewBox="0 0 16 16"><path d="${icon}"/></svg>`;
  return mark;
}

function templateCard(template: ProjectTemplate, category: TemplateCategory, choose: (id: string) => void): Card {
  const { id } = template;
  const { label, description } = templateTexts(template);
  const element = button(CARD, "", () => choose(id));
  Object.assign(element.dataset, { template: id, category: category.id });
  element.setAttribute("role", "radio");
  element.append(categoryMark(category), el("span", "[grid-area:label] text-sm font-semibold", label));
  if (description)
    element.append(el("span", "[grid-area:desc] text-xs leading-[1.35] text-muted [.template-card[aria-checked=true]_&]:text-base-content", description));
  return { id, element, words: `${label} ${description ?? ""} ${category.label()}`.toLowerCase() };
}

function cardGroup(category: TemplateCategory, templates: ProjectTemplate[], choose: (id: string) => void): Group {
  const cards = templates.map((template) => templateCard(template, category, choose));
  const heading = el("h3", "template-group-title absolute size-px overflow-hidden [clip-path:inset(50%)] whitespace-nowrap");
  heading.append(categoryMark(category), el("span", "", category.label()));
  const grid = el("div", "contents");
  grid.append(...cards.map(({ element }) => element));
  const element = el("section", "template-group contents");
  element.dataset.category = category.id;
  element.append(heading, grid);
  return { element, cards };
}

/** Shows the cards with these words; returns whether there are any. */
function filterCards(groups: Group[], query: string): boolean {
  let isAnyShown = false;
  for (const { element, cards } of groups) {
    const shown = cards.filter((card) => card.words.includes(query));
    for (const card of cards) card.element.classList.toggle("hidden", !shown.includes(card));
    element.classList.toggle("hidden", shown.length === 0);
    isAnyShown ||= shown.length > 0;
  }
  return isAnyShown;
}

export function templateCards(templates: ProjectTemplate[], chosen: string, onChoose: (id: string) => void): HTMLElement {
  const showChosen = (chosenId: string): void => {
    for (const { id, element } of groups.flatMap(({ cards }) => cards)) element.setAttribute("aria-checked", String(id === chosenId));
  };
  const groups = groupTemplates(templates).map(({ category, items }) =>
    cardGroup(category, items, (id) => {
      onChoose(id);
      showChosen(id);
    }),
  );
  showChosen(chosen);

  const gallery = el("div", "grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-2");
  gallery.id = "wizard-template";
  gallery.setAttribute("role", "radiogroup");
  gallery.setAttribute("aria-label", m.project_wizard_starter());
  gallery.append(...groups.map(({ element }) => element));

  const empty = el("p", "empty-note template-empty hidden text-muted text-sm leading-[1.5] my-0.5 mx-0 p-2", m.project_wizard_no_match());
  const search = el("input", "input input-sm template-search flex-1");
  Object.assign(search, { type: "search", placeholder: m.project_wizard_search(), spellcheck: false });
  search.setAttribute("aria-label", m.project_wizard_search());
  search.addEventListener("input", () => empty.classList.toggle("hidden", filterCards(groups, search.value.trim().toLowerCase())));
  const searchRow = el("div", "flex items-center gap-2");
  searchRow.append(search);

  const wrap = el("div", "flex flex-col text-sm text-muted gap-2");
  wrap.append(el("span", WIZARD_LABEL, m.project_wizard_starter()), searchRow, gallery, empty);
  return wrap;
}
