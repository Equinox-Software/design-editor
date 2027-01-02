// The problems of a design, findings with the same cause put together, and the changes that resolve them.

import { applyCheckFix, type CheckFix } from "../../core/checks/check-fix.ts";
import type { CheckFinding, CheckRule } from "../../core/checks/findings.ts";
import type { DesignDoc } from "../../core/design/model.ts";
import { resolveColor } from "../../core/design/tokens.ts";
import { m } from "../../paraglide/messages.js";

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

export const RULES: Record<CheckRule, RuleText> = {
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
export const NAMED: ReadonlySet<CheckRule | undefined> = new Set<CheckRule>(["link-name", "picture-name", "field-label"]);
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
