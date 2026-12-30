import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import {
  createSigningKey,
  folderAddress,
  guessDownloads,
  isGenuine,
  packageNames,
  publicKeyOf,
  readableFolder,
  readPackage,
  signVersion,
  type UpdatePackage,
  writePackage,
} from "../../src/core/product/update-package.ts";
import { awaitPackage } from "../../src/features/updates/await-package.ts";

const own = { commit: "own", date: "2026-12-29T10:00:00Z" };
const key = await createSigningKey();

async function signed(commit: string, date = "2026-12-30T10:00:00Z", signer = key): Promise<UpdatePackage> {
  const page = `<html>${commit} \u2028 ü </html>`;
  const version = { commit, date, sha256: createHash("sha256").update(page).digest("hex"), size: Buffer.byteLength(page) };
  return { version, page, signature: await signVersion(version, signer) };
}

test("a package comes back whole, as a file and as the message it hands over", async () => {
  const content = await signed("new");
  const text = writePackage(content);
  expect(readPackage(text)).toEqual(content);
  const [, handedOver] = /postMessage\((.+), "\*"\)<\/script>/s.exec(text)!;
  expect(handedOver).not.toContain("<");
  expect(readPackage(JSON.parse(handedOver))).toEqual(content);
  for (const other of [undefined, "", "<html>", {}, { ...content, page: 1 }, text.slice(0, -9)]) expect(readPackage(other)).toBeNull();
});

test("only what the owner of the key signed is genuine", async () => {
  const content = await signed("new");
  const open = publicKeyOf(key);
  expect(open).not.toHaveProperty("d");
  expect(await isGenuine(content, open)).toBe(true);
  expect(await isGenuine({ ...content, page: content.page.replace("new", "bad") }, open)).toBe(false);
  expect(await isGenuine({ ...content, version: { ...content.version, date: "2099-01-01T00:00:00Z" } }, open)).toBe(false);
  expect(await isGenuine({ ...content, signature: "?" }, open)).toBe(false);
  expect(await isGenuine(await signed("new", undefined, await createSigningKey()), open)).toBe(false);
});

test("folders are found however they are written", () => {
  const address = "file:///C:/Users/a%20person/Downloads/";
  for (const path of ["C:\\Users\\a person\\Downloads", "C:/Users/a person/Downloads/", '"C:\\Users\\a person\\Downloads"', address])
    expect(folderAddress(path)).toBe(address);
  expect(folderAddress("/home/me/Downloads")).toBe("file:///home/me/Downloads/");
  expect(folderAddress("\\\\server\\share")).toBe("file://server/share/");
  for (const path of ["", "Downloads"]) expect(folderAddress(path)).toBeNull();
  expect([readableFolder(address), readableFolder("file:///home/me/Downloads/"), readableFolder(null)]).toEqual([
    "C:/Users/a person/Downloads",
    "/home/me/Downloads",
    "",
  ]);
  expect(guessDownloads("file:///C:/Users/me/Desktop/slate/index.html")).toBe("file:///C:/Users/me/Downloads/");
  expect(guessDownloads("file:///home/me/index.html")).toBe("file:///home/me/Downloads/");
  expect(guessDownloads("file:///C:/dev/slate/index.html")).toBeNull();
  expect(packageNames()).toContain("slate-update (1).html");
});

test("waits for a download and takes only a genuine one", async () => {
  const [old, newer, foreign] = await Promise.all([
    signed("old", "2026-12-28T10:00:00Z"),
    signed("new"),
    signed("foreign", "2099-01-01T00:00:00Z", await createSigningKey()),
  ]);
  const run = async (before: unknown[], after: unknown[], stop = new AbortController()): Promise<string | undefined> => {
    let files = before;
    let looks = 0;
    const found = await awaitPackage({
      own,
      folders: ["file:///d/"],
      key: publicKeyOf(key),
      signal: stop.signal,
      timing: { every: 1, atMost: 60 },
      download: () => expect(looks).toBe(1),
      async read() {
        looks += 1;
        if (looks > 3) files = after;
        return files;
      },
    });
    return found?.version.commit;
  };
  expect(await run([], [newer])).toBe("new");
  expect(await run([old], [old, newer, foreign])).toBe("new");
  expect(await run([], [old])).toBe("old");
  expect(await run([old], [old])).toBeUndefined();
  expect(await run([newer], [newer])).toBe("new");
  expect(await run([], [foreign])).toBeUndefined();
  const stopped = new AbortController();
  stopped.abort();
  expect(await run([newer], [newer], stopped)).toBeUndefined();
});
