// The pictures code names, loads or paints.

import { type Picture, UNKNOWN_PICTURE } from "../widgets.ts";
import type { Machine } from "./machine.ts";
import { type ClassInfo, ClassRef, type Color, isTagged, type Value } from "./values.ts";

const IMAGE_FILE = /\.(png|jpe?g|gif|svg)$/i;
export const IMAGE_MAKER = /image|icon|picture|logo|rectangle/i;

/** "getLogo" most likely returns logo.png. */
export const pictureNamed = (label: string): Picture => {
  const name = label.replace(/^(get|load|create)(?=[A-Z])/, "").replace(/^./, (first) => first.toLowerCase());
  return /^\w+$/.test(name) ? { t: "picture", file: { path: `${name}.png`, loader: "" }, paint: null } : UNKNOWN_PICTURE;
};

/** What a call outside the sources makes of the pictures, paths and colors it is given. */
export function pictureFrom(machine: Machine, name: string, args: Value[], target: Value, cls: ClassInfo): Picture | null {
  const known = args.find((arg) => isTagged(arg, "picture"));
  if (known) return known;
  const path = args.find((arg): arg is string => typeof arg === "string" && IMAGE_FILE.test(arg));
  if (path !== undefined) return loadPicture(machine, path, target instanceof ClassRef && target.info ? target.info : cls);
  const color = args.find((arg): arg is Color => isTagged(arg, "color"));
  if (!color || !IMAGE_MAKER.test(name)) return null;
  const last = args.at(-1);
  const arc = typeof last === "number" ? last : last === true ? 22 : 0;
  return { t: "picture", file: null, paint: { color: color.hex, radius: arc / 2 } };
}

function loadPicture({ sources, page }: Machine, path: string, loader: ClassInfo): Picture {
  const file = { path, loader: `${loader.file.package}.${loader.decl.name}` };
  const picture: Picture = { t: "picture", file, size: sources.pictureSize(file.path, file.loader), paint: null };
  page.loaded = { picture, count: page.loaded.count + 1 };
  return picture;
}
