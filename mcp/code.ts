// The tool that turns a design into code for the web.

import type { DesignDoc, DesignNode } from "../src/core/design/model.ts";
import { CODE_FORMATS, type CodeFormat, exportCode, isCodeFormat, type Selection, selectedLayers } from "../src/exchange/web/export-code.ts";
import { expandHome } from "../workspace/paths.ts";
import { optionalText } from "./args.ts";
import { loadDesign } from "./design-source.ts";
import { type Args, DESIGN_INPUT, type Tool } from "./tool.ts";

/** In characters. A longer answer takes too much of what an agent can keep in mind. */
const MOST_CODE = 20_000;
const MOST_PARTS = 100;

/** Says how to get code that is too long for one answer, with the size of each part. */
function partsOf(doc: DesignDoc, format: CodeFormat, selection: Selection, length: number): string {
  const count = (size: number): string => `${size.toLocaleString("en-US")} characters`;
  const intro = `The code has ${count(length)}, and an answer at most ${count(MOST_CODE)}. Pass \`out\` to write it to a file`;
  const selected = selectedLayers(doc, format, selection);
  const parts = selected.length === 1 ? selected[0].children : selected;
  if (parts.length === 0) return `${intro}.`;
  const line = ({ id, name }: DesignNode): string => `- ${id} "${name.slice(0, 60)}": ${count(exportCode(doc, format, { layer: id }).text.length)}`;
  const more = parts.length > MOST_PARTS ? [`- and ${parts.length - MOST_PARTS} more`] : [];
  return [`${intro}, or one of these ids as \`layer\`:`, ...parts.slice(0, MOST_PARTS).map(line), ...more].join("\n");
}

async function run(args: Args): Promise<string> {
  const { format } = args;
  if (!isCodeFormat(format)) throw new Error(`\`format\` must be one of ${CODE_FORMATS.join(", ")}`);
  const doc = await loadDesign(args);
  const given = (name: string): string | undefined => optionalText(args[name])?.trim() || undefined;
  const selection = { layer: given("layer"), screen: given("screen"), state: given("state") };
  const { text } = exportCode(doc, format, selection);
  const out = given("out");
  if (out) {
    const path = expandHome(out);
    await Bun.write(path, text);
    return `wrote ${text.length} characters to ${path}`;
  }
  return text.length <= MOST_CODE ? text : partsOf(doc, format, selection, text.length);
}

export const codeExport: Tool = {
  name: "code_export",
  description:
    "The design as code: its colors and text styles as a theme, or screens as a React component with MUI (`react`) or HTML with daisyUI (`daisyui`). Code too long for an answer is listed by layer and size instead.",
  inputSchema: {
    type: "object",
    properties: {
      ...DESIGN_INPUT,
      format: { type: "string", enum: CODE_FORMATS },
      screen: { type: "string", description: "Screen id; every screen when omitted." },
      state: { type: "string", description: "Only this state." },
      layer: { type: "string", description: "Only the layer with this id." },
      out: { type: "string", description: "File to write the code to." },
    },
    required: ["format"],
  },
  run,
};
