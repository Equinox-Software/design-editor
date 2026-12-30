// `slate flow export`: the screens and the ways between them.

import { readFlow } from "../src/core/flow/flow.ts";
import { bpmnXml } from "../src/exchange/diagrams/bpmn.ts";
import { screenMapOf } from "../src/exchange/diagrams/screen-map.ts";
import { type Command, loadDesign, writeOutput } from "./command.ts";
import { parseOptions } from "./options.ts";
import { flowToJson, flowToMermaid } from "../src/core/flow/flow-export.ts";

export const flow: Command = {
  usage: "  slate flow export <file.slate> [--format mermaid|json|bpmn] [--out FILE]",
  async run(args, shell) {
    const { files, values } = parseOptions(args[0] === "export" ? args.slice(1) : args);
    if (files.length === 0) throw new Error("flow export needs a .slate file");
    const doc = await loadDesign(shell, files[0]);
    const format = (values.get("format") ?? "mermaid").toLowerCase();
    const report = readFlow(doc);
    let output: string;
    if (format === "mermaid") output = `${flowToMermaid(report)}\n`;
    else if (format === "json") output = `${JSON.stringify(flowToJson(report), null, 2)}\n`;
    else if (format === "bpmn") output = bpmnXml(screenMapOf(report, doc), doc.name);
    else throw new Error("--format must be mermaid, json or bpmn");
    await writeOutput(shell, values.get("out"), output);
    return 0;
  },
};
