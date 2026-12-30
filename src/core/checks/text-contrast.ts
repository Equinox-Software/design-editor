// Texts and linked icons that cannot be read on the color behind them.

import type { DesignNode } from "../design/model.ts";
import { allTokens } from "../design/tokens.ts";
import type { CheckFix } from "./check-fix.ts";
import { addFinding, type CheckRun } from "./check-run.ts";
import { type ColorPair, colorDistance, contrastRatio, readableColors, readableShade, readableToken } from "./contrast.ts";
import type { CheckFinding } from "./findings.ts";

/** WCAG 2.2 AA. */
const MIN_CONTRAST = 4.5;
const MIN_CONTRAST_LARGE = 3;
const MIN_CONTRAST_ICON = 3;
/** White text on a color stays white: the color behind it changes instead, when that is so much less of a change. */
const MUCH_CLOSER = 0.3;

type Shown = { color: string; backdrop: string };

const isLarge = (node: DesignNode): boolean => node.fontSize >= 24 || (node.fontSize >= 18.66 && node.fontWeight >= 700);

export class ContrastCheck {
  /** Every text and linked icon with the color behind it, readable or not. */
  private pairs: ColorPair[] = [];
  private unreadable: Array<{ finding: CheckFinding; pair: ColorPair }> = [];
  private ratios = new Map<string, number | null>();
  private tokens: Record<string, string>;

  constructor(private readonly run: CheckRun) {
    this.tokens = Object.fromEntries(Object.keys(allTokens(run.doc)).map((name) => [name, run.resolve(`@${name}`)]));
  }

  check(screen: DesignNode, where: string, node: DesignNode): void {
    const { resolve } = this.run;
    const behind = this.backdropOf(screen, node);
    if (!behind) return;
    const isIcon = node.type === "icon";
    const needed = isIcon ? MIN_CONTRAST_ICON : isLarge(node) ? MIN_CONTRAST_LARGE : MIN_CONTRAST;
    const pair: ColorPair = { color: node.textColor, backdrop: behind.fill, needed };
    const shown = { color: resolve(pair.color), backdrop: resolve(pair.backdrop) };
    const ratio = this.ratioOf(shown);
    if (ratio === null) return;
    this.pairs.push(pair);
    if (ratio >= needed) return;
    const finding = addFinding(
      this.run,
      "Contrast",
      !isIcon && ratio < 2 ? "error" : "warning",
      `${where}: "${node.name}" ${isIcon ? "is an icon with" : "has"} a contrast of ${ratio.toFixed(2)}:1, needs ${needed}:1`,
      node.id,
      {
        rule: isIcon ? "icon-contrast" : "text-contrast",
        layer: node.name,
        screen: where,
        ...this.fixesFor(shown, needed, behind, isIcon ? "a readable icon" : "readable text"),
        contrast: { ...pair, ratio, shown },
      },
    );
    this.unreadable.push({ finding, pair });
  }

  /** What is behind a layer: the last filled box drawn before it that covers its center. */
  private backdropOf(screen: DesignNode, target: DesignNode): DesignNode | null {
    const { layout } = this.run;
    const at = layout.get(target.id)!;
    const x = at.x + at.w / 2;
    const y = at.y + at.h / 2;
    let behind: DesignNode | null = null;
    let done = false;
    const visit = (node: DesignNode): void => {
      if (done || node === target) {
        done = true;
        return;
      }
      const entry = layout.get(node.id)!;
      const covers = x >= entry.x && x <= entry.x + entry.w && y >= entry.y && y <= entry.y + entry.h;
      if (!node.visible || (node.type === "frame" && !covers)) return;
      if (covers && node.type !== "text" && node.type !== "icon" && node.fill !== "none") behind = node;
      node.children.forEach(visit);
    };
    visit(screen);
    return behind;
  }

  private ratioOf({ color, backdrop }: Shown): number | null {
    const key = color < backdrop ? `${color}|${backdrop}` : `${backdrop}|${color}`;
    let ratio = this.ratios.get(key);
    if (ratio === undefined) this.ratios.set(key, (ratio = contrastRatio(color, backdrop)));
    return ratio;
  }

  private fixesFor(shown: Shown, needed: number, behind: DesignNode, what: string): Pick<CheckFinding, "fix" | "alternatives"> {
    const colors = readableColors(shown.color, shown.backdrop, needed, this.tokens);
    const [fix, ...alternatives] = colors.map((color): CheckFix => ({ kind: "text-color", label: `Use ${color} for ${what}`, color }));
    const shade = readableShade(shown.backdrop, shown.color, needed);
    const isBehindBetter = colorDistance(shown.color, this.run.resolve(colors[0])) > colorDistance(shown.backdrop, shade) + MUCH_CLOSER;
    if (!isBehindBetter) return { fix, alternatives };
    return {
      fix: { kind: "backdrop-color", label: `Change the color of ${behind.name} to ${shade}`, layerId: behind.id, color: shade },
      alternatives: [fix, ...alternatives],
    };
  }

  /** Where several layers share an unreadable token, changing the token resolves them together. */
  recommendTokens(): void {
    const { doc, resolve } = this.run;
    const isOwn = (value: string): boolean => value.startsWith("@") && Object.hasOwn(doc.tokens, value.slice(1));
    const tokenOf = ({ finding, pair }: (typeof this.unreadable)[number]): string => (finding.fix?.kind === "backdrop-color" ? pair.backdrop : pair.color);
    for (const reference of new Set(this.unreadable.map(tokenOf).filter(isOwn))) {
      const token = reference.slice(1);
      const better = readableToken(token, this.pairs, resolve);
      if (!better) continue;
      const { color, fixed } = better;
      const fix: CheckFix = { kind: "token-color", label: `Change the token @${token} to ${color}`, token, color, layers: fixed.size };
      for (const { finding } of this.unreadable.filter((entry) => tokenOf(entry) === reference && fixed.has(entry.pair)))
        finding.alternatives = [fix, ...(finding.alternatives ?? [])];
    }
  }
}
