// What the classes of the Java, SWT and JFace libraries do, as far as a page shows it.

import { SWT } from "../swt.ts";
import { gridData, layoutOf } from "../widgets.ts";
import { isNull, negate } from "./operators.ts";
import { formatText, stringUtils } from "./text-calls.ts";
import { Bundle, isTagged, shown, Unknown, type Value } from "./values.ts";

/** Getters that only unwrap what they are called on. */
export const UNWRAPS =
  /^(getValue|get|toString|orElse|intValue|trim|concat|stripTrailingZeros|toPlainString|toUpperCase|toLowerCase|getInstance|getModel|name|formatted)$/;

const hex = (parts: number[]): string =>
  `#${parts
    .slice(0, 3)
    .map((part) =>
      Math.max(0, Math.min(255, Math.round(part)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")
    .toUpperCase()}`;

/** A new object of a library class; null for a class nothing is known about. */
export function libraryObject(type: string, args: Value[]): Value {
  const numbers = args.filter((arg) => typeof arg === "number");
  switch (type) {
    case "GridData": {
      const data = gridData(false);
      if (args.length >= 4) Object.assign(data, { hAlign: args[0], vAlign: args[1], hGrab: args[2] === true, vGrab: args[3] === true });
      if (args.length === 6 && numbers.length >= 2) Object.assign(data, { hSpan: args[4], vSpan: args[5] });
      return data;
    }
    case "GridLayout":
      return { ...layoutOf("grid", 5), columns: numbers[0] ?? 1, equal: args[1] === true };
    case "FillLayout":
      return { ...layoutOf("fill", 0, 0), vertical: args[0] === SWT.VERTICAL };
    case "RowLayout":
      return { ...layoutOf("row", 3, 3), vertical: args[0] === SWT.VERTICAL };
    case "StackLayout":
      return layoutOf("stack", 0, 0);
    case "Color":
    case "RGB":
      return numbers.length >= 3 ? { t: "color", hex: numbers[3] === 0 ? "none" : hex(numbers) } : new Unknown(type);
    case "Font":
    case "FontData":
      return { t: "font", size: numbers[0] ?? 14, style: numbers[1] ?? 0 };
    case "String":
      return typeof args[0] === "string" ? args[0] : "";
    case "StringBuilder":
    case "StringBuffer":
    case "StringJoiner":
      return { t: "builder", text: typeof args[0] === "string" && type !== "StringJoiner" ? args[0] : "" };
    case "BigDecimal":
    case "BigInteger":
      return Number(args[0]) || 0;
    case "ArrayList":
    case "LinkedList":
    case "HashSet":
    case "LinkedHashSet":
      return args[0] instanceof Unknown ? args[0] : Array.isArray(args[0]) ? [...args[0]] : [];
    case "ActionConfiguration":
      return { t: "action", id: shown(args[0]), title: "", picture: null, visible: true, enabled: true, isInMenu: false };
    default:
      return null;
  }
}

/** A static method of a library class. `messages` reads the texts of a resource bundle. */
export function staticCall(type: string, name: string, args: Value[], messages: (bundle: string) => Record<string, string> | null | undefined): Value {
  switch (type) {
    case "GridDataFactory":
      if (name === "createFrom" && isTagged(args[0], "gridData")) return { t: "factory", of: { ...args[0] } };
      return { t: "factory", of: gridData(name === "fillDefaults") };
    case "GridLayoutFactory":
      if (name === "createFrom" && isTagged(args[0], "layout")) return { t: "factory", of: { ...args[0] } };
      return { t: "factory", of: layoutOf("grid", name === "fillDefaults" ? 0 : 5) };
    case "String":
    case "MessageFormat":
      return name === "format" ? formatText(args) : name === "valueOf" ? shown(args[0]) : new Unknown(name);
    case "StringUtils":
      return stringUtils(name, args);
    case "Arrays":
    case "List":
    case "Set":
      return name === "asList" || name === "of" ? (args.length === 1 && Array.isArray(args[0]) ? args[0] : args) : new Unknown(name);
    case "ResourceBundle":
      return typeof args[0] === "string" ? new Bundle(messages(args[0]) ?? {}) : new Unknown(name);
    case "Collections":
      return name.startsWith("empty") ? [] : new Unknown(name);
    case "Math": {
      const work = (Math as unknown as Record<string, unknown>)[name];
      const numbers = args.filter((arg) => typeof arg === "number");
      return typeof work === "function" && numbers.length > 0 ? (work as (...values: number[]) => number)(...numbers) : new Unknown(name);
    }
    case "Integer":
    case "BigDecimal":
    case "Double":
      return typeof args[0] === "number"
        ? args[0]
        : typeof args[0] === "string" && args[0] !== "" && !Number.isNaN(Number(args[0]))
          ? Number(args[0])
          : new Unknown(name);
    case "Boolean":
      return name === "valueOf" ? (args[0] ?? false) : new Unknown(name);
    case "Objects":
      if (name === "isNull") return isNull(args[0]);
      if (name === "nonNull") return negate(isNull(args[0]));
      return name === "requireNonNull" ? args[0] : new Unknown(name);
    case "Optional":
      return args[0] ?? new Unknown(name);
    default:
      return new Unknown(UNWRAPS.test(name) ? type : name);
  }
}

/** `run` calls the code a list is given, such as the one for each item. */
export function listCall(list: Value[], name: string, args: Value[], run: (code: Value, args: Value[]) => Value): Value {
  switch (name) {
    case "add":
      list.push(args.at(-1));
      return true;
    case "addAll":
      if (Array.isArray(args[0])) list.push(...args[0]);
      return true;
    case "get":
      return typeof args[0] === "number" ? (list[args[0]] ?? new Unknown("")) : new Unknown("");
    case "size":
      return list.length;
    case "isEmpty":
      return list.length === 0;
    case "contains":
      return list.includes(args[0]);
    case "clear":
      list.length = 0;
      return undefined;
    case "forEach":
      for (const item of list.slice(0, 60)) run(args[0], [item]);
      return undefined;
    case "stream":
    case "toList":
    case "iterator":
      return list;
    case "filter":
      return list.filter((item) => run(args[0], [item]) !== false);
    case "map":
      return list.map((item) => run(args[0], [item]));
    case "collect":
      return list;
    default:
      return new Unknown(name);
  }
}
