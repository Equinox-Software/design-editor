// Reads the arguments of a command: files, `--name value` and flags.

export interface Options {
  files: string[];
  values: Map<string, string>;
  flags: Set<string>;
}

const FLAGS = new Set(["write", "strict", "json", "titles", "svg", "help", "remove", "no-titles", "check", "fail-open"]);
const ALIASES: Record<string, string> = { w: "write", h: "help", o: "out" };

/** "--out=file" gives its value along; a single dash takes everything as the name. */
function splitOption(arg: string): { name: string; inline: string | undefined } {
  if (!arg.startsWith("--")) return { name: arg.slice(1), inline: undefined };
  const equals = arg.indexOf("=");
  return equals === -1 ? { name: arg.slice(2), inline: undefined } : { name: arg.slice(2, equals), inline: arg.slice(equals + 1) };
}

export function parseOptions(args: string[]): Options {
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
    const { name: written, inline } = splitOption(arg);
    const name = ALIASES[written] ?? written;
    if (FLAGS.has(name)) {
      options.flags.add(name);
      continue;
    }
    const value = inline ?? args[++index];
    if (value === undefined) throw new Error(`option --${name} needs a value`);
    options.values.set(name, value);
  }
  return options;
}
