// The designs the code for the web is checked with.

import { join } from "node:path";
import { createComponentLayer } from "../../../src/core/components/component-layers.ts";
import { COMPONENTS } from "../../../src/core/components/components.ts";
import { createDoc, createNode, type DesignDoc } from "../../../src/core/design/model.ts";
import { parseDesign } from "../../../src/core/format/parse.ts";

const folder = join(import.meta.dir, "../../../samples");

export const readSample = async (name: string): Promise<DesignDoc> => parseDesign(await Bun.file(join(folder, `${name}.slate`)).text());

/** All samples by name. */
export async function readSamples(): Promise<Array<[string, DesignDoc]>> {
  const names = [...new Bun.Glob("*.slate").scanSync({ cwd: folder })].sort().map((file) => file.replace(/\.slate$/, ""));
  return Promise.all(names.map(async (name): Promise<[string, DesignDoc]> => [name, await readSample(name)]));
}

/** Every ready-made component, one below the other. */
export function allComponents(): DesignDoc {
  const doc = createDoc("Components");
  let y = 24;
  const children = COMPONENTS.map((id) => {
    const layer = createComponentLayer(id);
    Object.assign(layer, { x: 24, y });
    y += layer.h + 24;
    return layer;
  });
  doc.root.push(createNode("frame", { name: "Components", w: 700, h: y, children }));
  return doc;
}
