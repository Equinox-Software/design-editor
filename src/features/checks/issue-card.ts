// One card per problem: what is wrong, where, and the changes that resolve it.

import { contrastRatio } from "../../core/checks/contrast.ts";
import type { CheckFinding } from "../../core/checks/findings.ts";
import type { DesignDoc } from "../../core/design/model.ts";
import { m } from "../../paraglide/messages.js";
import { levelIcon } from "../../ui/alert.ts";
import { button, el } from "../../ui/dom.ts";
import { type FindingActions, type Issue, NAMED, type Offer, offersFor, RULES } from "./issues.ts";

type Fix = NonNullable<FindingActions["fix"]>;

const MOST_LAYERS = 6;

const LAYER =
  "check-layer inline-flex items-baseline gap-1.25 max-w-65 min-h-6 py-0.75 px-2 border border-base-300 rounded-lg bg-base-100 truncate [&_small]:text-muted [&_small]:text-xs hover:border-primary hover:text-primary";
const CODE = "text-muted font-mono text-xs font-normal";
const HOW = "max-w-[68ch] text-muted text-sm leading-[1.45]";
/** A card in the list of all problems, and the closer one beside the selected layer. */
const WIDE = { card: "gap-2.5 py-3 px-3.5", body: "gap-2", how: "-mt-1.5!" };
const CLOSE = { card: "gap-2 py-2.5 px-3 first:border-t-0", body: "gap-1.5", how: "-mt-1!" };

function colorSample({ color, backdrop }: { color: string; backdrop: string }): HTMLElement {
  const sample = el("span", "flex-none grid place-items-center w-8.5 h-6 border border-hairline rounded-lg text-sm font-semibold leading-none", "Aa");
  sample.setAttribute("aria-hidden", "true");
  sample.style.color = color;
  sample.style.background = backdrop;
  return sample;
}

function layerChip(finding: CheckFinding, jump: (id: string) => void): HTMLElement {
  const label = finding.layer ?? m.checks_show_layer();
  const chip = button(`${LAYER} text-base-content text-sm`, label, () => jump(finding.nodeId!), m.checks_show_layer());
  if (finding.screen && finding.screen !== finding.layer) chip.append(el("small", "", finding.screen));
  return chip;
}

/** The layers of an issue, the first few of them until somebody asks for more. */
function layerList(issue: Issue, jump: (id: string) => void): HTMLElement[] {
  const places = issue.filter((finding) => finding.nodeId);
  if (places.length === 0) return [];
  const list = el("div", "flex flex-wrap gap-1");
  const chipsOf = (findings: CheckFinding[]): HTMLElement[] => findings.map((finding) => layerChip(finding, jump));
  list.append(...chipsOf(places.slice(0, MOST_LAYERS)));
  const rest = places.slice(MOST_LAYERS);
  if (rest.length > 0) {
    const more = button(`${LAYER} text-muted text-xs`, m.checks_more_layers({ count: rest.length }), () => {
      const chips = chipsOf(rest);
      more.replaceWith(...chips);
      chips[0].focus();
    });
    list.append(more);
  }
  return [list];
}

function offerRow(offer: Offer, isBest: boolean, fix: Fix): HTMLElement {
  const row = el("div", "check-offer flex items-center gap-2.25 max-w-140 py-1.5 pr-1.5 pl-2 rounded-lg bg-base-200 text-sm [.check-offer+&]:-mt-1");
  if (offer.sample) row.append(colorSample(offer.sample));
  const words = el("span", "flex-1 min-w-0 flex flex-col leading-[1.35] wrap-anywhere [&_small]:text-muted [&_small]:text-xs", offer.label);
  const ratio = offer.sample && contrastRatio(offer.sample.color, offer.sample.backdrop);
  const note = [offer.note, ratio ? `${ratio.toFixed(1)}:1` : undefined].filter(Boolean).join(" · ");
  if (note) words.append(el("small", "", note));
  const apply = button(`btn btn-xs check-fix flex-none ${isBest ? "btn-primary" : "btn-outline"}`, isBest ? m.checks_fix() : m.checks_apply(), () =>
    fix(offer.fixes, offer.label),
  );
  apply.setAttribute("aria-label", m.checks_fix_aria({ label: offer.label }));
  row.append(words, apply);
  return row;
}

function nameForm(finding: CheckFinding, fix: Fix): HTMLElement {
  const form = el("form", "flex items-center gap-1.5 max-w-105");
  const input = el("input", "input input-sm flex-1 min-w-0");
  const suggestion = finding.fix?.kind === "rename" ? finding.fix.name : "";
  Object.assign(input, { value: suggestion, placeholder: m.checks_name_example(), required: true });
  input.setAttribute("aria-label", m.checks_name_layer());
  const apply = el("button", "btn btn-primary btn-xs check-fix flex-none", m.checks_apply());
  apply.type = "submit";
  form.append(input, apply);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = input.value.trim();
    if (!name) return;
    const label = m.checks_offer_rename({ name });
    fix([{ nodeId: finding.nodeId!, fix: { kind: "rename", label, name } }], label);
  });
  return form;
}

function severityIcon(severity: CheckFinding["severity"]): HTMLElement {
  const box = el("span", "check-severity flex-none grid mt-px");
  const icon = levelIcon(severity);
  icon.setAttribute("aria-label", severity === "error" ? m.checks_error() : m.checks_warning());
  box.append(icon);
  return box;
}

function contrastLine(issue: Issue): HTMLElement {
  const { color, backdrop, needed, shown } = issue[0].contrast!;
  const lowest = Math.min(...issue.map((finding) => finding.contrast!.ratio));
  const line = el("p", "flex flex-wrap items-center gap-y-1 gap-x-2 text-sm");
  line.append(
    colorSample(shown),
    el("code", CODE, `${color} / ${backdrop}`),
    el("span", "text-base-content tabular-nums", m.checks_ratio({ ratio: lowest.toFixed(2), needed: String(needed) })),
  );
  return line;
}

function titleOf({ rule, message }: CheckFinding, value: string | undefined): HTMLElement {
  const title = el("p", "check-message text-base-content text-base font-semibold leading-[1.45] wrap-anywhere", rule ? RULES[rule].title() : message);
  if (value) title.append(" ", el("code", CODE, value));
  return title;
}

function card({ severity }: CheckFinding, size: typeof WIDE, ...content: HTMLElement[]): HTMLElement {
  const body = el("div", `flex-1 min-w-0 flex flex-col items-stretch [&_p]:m-0 ${size.body}`);
  body.append(...content);
  const item = el("li", `check-item flex items-start min-w-0 border-t border-t-hairline ${size.card} ${severity}`);
  item.append(severityIcon(severity), body);
  return item;
}

/** An issue with its explanation, unless the one above has the same, the layers it is on, and the ways to resolve it. */
export function issueCard(doc: DesignDoc, issue: Issue, { jump, fix }: FindingActions, isExplained = false): HTMLElement {
  const [first] = issue;
  const rule = first.rule && RULES[first.rule];
  const title = titleOf(first, first.value);
  if (rule?.criterion) title.append(" ", el("span", "ml-1 text-muted text-xs font-normal whitespace-nowrap", `WCAG ${rule.criterion}`));
  const solutions = (): HTMLElement[] => {
    if (!fix || !first.nodeId) return [];
    return NAMED.has(first.rule) ? [nameForm(first, fix)] : offersFor(doc, issue).map((offer, index) => offerRow(offer, index === 0, fix));
  };
  return card(
    first,
    WIDE,
    title,
    ...(rule && !isExplained ? [el("p", `${HOW} ${WIDE.how}`, rule.how())] : []),
    ...(first.contrast ? [contrastLine(issue)] : []),
    ...(jump ? layerList(issue, jump) : []),
    ...solutions(),
  );
}

/** The same in short, for the selected layer: the explanation shows only where there is no fix to click. */
function shortCard(doc: DesignDoc, finding: CheckFinding, fix: Fix): HTMLElement {
  const rule = finding.rule && RULES[finding.rule];
  const title = titleOf(finding, finding.contrast ? `${finding.contrast.ratio.toFixed(2)}:1` : finding.value);
  const [best] = offersFor(doc, [finding]);
  const isNamed = NAMED.has(finding.rule);
  const isHowInTitle = best !== undefined && !isNamed;
  if (rule && isHowInTitle) title.title = rule.how();
  return card(
    finding,
    CLOSE,
    title,
    ...(rule && !isHowInTitle ? [el("p", `${HOW} ${CLOSE.how}`, rule.how())] : []),
    ...(isNamed ? [nameForm(finding, fix)] : best ? [offerRow(best, true, fix)] : []),
  );
}

/** What to improve about the selected layer, for the inspector; nothing when it is fine. */
export function layerIssues(doc: DesignDoc, findings: readonly CheckFinding[], fix: Fix): HTMLElement | null {
  if (findings.length === 0) return null;
  const box = el("section", "insp-issues border-b border-b-base-300");
  box.setAttribute("aria-label", m.checks_issues());
  const list = el("ul", "list-none m-0 p-0 grid grid-cols-[repeat(auto-fill,minmax(min(100%,480px),1fr))]");
  list.append(...findings.map((finding) => shortCard(doc, finding, fix)));
  box.append(list);
  return box;
}
