// Read-only files embedded into a compiled Slate executable with
// `bun build --compile --asset <dir>`. In normal development the same code
// falls back to the repository's files on disk.

type EmbeddedBlob = Blob & { name?: string };

interface AssetEntry {
  path: string;
  file: EmbeddedBlob;
}

function relativeName(name: string): string {
  const normalized = name.replaceAll("\\", "/").replace(/^\.?\//, "");
  const match = normalized.match(/(?:^|\/)assets\/(.+)$/);
  return match ? match[1] : normalized;
}

let entries: AssetEntry[] | null = null;

function embeddedEntries(): AssetEntry[] {
  if (entries) return entries;
  entries = [];
  const files = (Bun as unknown as { embeddedFiles?: unknown }).embeddedFiles;
  if (!Array.isArray(files)) return entries;
  for (const file of files as EmbeddedBlob[]) {
    if (typeof file?.name !== "string" || typeof file.text !== "function") continue;
    entries.push({ path: relativeName(file.name), file });
  }
  return entries;
}

/** Whether this process runs from a compiled executable with embedded assets. */
export function isPackaged(): boolean {
  return embeddedEntries().length > 0;
}

/** One embedded file by its path inside the asset folder, e.g. "index.html". */
export function embeddedFile(path: string): EmbeddedBlob | null {
  const wanted = path.replaceAll("\\", "/").replace(/^\/+/, "");
  return embeddedEntries().find((entry) => entry.path === wanted)?.file ?? null;
}

export async function embeddedText(path: string): Promise<string | null> {
  const file = embeddedFile(path);
  return file ? await file.text() : null;
}

export async function embeddedBytes(path: string): Promise<Uint8Array | null> {
  const file = embeddedFile(path);
  return file ? new Uint8Array(await file.arrayBuffer()) : null;
}

/** File names directly inside an embedded folder, e.g. "README.md" in "docs". */
export function embeddedDir(dir: string): string[] {
  const prefix = `${dir.replace(/^\/+|\/+$/g, "")}/`;
  return embeddedEntries()
    .map((entry) => entry.path)
    .filter((path) => path.startsWith(prefix) && !path.slice(prefix.length).includes("/"))
    .map((path) => path.slice(prefix.length));
}
