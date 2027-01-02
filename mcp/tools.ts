// All tools, in the order agents are told about them.

import { codeExport } from "./code.ts";
import { editorTools } from "./editor.ts";
import { flowTools } from "./flow.ts";
import { formTools } from "./forms.ts";
import { layerTools } from "./layers.ts";
import { layoutTools } from "./layout.ts";
import { checksRun } from "./checks.ts";
import { i18nExport, mockExport, pngExport } from "./outputs.ts";
import { designReview } from "./review.ts";
import { requirementTools } from "./requirements.ts";
import { taskTools } from "./tasks.ts";
import { LONGEST_ANSWER, shortened } from "./answer-size.ts";
import type { Args, Tool, ToolOutput } from "./tool.ts";

export const TOOLS: Tool[] = [
  ...editorTools,
  ...layoutTools,
  ...formTools,
  ...flowTools,
  mockExport,
  ...layerTools,
  designReview,
  checksRun,
  pngExport,
  i18nExport,
  codeExport,
  ...requirementTools,
  ...taskTools,
];

const byName = new Map(TOOLS.map((tool) => [tool.name, tool]));
export const toolNamed = (name: string): Tool | undefined => byName.get(name);

export async function runTool(tool: Tool, args: Args): Promise<ToolOutput> {
  const output = await tool.run(args);
  const { text, image } = typeof output === "string" ? { text: output } : output;
  if (tool.isWhole && text.length > LONGEST_ANSWER)
    throw new Error(`the answer has ${text.length} characters, too many to read, and is of no use when it is cut. ${tool.shorter ?? ""}`.trim());
  return { text: shortened(text, tool.shorter), ...(image ? { image } : {}) };
}
