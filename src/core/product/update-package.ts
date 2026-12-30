// The newest version as one signed file, for repositories that only give files
// to people who signed in: the browser downloads it, and the page reads it from
// the downloads folder, or beside itself. Pure data.

import { isNewer, PACKAGE_FILE, readPublished, type PublishedVersion, type Version } from "./updates.ts";

/** Browsers count further when a file of the same name is there already. */
const MOST_COPIES = 12;

export interface UpdatePackage {
  version: PublishedVersion;
  page: string;
  /** Of what `signedText` returns, in Base64. */
  signature: string;
}

const ALGORITHM = { name: "ECDSA", namedCurve: "P-256" };
const SIGNING = { name: "ECDSA", hash: "SHA-256" };

/** The zero byte makes git hosts treat the file as binary, so that browsers save it instead of showing it. */
const HEAD =
  '<!doctype html><meta charset="utf-8"><!--\0--><title>Slate update</title><p>Slate takes this file by itself. You can delete it afterwards.</p><script>parent.postMessage(';
const TAIL = ', "*")</script>\n';

/** A page that hands its content to the page around it. */
export const writePackage = (content: UpdatePackage): string => `${HEAD}${JSON.stringify(content).replaceAll("<", "\\u003c")}${TAIL}`;

/** What the file holds, when it has the right form. Says nothing about who made it. */
export function readPackage(raw: unknown): UpdatePackage | null {
  let content = raw;
  if (typeof raw === "string") {
    if (!raw.startsWith(HEAD) || !raw.endsWith(TAIL)) return null;
    try {
      content = JSON.parse(raw.slice(HEAD.length, -TAIL.length));
    } catch {
      return null;
    }
  }
  const { version: found, page, signature } = (content ?? {}) as Partial<UpdatePackage>;
  const version = readPublished(found);
  return version && typeof page === "string" && typeof signature === "string" ? { version, page, signature } : null;
}

const signedText = ({ commit, date, sha256, size }: PublishedVersion): Uint8Array<ArrayBuffer> =>
  new TextEncoder().encode(["slate-update", commit, date, sha256, size].join("\n"));

const toBase64 = (bytes: ArrayBuffer): string => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromBase64 = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(text), (character) => character.charCodeAt(0));

export async function createSigningKey(): Promise<JsonWebKey> {
  const { privateKey } = await crypto.subtle.generateKey(ALGORITHM, true, ["sign", "verify"]);
  return crypto.subtle.exportKey("jwk", privateKey);
}

export const publicKeyOf = ({ kty, crv, x, y }: JsonWebKey): JsonWebKey => ({ kty, crv, x, y });

export async function signVersion(version: PublishedVersion, key: JsonWebKey): Promise<string> {
  const signer = await crypto.subtle.importKey("jwk", key, ALGORITHM, false, ["sign"]);
  return toBase64(await crypto.subtle.sign(SIGNING, signer, signedText(version)));
}

/** Whether the owner of the key made this version, and the page is the one that was signed. */
export async function isGenuine({ version, page, signature }: UpdatePackage, key: JsonWebKey): Promise<boolean> {
  try {
    const verifier = await crypto.subtle.importKey("jwk", key, ALGORITHM, false, ["verify"]);
    if (!(await crypto.subtle.verify(SIGNING, verifier, fromBase64(signature), signedText(version)))) return false;
    const bytes = new TextEncoder().encode(page);
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    return bytes.length === version.size && digest.every((byte, at) => byte === Number.parseInt(version.sha256.slice(at * 2, at * 2 + 2), 16));
  } catch {
    return false;
  }
}

export const newestOf = <T extends { version: Version }>(found: T[]): T | null =>
  found.reduce<T | null>((best, next) => (best && !isNewer(next.version, best.version) ? best : next), null);

/** The names a browser gives to the first and further downloads of the file. */
export function packageNames(): string[] {
  const [name, ending] = PACKAGE_FILE.split(".");
  const copies = Array.from({ length: MOST_COPIES }, (_, index) => index + 1);
  return [PACKAGE_FILE, ...copies.map((copy) => `${name} (${copy}).${ending}`), ...copies.map((copy) => `${name}(${copy}).${ending}`)];
}

/** A folder as people write it, as the address of a page from disk. Null when it is not a full path. */
export function folderAddress(path: string): string | null {
  const slashes = path
    .trim()
    .replace(/^["']|["']$/g, "")
    .replaceAll("\\", "/");
  if (/^file:\/\/\//i.test(slashes)) return slashes.replace(/\/*$/, "/");
  const rooted = /^[A-Za-z]:\//.test(slashes) ? `/${slashes}` : slashes;
  if (!rooted.startsWith("/")) return null;
  const encoded = rooted
    .split("/")
    .map((part, index) => (index === 1 && /^[A-Za-z]:$/.test(part) ? part : encodeURIComponent(part)))
    .join("/");
  return `${rooted.startsWith("//") ? "file:" : "file://"}${encoded.replace(/\/*$/, "/")}`;
}

/** The downloads folder of the person whose home folder the page is in. */
export function guessDownloads(page: string): string | null {
  const [, home] = /^(file:\/\/\/(?:[A-Za-z]:\/)?(?:Users|home)\/[^/]+\/)/i.exec(page) ?? [];
  return home ? `${home}Downloads/` : null;
}

/** The address of a folder the way people write it. */
export const readableFolder = (address: string | null): string =>
  address ? decodeURIComponent(address.replace(/^file:\/\/(?:\/(?=[A-Za-z]:))?/i, "")).replace(/\/$/, "") : "";
