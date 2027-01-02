// All tools, in the order agents are told about them.

import { codeExport } from "./code.ts";
import { editorTools } from "./editor.ts";
import { flowTools } from "./flow.ts";
import { formTools } from "./forms.ts";
import { layerTools } from "./layers.ts";
import { layoutTools } from "./layout.ts";
import { checksRun, i18nExport, mockExport, pngExport } from "./outputs.ts";
import { requirementTools } from "./requirements.ts";
import { taskTools } from "./tasks.ts";
import type { Args, Tool, ToolOutput } from "./tool.ts";

export const TOOLS: Tool[] = [
  ...editorTools,
  ...layoutTools,
  ...formTools,
  ...flowTools,
  mockExport,
  ...layerTools,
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
  return typeof output === "string" ? { text: output } : output;
}
