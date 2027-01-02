// Names of the generated code, made from what people wrote in the design.

const LETTERS: Record<string, string> = { ä: "ae", ö: "oe", ü: "ue", Ä: "Ae", Ö: "Oe", Ü: "Ue", ß: "ss" };

/** The words of a text in plain letters: "Größe 2 wählen" becomes ["Groesse", "2", "waehlen"]. */
export function wordsOf(text: string): string[] {
  return text
    .normalize("NFC")
    .replace(/[äöüÄÖÜß]/g, (letter) => LETTERS[letter])
    .replace(/['’]/g, "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
}

const capitalized = (word: string): string => word[0].toUpperCase() + word.slice(1);

export const pascalCase = (text: string): string => wordsOf(text).map(capitalized).join("");

export function camelCase(text: string): string {
  const name = pascalCase(text);
  return name && name[0].toLowerCase() + name.slice(1);
}

export const kebabCase = (text: string): string => wordsOf(text).join("-").toLowerCase();

/** Numbers a name that is already taken, and remembers the answer. */
export function uniqueName(wanted: string, taken: Set<string>, separator = ""): string {
  let name = wanted;
  for (let count = 2; taken.has(name); count += 1) name = `${wanted}${separator}${count}`;
  taken.add(name);
  return name;
}

/** A length without the noise of computed numbers. */
export const rounded = (value: number): number => Math.round(value * 100) / 100;
