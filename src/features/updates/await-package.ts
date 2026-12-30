// Finds the newest version among the files on disk, and waits for the browser to save it.

import { isGenuine, newestOf, packageNames, readPackage, type UpdatePackage } from "../../core/product/update-package.ts";
import { isNewer, type Version } from "../../core/product/updates.ts";

export type ReadFiles = (addresses: string[]) => Promise<unknown[]>;

/** The packages that the owner of the key made. */
export async function readGenuine(addresses: string[], key: JsonWebKey, read: ReadFiles): Promise<UpdatePackage[]> {
  const found = (await read(addresses)).map(readPackage).filter((content) => content !== null);
  const genuine = await Promise.all(found.map((content) => isGenuine(content, key)));
  return found.filter((_, index) => genuine[index]);
}

export interface AwaitPackageOptions {
  own: Version;
  /** Addresses of the folders to look in. */
  folders: string[];
  key: JsonWebKey;
  /** Starts the download, once it is known which files are there already. */
  download(): void;
  read: ReadFiles;
  signal: AbortSignal;
  timing?: { every: number; atMost: number };
}

const TIMING = { every: 1000, atMost: 180_000 };
const signaturesOf = (found: UpdatePackage[]): string =>
  found
    .map(({ signature }) => signature)
    .sort()
    .join("\n");

/** The newest version once a download arrived; null when none did and no newer one is there. */
export async function awaitPackage({ own, folders, key, download, read, signal, timing = TIMING }: AwaitPackageOptions): Promise<UpdatePackage | null> {
  const addresses = [...new Set(folders)].flatMap((folder) => packageNames().map((name) => folder + encodeURIComponent(name)));
  let found = await readGenuine(addresses, key, read);
  const before = signaturesOf(found);
  download();
  const end = Date.now() + timing.atMost;
  while (!signal.aborted && Date.now() < end && signaturesOf(found) === before) {
    await new Promise((done) => setTimeout(done, timing.every));
    found = await readGenuine(addresses, key, read);
  }
  const newest = newestOf(found);
  if (signal.aborted || !newest) return null;
  return signaturesOf(found) !== before || isNewer(newest.version, own) ? newest : null;
}
