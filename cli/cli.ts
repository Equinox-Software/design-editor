// The `slate` command line interface for CI and shell-based agent loops:
// fmt, check, render, flow export and convert (JSONForms / messages).
// Pure modules in, files or stdout out - no browser, no server.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import type { DesignDoc } from "../src/core/design/model.ts";
import { parseDesign } from "../src/core/format/parse.ts";
import { serializeDesign } from "../src/core/format/serialize.ts";
import { parseWithLibraries } from "../src/core/format/library.ts";
import { designChecks, formatChecks, summarizeChecks } from "../src/core/checks/checks.ts";
import { flowToJson, flowToMermaid, readFlow } from "../src/core/flow/flow.ts";
import { exportJsonForms, exportJsonFormsBundle, looksLikeUiSchema, parseDataSchema, readJsonFormsBundle } from "../src/core/jsonforms/bundle.ts";
import { importJsonForms } from "../src/core/jsonforms/nodes.ts";
import { exportI18n } from "../src/core/editing/edit.ts";
import { bpmnXml } from "../src/exchange/diagrams/bpmn.ts";
import { screenMapOf } from "../src/exchange/diagrams/screen-map.ts";
import { messageFiles } from "../src/core/texts/translations.ts";
import { messagesToJson, messagesToProperties, parseMessagesJson, parseProperties, type Messages } from "../src/core/format/i18n.ts";
import { mockFramesFor, renderMockImage } from "../src/exchange/image/export-image.ts";
import { renderScreenPng } from "../src/exchange/raster/raster.ts";
import { loadIcons } from "../workspace/icons.ts";

export interface CliIo {
  out?: (data: string | Uint8Array) => void | Promise<void>;
  err?: (text: string) => void | Promise<void>;
  cwd?: string;
}

interface Options {
  files: string[];
  values: Map<string, string>;
  flags: Set<string>;
}

const BOOLEAN_FLAGS = new Set(["write", "w", "strict", "json", "titles", "svg", "help", "h", "remove", "no-titles", "check"]);
const ALIASES: Record<string, string> = { w: "write", h: "help", o: "out" };

function expandTilde(path: string): string {
  const trimmed = path.trim();
  if (trimmed === "~") return homedir();
  return /^~[/\\]/.test(trimmed) ? join(homedir(), trimmed.slice(2)) : trimmed;
}

function parseOptions(args: string[], cwd: string): Options {
  const options: Options = { files: [], values: new Map(), flags: new Set() };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") {
      options.files.push(...args.slice(index + 1));
      break;
    }
    if (!arg.startsWith("-") || arg === "-") {
      options.files.push(arg);
      continue;
    }
    let name: string;
    let inline: string | undefined;
    if (arg.startsWith("--")) {
      const eq = arg.indexOf("=");
      name = eq === -1 ? arg.slice(2) : arg.slice(2, eq);
      inline = eq === -1 ? undefined : arg.slice(eq + 1);
    } else {
      name = arg.slice(1);
    }
    name = ALIASES[name] ?? name;
    if (BOOLEAN_FLAGS.has(name)) {
      options.flags.add(name);
      if (name === "no-titles") options.flags.add("titles-off");
      continue;
    }
    const value = inline ?? args[++index];
    if (value === undefined) throw new Error(`option --${name} needs a value`);
    options.values.set(name, value);
  }
  // Resolve relative paths against the command's working directory.
  void cwd;
  return options;
}

function pathIn(cwd: string, path: string): string {
  const expanded = expandTilde(path);
  return resolve(cwd, expanded);
}

const defaultOut = async (data: string | Uint8Array): Promise<void> => {
  process.stdout.write(data);
};
const defaultErr = async (text: string): Promise<void> => {
  process.stderr.write(text);
};

async function writeText(io: CliIo, text: string | Uint8Array): Promise<void> {
  await (io.out ?? defaultOut)(text);
}

async function writeError(io: CliIo, text: string): Promise<void> {
  await (io.err ?? defaultErr)(text);
}

async function loadDesign(cwd: string, path: string): Promise<{ doc: DesignDoc; text: string; file: string }> {
  const file = pathIn(cwd, path);
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch {
    throw new Error(`could not read "${path}"`);
  }
  const base = dirname(file);
  const doc = await parseWithLibraries(text, basename(file), async (relative) => {
    try {
      return await readFile(join(base, relative), "utf8");
    } catch {
      return null;
    }
  });
  return { doc, text, file };
}

async function readJsonFile(cwd: string, path: string): Promise<unknown> {
  const file = pathIn(cwd, path);
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch {
    throw new Error(`could not read "${path}"`);
  }
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new Error(`"${path}" is not valid JSON: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
}

async function readMessagesFile(cwd: string, path: string): Promise<Messages> {
  const file = pathIn(cwd, path);
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch {
    throw new Error(`could not read "${path}"`);
  }
  return /\.properties$/i.test(path) ? parseProperties(text) : parseMessagesJson(text);
}

async function outputText(io: CliIo, cwd: string, out: string | undefined, text: string): Promise<void> {
  if (!out || out === "-") {
    await writeText(io, text);
    return;
  }
  await writeFile(pathIn(cwd, out), text, "utf8");
}

function slug(text: string): string {
  return text.replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "") || "design";
}

async function commandFmt(args: string[], io: CliIo, cwd: string): Promise<number> {
  const options = parseOptions(args, cwd);
  if (options.files.length === 0) throw new Error("fmt needs at least one .slate file");
  const write = options.flags.has("write");
  const check = options.flags.has("check");
  if (check) {
    let dirty = false;
    for (const path of options.files) {
      const file = pathIn(cwd, path);
      const text = await readFile(file, "utf8").catch(() => null);
      if (text === null) throw new Error(`could not read "${path}"`);
      const formatted = serializeDesign(parseDesign(text));
      if (formatted !== text) {
        dirty = true;
        await writeError(io, `${path} is not formatted\n`);
      }
    }
    return dirty ? 1 : 0;
  }
  if (!write && options.files.length > 1) throw new Error("pass --write to format several files, or name one file");
  for (const path of options.files) {
    const file = pathIn(cwd, path);
    const text = await readFile(file, "utf8").catch(() => null);
    if (text === null) throw new Error(`could not read "${path}"`);
    const formatted = serializeDesign(parseDesign(text));
    if (write) {
      if (formatted !== text) await writeFile(file, formatted, "utf8");
    } else await writeText(io, formatted);
  }
  return 0;
}

async function commandCheck(args: string[], io: CliIo, cwd: string): Promise<number> {
  const options = parseOptions(args, cwd);
  if (options.files.length === 0) throw new Error("check needs at least one .slate file");
  const strict = options.flags.has("strict");
  const json = options.flags.has("json");
  let errors = 0;
  let warnings = 0;
  const all: Array<{ file: string; findings: ReturnType<typeof designChecks> }> = [];
  for (const path of options.files) {
    const { doc } = await loadDesign(cwd, path);
    const findings = designChecks(doc);
    all.push({ file: path, findings });
    const summary = summarizeChecks(findings);
    errors += summary.errors;
    warnings += summary.warnings;
    if (!json) {
      if (options.files.length > 1) await writeText(io, `${path}\n`);
      await writeText(io, `${formatChecks(findings, { ids: true })}\n`);
    }
  }
  if (json) {
    if (options.files.length === 1) await writeText(io, `${JSON.stringify(all[0].findings, null, 2)}\n`);
    else await writeText(io, `${JSON.stringify(all, null, 2)}\n`);
  }
  return errors > 0 || (strict && warnings > 0) ? 1 : 0;
}

async function commandRender(args: string[], io: CliIo, cwd: string): Promise<number> {
  const options = parseOptions(args, cwd);
  if (options.files.length === 0) throw new Error("render needs a .slate file");
  const path = options.files[0];
  const { doc } = await loadDesign(cwd, path);
  const screen = options.values.get("screen");
  const state = options.values.get("state");
  const titles = options.flags.has("titles");
  const scale = Number(options.values.get("scale") ?? "1");
  const padding = options.values.has("padding") ? Number(options.values.get("padding")) : 0;
  const gap = options.values.has("gap") ? Number(options.values.get("gap")) : undefined;
  const background = options.values.get("background");
  if (!Number.isFinite(scale) || scale < 1) throw new Error("--scale must be a positive number");
  if (!Number.isFinite(padding) || padding < 0) throw new Error("--padding must be at least 0");
  if (gap !== undefined && (!Number.isFinite(gap) || gap < 0)) throw new Error("--gap must be at least 0");
  const out = options.values.get("out");
  const targetLabel = [screen ? `screen "${screen}"` : "all screens", state ? `state "${state}"` : ""].filter(Boolean).join(" · ");
  const isSvg = options.flags.has("svg");
  const missing = await loadIcons(doc);
  if (missing.length > 0) await writeError(io, `${isSvg ? "Left out" : "Drew placeholders for"} icons that do not come with Slate: ${missing.join(", ")}\n`);
  if (isSvg) {
    const frames = mockFramesFor(doc, { screen, state, titles }, false);
    const image = renderMockImage(doc, frames, { padding, ...(gap === undefined ? {} : { gap }), ...(background ? { background } : {}) });
    const output = out ?? `${slug(screen ? `${doc.name}-${screen}${state ? `-${state}` : ""}` : doc.name)}.svg`;
    if (output === "-") await writeText(io, image.svg);
    else {
      await writeFile(pathIn(cwd, output), image.svg, "utf8");
      await writeText(io, `Rendered ${targetLabel} · ${image.width}×${image.height} px → ${output}\n`);
    }
    return 0;
  }
  const result = renderScreenPng(doc, {
    screen,
    state,
    titles,
    scale,
    padding,
    ...(gap === undefined ? {} : { gap }),
    ...(background ? { background } : {}),
  });
  const output = out ?? `${slug(screen ? `${doc.name}-${screen}${state ? `-${state}` : ""}` : doc.name)}.png`;
  if (output === "-") await writeText(io, result.png);
  else {
    await writeFile(pathIn(cwd, output), result.png);
    await writeText(io, `Rendered ${targetLabel} · ${result.width}×${result.height} px · ${result.frameCount} frame(s) → ${output}\n`);
  }
  return 0;
}

async function commandFlow(args: string[], io: CliIo, cwd: string): Promise<number> {
  const positional = args[0] === "export" ? args.slice(1) : args;
  const options = parseOptions(positional, cwd);
  if (options.files.length === 0) throw new Error("flow export needs a .slate file");
  const { doc } = await loadDesign(cwd, options.files[0]);
  const format = (options.values.get("format") ?? "mermaid").toLowerCase();
  const report = readFlow(doc);
  let output: string;
  if (format === "mermaid") output = `${flowToMermaid(report)}\n`;
  else if (format === "json") output = `${JSON.stringify(flowToJson(report), null, 2)}\n`;
  else if (format === "bpmn") output = bpmnXml(screenMapOf(report, doc), doc.name);
  else throw new Error("--format must be mermaid, json or bpmn");
  await outputText(io, cwd, options.values.get("out"), output);
  return 0;
}

function parseMessagesText(text: string, properties: boolean): Messages {
  return properties ? parseProperties(text) : parseMessagesJson(text);
}

async function commandConvert(args: string[], io: CliIo, cwd: string): Promise<number> {
  let mode: "auto" | "form" | "messages" = "auto";
  let rest = args;
  if (rest[0] === "form" || rest[0] === "messages") {
    mode = rest[0];
    rest = rest.slice(1);
  }
  const options = parseOptions(rest, cwd);
  if (options.files.length === 0) throw new Error("convert needs an input file");
  const input = options.files[0];
  const toRaw = options.values.get("to");
  const out = options.values.get("out");
  const to = toRaw?.trim().toLowerCase();
  const isDesign = /\.slate$/i.test(input);
  if (isDesign) {
    const { doc } = await loadDesign(cwd, input);
    const target = to ?? "jsonforms";
    if (["jsonforms", "bundle", "json"].includes(target)) {
      const bundle = exportJsonFormsBundle(doc);
      if (!bundle) throw new Error("no layer in the design is bound to JSONForms");
      await outputText(io, cwd, out, `${JSON.stringify(bundle, null, 2)}\n`);
      return 0;
    }
    if (["ui", "ui-schema", "uischema"].includes(target)) {
      const ui = exportJsonForms(doc);
      if (!ui) throw new Error("no layer in the design is bound to JSONForms");
      await outputText(io, cwd, out, `${JSON.stringify(ui, null, 2)}\n`);
      return 0;
    }
    if (["messages-json", "messages.json", "i18n-json", "intl"].includes(target)) {
      await outputText(io, cwd, out, exportI18n(doc, "json", options.values.get("language")));
      return 0;
    }
    if (["messages-properties", "messages.properties", "i18n-properties", "properties"].includes(target)) {
      await outputText(io, cwd, out, exportI18n(doc, "properties", options.values.get("language")));
      return 0;
    }
    if (target === "react" || target === "tabris") {
      if (!out || out === "-") throw new Error(`--to ${target} writes several files, so it needs --out FOLDER`);
      const folder = pathIn(cwd, out);
      const files = messageFiles(doc, target, { javaPackage: options.values.get("package") });
      await mkdir(folder, { recursive: true });
      for (const file of files) await writeFile(join(folder, file.name), file.text, "utf8");
      await writeText(io, `Wrote ${files.map((file) => file.name).join(", ")}\n`);
      return 0;
    }
    throw new Error(`cannot convert a .slate design to "${toRaw}" - use jsonforms, ui, messages-json, messages-properties, react or tabris`);
  }

  const file = pathIn(cwd, input);
  const text = await readFile(file, "utf8").catch(() => null);
  if (text === null) throw new Error(`could not read "${input}"`);
  const extension = input.toLowerCase();

  if (
    extension.endsWith(".properties") ||
    mode === "messages" ||
    (to && ["properties", "json", "messages-json", "messages-properties"].includes(to) && !(to === "slate") && extension.endsWith(".properties"))
  ) {
    const messages = parseMessagesText(text, extension.endsWith(".properties"));
    const target = to ?? (extension.endsWith(".properties") ? "json" : "properties");
    const output = ["json", "messages-json", "messages.json"].includes(target) ? messagesToJson(messages) : messagesToProperties(messages);
    await outputText(io, cwd, out, output);
    return 0;
  }

  // JSON input: either a JSONForms ui schema/bundle or a messages catalog.
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch (error) {
    throw new Error(`"${input}" is not valid JSON: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
  const formBundle = readJsonFormsBundle(parsed);
  const looksForm = mode === "form" || formBundle !== null || looksLikeUiSchema(parsed);
  if (looksForm) {
    if (to && !["slate", "design"].includes(to)) {
      throw new Error(`a JSONForms input converts to .slate (use --to slate); got "${toRaw}"`);
    }
    const bundle = readJsonFormsBundle(parsed);
    if (!bundle) throw new Error(`"${input}" is not a JSONForms ui schema or bundle`);
    let data = bundle.dataSchema;
    if (options.values.has("data")) {
      const loaded = await readJsonFile(cwd, options.values.get("data")!);
      data = typeof loaded === "string" ? parseDataSchema(loaded) : loaded;
    }
    let messages = bundle.messages;
    if (options.values.has("messages")) messages = await readMessagesFile(cwd, options.values.get("messages")!);
    const name = options.values.get("name") ?? (basename(input).replace(/(?:\.ui)?\.json$/i, "") || "JSONForms");
    const doc = importJsonForms(bundle.uiSchema, data, name, messages, bundle.formatVersion);
    await outputText(io, cwd, out, serializeDesign(doc));
    return 0;
  }

  if (mode === "form") throw new Error(`"${input}" is not a JSONForms ui schema or bundle`);
  const messages = parseMessagesText(text, false);
  const target = to ?? "properties";
  if (["json", "messages-json", "messages.json"].includes(target)) {
    await outputText(io, cwd, out, messagesToJson(messages));
  } else if (["properties", "messages-properties", "messages.properties"].includes(target)) {
    await outputText(io, cwd, out, messagesToProperties(messages));
  } else throw new Error(`messages convert to json or properties; got "${toRaw}"`);
  return 0;
}

export const HELP = `slate - design editor command line

Usage:
  slate fmt <file.slate> [--write] [--check]
  slate check <file.slate>... [--strict] [--json]
  slate render <file.slate> [--screen NAME] [--state NAME] [--scale 2] [--padding N] [--gap N]
               [--titles] [--background #fff] [--svg] [--out FILE|-]
  slate flow export <file.slate> [--format mermaid|json|bpmn] [--out FILE]
  slate convert <form.ui.json> [--data schema.json] [--messages messages.json]
               [--name NAME] [--to slate] [--out FILE]
  slate convert <design.slate> [--to jsonforms|ui|messages-json|messages-properties] [--language de] [--out FILE]
  slate convert <design.slate> --to react|tabris --out FOLDER [--package app.language]
  slate convert [messages] <messages.json|messages.properties> [--to json|properties] [--out FILE]

All commands exit non-zero on failure; check exits 1 for findings as configured.
`;

export async function runCli(args: string[], io: CliIo = {}): Promise<number> {
  const cwd = io.cwd ?? process.cwd();
  try {
    if (args.length === 0 || args[0] === "help" || args[0] === "--help" || args[0] === "-h") {
      await writeText(io, HELP);
      return 0;
    }
    const [command, ...rest] = args;
    switch (command) {
      case "fmt":
        return await commandFmt(rest, io, cwd);
      case "check":
        return await commandCheck(rest, io, cwd);
      case "render":
        return await commandRender(rest, io, cwd);
      case "flow":
        return await commandFlow(rest, io, cwd);
      case "convert":
        return await commandConvert(rest, io, cwd);
      default:
        throw new Error(`unknown command "${command}" - run with --help`);
    }
  } catch (error) {
    await writeError(io, `Error: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
}
