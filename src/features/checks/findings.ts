// One card per problem: what is wrong, where, and the changes that resolve it.

import { contrastRatio } from "../../core/checks/contrast.ts";
import type { DesignDoc } from "../../core/design/model.ts";
import { m } from "../../paraglide/messages.js";
import { levelIcon } from "../../ui/alert.ts";
import { button, el } from "../../ui/dom.ts";
import { resolveColor } from "../../core/design/tokens.ts";
import { applyCheckFix, type CheckFix } from "../../core/checks/check-fix.ts";
import type { CheckFinding, CheckRule } from "../../core/checks/findings.ts";

/** A change and the layer it starts from. */
export interface LayerFix {
  nodeId: string;
  fix: CheckFix;
}

export interface FindingActions {
  /** Shows a layer on the canvas. */
  jump?: (id: string) => void;
  /** Applies changes as one step; the label says what they do. */
  fix?: (fixes: readonly LayerFix[], label: string) => void;
}

/** One way to resolve an issue. */
export interface Offer {
  label: string;
  note?: string;
  fixes: LayerFix[];
  /** How the colors look after it. */
  sample?: { color: string; backdrop: string };
}

/** Findings with the same cause, such as every text in the same unreadable color. */
export type Issue = [CheckFinding, ...CheckFinding[]];

interface RuleText {
  title: () => string;
  how: () => string;
  /** Success criterion of WCAG 2.2. */
  criterion?: string;
}

const RULES: Record<CheckRule, RuleText> = {
  "text-contrast": { title: m.checks_rule_text_contrast, how: m.checks_rule_text_contrast_how, criterion: "1.4.3" },
  "icon-contrast": { title: m.checks_rule_icon_contrast, how: m.checks_rule_icon_contrast_how, criterion: "1.4.11" },
  "link-name": { title: m.checks_rule_link_name, how: m.checks_rule_link_name_how, criterion: "4.1.2" },
  "link-vague": { title: m.checks_rule_link_vague, how: m.checks_rule_link_vague_how, criterion: "2.4.4" },
  "link-same": { title: m.checks_rule_link_same, how: m.checks_rule_link_same_how, criterion: "2.4.4" },
  "picture-name": { title: m.checks_rule_picture_name, how: m.checks_rule_picture_name_how, criterion: "1.1.1" },
  "field-label": { title: m.checks_rule_field_label, how: m.checks_rule_field_label_how, criterion: "3.3.2" },
  "text-small": { title: m.checks_rule_text_small, how: m.checks_rule_text_small_how },
  "text-cut": { title: m.checks_rule_text_cut, how: m.checks_rule_text_cut_how },
  "text-cut-translated": { title: m.checks_rule_text_cut_translated, how: m.checks_rule_text_cut_translated_how },
  "target-small": { title: m.checks_rule_target_small, how: m.checks_rule_target_small_how, criterion: "2.5.8" },
  "layer-outside": { title: m.checks_rule_layer_outside, how: m.checks_rule_layer_outside_how },
  "layer-cut": { title: m.checks_rule_layer_cut, how: m.checks_rule_layer_cut_how },
  "token-missing": { title: m.checks_rule_token_missing, how: m.checks_rule_token_missing_how },
};

/** Problems that a better name of the layer resolves. */
const NAMED: ReadonlySet<CheckRule | undefined> = new Set<CheckRule>(["link-name", "picture-name", "field-label"]);
const MOST_LAYERS = 6;
const MOST_OFFERS = 3;

/** Puts findings with the same cause together. */
export function issuesOf(findings: readonly CheckFinding[]): Issue[] {
  const issues = new Map<unknown, Issue>();
  for (const finding of findings) {
    const { contrast, rule, fix } = finding;
    const cause = contrast ? `${rule} ${contrast.color} ${contrast.backdrop} ${contrast.needed} ${fix?.kind}` : finding;
    const issue = issues.get(cause);
    if (issue) issue.push(finding);
    else issues.set(cause, [finding]);
  }
  return [...issues.values()];
}

function fixLabel(fix: CheckFix, layers: number): string {
  switch (fix.kind) {
    case "token-color":
      return m.checks_offer_token({ token: `@${fix.token}`, color: fix.color });
    case "text-color":
      return layers > 1 ? m.checks_offer_color_many({ color: fix.color, count: layers }) : m.checks_offer_color({ color: fix.color });
    case "backdrop-color":
      return m.checks_offer_backdrop({ color: fix.color });
    case "font-size":
      return m.checks_offer_size({ size: fix.size });
    case "fit-height":
      return m.checks_offer_height({ height: fix.height });
    case "target-size":
      return m.checks_offer_target({ width: fix.width, height: fix.height });
    case "move":
      return m.checks_offer_move();
    case "rename":
      return m.checks_offer_rename({ name: fix.name });
  }
}

function sampleOf(doc: DesignDoc, { contrast }: CheckFinding, fix: CheckFix): Offer["sample"] {
  if (!contrast) return undefined;
  const { color, backdrop } = contrast.shown;
  if (fix.kind === "text-color") return { color: resolveColor(doc, fix.color), backdrop };
  if (fix.kind === "backdrop-color") return { color, backdrop: fix.color };
  if (fix.kind !== "token-color") return undefined;
  const after = (value: string, shown: string): string => (value === `@${fix.token}` ? fix.color : shown);
  return { color: after(contrast.color, color), backdrop: after(contrast.backdrop, backdrop) };
}

/** The ways to resolve an issue, the best first. A token that repairs several layers comes before changing each of them. */
export function offersFor(doc: DesignDoc, issue: Issue): Offer[] {
  const [first] = issue;
  const all = [first.fix, ...(first.alternatives ?? [])].filter((fix) => fix !== undefined);
  const isShared = (fix: CheckFix): boolean => fix.kind === "token-color" && fix.layers > 1;
  return [...all.filter(isShared), ...all.filter((fix) => !isShared(fix))].slice(0, MOST_OFFERS).map((fix) => {
    const fixes =
      fix.kind === "token-color"
        ? [{ nodeId: first.nodeId!, fix }]
        : issue.flatMap((finding) => {
            const own = [finding.fix, ...(finding.alternatives ?? [])].find((other) => other?.kind === fix.kind && fixLabel(other, 1) === fixLabel(fix, 1));
            return own && finding.nodeId ? [{ nodeId: finding.nodeId, fix: own }] : [];
          });
    return {
      label: fixLabel(fix, fixes.length),
      ...(isShared(fix) && fix.kind === "token-color" ? { note: m.checks_offer_token_layers({ count: fix.layers }) } : {}),
      fixes,
      sample: sampleOf(doc, first, fix),
    };
  });
}

/** Applies fixes to a document; says whether any of them changed it. */
export function applyFixes(doc: DesignDoc, fixes: readonly LayerFix[]): boolean {
  return fixes.map(({ nodeId, fix }) => applyCheckFix(doc, nodeId, fix)).some(Boolean);
}

function colorSample({ color, backdrop }: { color: string; backdrop: string }): HTMLElement {
  const sample = el("span", "flex-none grid place-items-center w-8.5 h-6 border border-hairline rounded-lg text-sm font-semibold leading-none", "Aa");
  sample.setAttribute("aria-hidden", "true");
  sample.style.color = color;
  sample.style.background = backdrop;
  return sample;
}

function layerList(issue: Issue, jump: (id: string) => void): HTMLElement | null {
  const places = issue.filter((finding) => finding.nodeId);
  if (places.length === 0) return null;
  const list = el("div", "flex flex-wrap gap-1");
  const chipOf = (finding: CheckFinding): HTMLElement => {
    const chip = button(
      "check-layer inline-flex items-baseline gap-1.25 max-w-65 min-h-6 py-0.75 px-2 border border-base-300 rounded-lg bg-base-100 text-base-content text-sm truncate [&_small]:text-muted [&_small]:text-xs hover:border-primary hover:text-primary",
      finding.layer ?? m.checks_show_layer(),
      () => jump(finding.nodeId!),
      m.checks_show_layer(),
    );
    if (finding.screen && finding.screen !== finding.layer) chip.append(el("small", "", finding.screen));
    return chip;
  };
  list.append(...places.slice(0, MOST_LAYERS).map(chipOf));
  const rest = places.slice(MOST_LAYERS);
  if (rest.length > 0) {
    const more = button(
      "check-layer more inline-flex items-baseline gap-1.25 max-w-65 min-h-6 py-0.75 px-2 border border-base-300 rounded-lg bg-base-100 truncate [&_small]:text-muted [&_small]:text-xs text-muted text-xs hover:border-primary hover:text-primary",
      m.checks_more_layers({ count: rest.length }),
      () => {
        const chips = rest.map(chipOf);
        more.replaceWith(...chips);
        chips[0].focus();
      },
    );
    list.append(more);
  }
  return list;
}

function offerRow(offer: Offer, isBest: boolean, fix: NonNullable<FindingActions["fix"]>): HTMLElement {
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

function nameForm(finding: CheckFinding, fix: NonNullable<FindingActions["fix"]>): HTMLElement {
  const form = el("form", "flex items-center gap-1.5 max-w-105 [&_input]:flex-1 [&_input]:min-w-0");
  const input = el("input", "input input-sm");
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
  const line = el("p", "[&_code]:text-muted [&_code]:font-mono [&_code]:text-xs [&_code]:font-normal flex flex-wrap items-center gap-y-1 gap-x-2 text-sm");
  line.append(
    colorSample(shown),
    el("code", "", `${color} / ${backdrop}`),
    el("span", "text-base-content tabular-nums", m.checks_ratio({ ratio: lowest.toFixed(2), needed: String(needed) })),
  );
  return line;
}

/** An issue with its explanation, unless the one above has the same, the layers it is on, and the ways to resolve it. */
export function issueCard(doc: DesignDoc, issue: Issue, { jump, fix }: FindingActions, isExplained = false): HTMLElement {
  const [first] = issue;
  const rule = first.rule && RULES[first.rule];
  const title = el("p", "check-message text-base-content text-base font-semibold leading-[1.45] wrap-anywhere", rule ? rule.title() : first.message);
  if (first.value) title.append(" ", el("code", "text-muted font-mono text-xs font-normal", first.value));
  if (rule?.criterion) title.append(" ", el("span", "ml-1 text-muted text-xs font-normal whitespace-nowrap", `WCAG ${rule.criterion}`));
  const body = el("div", "flex-1 min-w-0 flex flex-col items-stretch gap-2 [&_p]:m-0 [.insp-issues_&]:gap-1.5");
  body.append(title);
  if (rule && !isExplained) body.append(el("p", "max-w-[68ch] -mt-1.5! text-muted text-sm leading-[1.45] [.insp-issues_&]:-mt-1!", rule.how()));
  if (first.contrast) body.append(contrastLine(issue));
  const layers = jump && layerList(issue, jump);
  if (layers) body.append(layers);
  if (fix && first.nodeId) {
    if (NAMED.has(first.rule)) body.append(nameForm(first, fix));
    else body.append(...offersFor(doc, issue).map((offer, index) => offerRow(offer, index === 0, fix)));
  }
  const card = el(
    "li",
    `check-item flex items-start gap-2.5 min-w-0 py-3 px-3.5 border-t border-t-hairline [.insp-issues_&]:py-2.5 [.insp-issues_&]:px-3 [.insp-issues_&]:gap-2 [.insp-issues_&]:first:border-t-0 ${first.severity}`,
  );
  card.append(severityIcon(first.severity), body);
  return card;
}

/** The same in short, for the selected layer: the explanation shows only where there is no fix to click. */
function shortCard(doc: DesignDoc, finding: CheckFinding, fix: NonNullable<FindingActions["fix"]>): HTMLElement {
  const rule = finding.rule && RULES[finding.rule];
  const title = el("p", "check-message text-base-content text-base font-semibold leading-[1.45] wrap-anywhere", rule ? rule.title() : finding.message);
  const value = finding.contrast ? `${finding.contrast.ratio.toFixed(2)}:1` : finding.value;
  if (value) title.append(" ", el("code", "text-muted font-mono text-xs font-normal", value));
  const body = el("div", "flex-1 min-w-0 flex flex-col items-stretch gap-2 [&_p]:m-0 [.insp-issues_&]:gap-1.5");
  body.append(title);
  const [best] = offersFor(doc, [finding]);
  const isNamed = NAMED.has(finding.rule);
  if (rule && best && !isNamed) title.title = rule.how();
  else if (rule) body.append(el("p", "max-w-[68ch] -mt-1.5! text-muted text-sm leading-[1.45] [.insp-issues_&]:-mt-1!", rule.how()));
  if (isNamed) body.append(nameForm(finding, fix));
  else if (best) body.append(offerRow(best, true, fix));
  const card = el(
    "li",
    `check-item flex items-start gap-2.5 min-w-0 py-3 px-3.5 border-t border-t-hairline [.insp-issues_&]:py-2.5 [.insp-issues_&]:px-3 [.insp-issues_&]:gap-2 [.insp-issues_&]:first:border-t-0 ${finding.severity}`,
  );
  card.append(severityIcon(finding.severity), body);
  return card;
}

/** What to improve about the selected layer, for the inspector; nothing when it is fine. */
export function layerIssues(doc: DesignDoc, findings: readonly CheckFinding[], fix: NonNullable<FindingActions["fix"]>): HTMLElement | null {
  if (findings.length === 0) return null;
  const box = el("section", "insp-issues border-b border-b-base-300");
  box.setAttribute("aria-label", m.checks_issues());
  const list = el("ul", "list-none m-0 p-0 grid grid-cols-[repeat(auto-fill,minmax(min(100%,480px),1fr))]");
  list.append(...findings.map((finding) => shortCard(doc, finding, fix)));
  box.append(list);
  return box;
}
