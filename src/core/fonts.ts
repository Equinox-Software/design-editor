// The typeface of the editor, of drawn pictures and of exported documents. Inter
// and JetBrains Mono come with Slate; a person may use font files of their own
// instead, which stay in the browser and travel only with a document they export.

export type FontRole = "regular" | "bold" | "italic" | "boldItalic";
export interface FontFile {
  role: FontRole;
  /** Name of the file it came from. */
  name: string;
  data: ArrayBuffer;
}

export const FONT_ROLES: readonly FontRole[] = ["regular", "bold", "italic", "boldItalic"];

/** Family that text asks for first; it only exists while somebody uses a font of their own. */
export const OWN_FAMILY = "Slate Own";
export const FONT_STACK = `"${OWN_FAMILY}", "Inter", system-ui, -apple-system, "Segoe UI", sans-serif`;

const BUNDLED = "fonts/InterVariable.woff2";
const MAX_SIZE = 12_000_000;

/** What a font file is for, by the words type foundries put in its name. */
export function roleOf(fileName: string): FontRole {
  const isBold = /bold|black|heavy|[-_ ]bd|[-_ ][6-9]00/i.test(fileName);
  const isItalic = /italic|oblique|[-_ ](?:it|bi)\b/i.test(fileName);
  return isBold ? (isItalic ? "boldItalic" : "bold") : isItalic ? "italic" : "regular";
}

/** TrueType and OpenType files, the kinds that both browsers and LaTeX read. */
export function isFontData(data: ArrayBuffer | Uint8Array): boolean {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const tag = String.fromCharCode(...bytes.subarray(0, 4));
  return tag === "OTTO" || tag === "true" || tag === "\u0000\u0001\u0000\u0000";
}

export async function readFontFiles(files: Iterable<File>): Promise<FontFile[]> {
  const found = new Map<FontRole, FontFile>();
  for (const file of files) {
    const data = await file.arrayBuffer();
    if (!isFontData(data)) throw new Error(`${file.name} is no TrueType or OpenType font. Files that end in .ttf or .otf work`);
    if (data.byteLength > MAX_SIZE) throw new Error(`${file.name} is larger than 12 MB`);
    const role = roleOf(file.name);
    // Of several weights the plainest name wins: "Font-Bold" before "Font-ExtraBold".
    const known = found.get(role);
    if (!known || file.name.length < known.name.length) found.set(role, { role, name: file.name, data });
  }
  const all = [...found.values()];
  if (all.length > 0 && !found.has("regular")) all[0] = { ...all[0], role: "regular" };
  return all;
}

// ------------------------------------------------------------ keeping them

const STORE = "fonts";

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("slate-fonts", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "role" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function inStore<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = work(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request ? request.result : undefined);
      transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

// ------------------------------------------------------------ using them

let own: FontFile[] = [];
let faces: FontFace[] = [];
let embedded: Promise<string> | null = null;

export const ownFont = (): readonly FontFile[] => own;

const weightsOf = (role: FontRole, files: readonly FontFile[]): string => {
  if (role === "bold" || role === "boldItalic") return "600 900";
  const bold: FontRole = role === "regular" ? "bold" : "boldItalic";
  // Without a bold file the browser thickens the regular one on its own.
  return files.some((file) => file.role === bold) ? "100 500" : "400";
};
const styleOf = (role: FontRole): "italic" | "normal" => (role === "italic" || role === "boldItalic" ? "italic" : "normal");

async function use(files: FontFile[]): Promise<void> {
  const next = await Promise.all(
    files.map((file) => new FontFace(OWN_FAMILY, file.data, { weight: weightsOf(file.role, files), style: styleOf(file.role) }).load()),
  );
  for (const face of faces) document.fonts.delete(face);
  for (const face of next) document.fonts.add(face);
  faces = next;
  own = files;
  embedded = null;
}

/** Brings back the font chosen earlier. */
export async function loadOwnFont(): Promise<void> {
  const files = await inStore<FontFile[]>("readonly", (store) => store.getAll()).catch(() => undefined);
  if (files?.length) await use(files).catch(() => {});
}

/** Uses these files from now on; none goes back to the bundled font. */
export async function setOwnFont(files: FontFile[]): Promise<void> {
  await use(files);
  await inStore("readwrite", (store) => {
    store.clear();
    for (const file of files) store.put(file);
  });
}

function toDataUrl(data: ArrayBuffer, type: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(new Blob([data], { type }));
  });
}

/**
 * The font as a style sheet without addresses. A picture made from SVG may not
 * load anything, not even the fonts of the page it is drawn in.
 */
export function embeddedFont(): Promise<string> {
  embedded ??= (async () => {
    const rules = await Promise.all(
      own.map(
        async (file) =>
          `@font-face{font-family:"${OWN_FAMILY}";font-weight:${weightsOf(file.role, own)};font-style:${styleOf(file.role)};src:url(${await toDataUrl(file.data, "font/ttf")})}`,
      ),
    );
    if (rules.length === 0) {
      const response = await fetch(BUNDLED);
      if (response.ok)
        rules.push(`@font-face{font-family:"Inter";font-weight:100 900;src:url(${await toDataUrl(await response.arrayBuffer(), "font/woff2")})}`);
    }
    return rules.join("");
  })().catch(() => "");
  return embedded;
}
