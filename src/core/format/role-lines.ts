// The lines about what a layer stands for: a component or its copy, a screen, a link,
// a part of a form, and where it comes from.

import type { DesignNode, JsonFormsElement } from "../design/model.ts";
import { isObject, isScalar } from "../../shared/json.ts";
import { readComponentProperty } from "./json-values.ts";
import { jsonListOf, jsonOf, quotedOf, type ReadLine, valueOf } from "./property-line.ts";
import { readTarget } from "./text.ts";
import { fail } from "./words.ts";

const readProperties: ReadLine = (node, line) => {
  const refuse = (message: string): never => fail(line.lineNo, message);
  const properties = jsonListOf(line, "properties expects a JSON array").map((entry) => {
    if (entry === null || typeof entry !== "object") refuse("each component property must be an object");
    return readComponentProperty(entry, refuse);
  });
  if (properties.length === 0) delete node.properties;
  else node.properties = properties;
};

const readProps: ReadLine = (node, line) => {
  const expected = "props expects a JSON object";
  const parsed = jsonOf(line, expected);
  if (!isObject(parsed)) return fail(line.lineNo, expected);
  const props: NonNullable<DesignNode["props"]> = {};
  for (const [name, value] of Object.entries(parsed)) {
    if (!isScalar(value)) fail(line.lineNo, `prop "${name}" must be a string, number or boolean`);
    props[name] = value;
  }
  if (Object.keys(props).length === 0) delete node.props;
  else node.props = props;
};

const readLink: ReadLine = (node, { rest, lineNo }) => {
  if (rest === "none") delete node.link;
  else node.link = readTarget(rest, lineNo, "link");
};

const readOr: ReadLine = (node, { rest, lineNo }) => {
  if (!node.link) fail(lineNo, 'or belongs after "link"');
  node.link = { ...node.link, or: [...(node.link.or ?? []), readTarget(rest, lineNo, "or")] };
};

const readFormElement: ReadLine = (node, line) => {
  const element = jsonOf(line, 'jf expects JSON, e.g. jf {"type":"Control","scope":"#/properties/query"}');
  if (!isObject(element) || typeof element.type !== "string") fail(line.lineNo, 'jf expects a JSON object with a string "type"');
  node.jsonforms = element as unknown as JsonFormsElement;
};

export const ROLE_LINES: Record<string, ReadLine> = {
  component: (node, line) => void (node.component = valueOf(line)),
  master: (node, line) => void (node.master = quotedOf(line)),
  instance: (node, line) => void (node.instance = quotedOf(line)),
  properties: readProperties,
  props: readProps,
  slot: (node, line) => void (node.slot = quotedOf(line)),
  link: readLink,
  or: readOr,
  screen: (node, line) => void (node.screen = { ...node.screen, id: quotedOf(line) }),
  state: (node, line) => void (node.screen = { ...node.screen, state: quotedOf(line) }),
  start: (node) => void (node.screen = { ...node.screen, start: true }),
  jf: readFormElement,
  "jf-schema": (node, line) => void (node.formSchema = jsonOf(line, "jf-schema expects valid JSON")),
  task: (node, line) => void (node.task = quotedOf(line)),
  tracks: (node, line) => void (node.tracks = [...(node.tracks ?? []), quotedOf(line)]),
  source: (node, line) => void (node.source = quotedOf(line)),
  selector: (node, line) => void (node.selector = quotedOf(line)),
  "live-url": (node, line) => void (node.liveUrl = quotedOf(line)),
};
