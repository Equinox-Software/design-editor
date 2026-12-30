import { beforeEach, describe, expect, test } from "bun:test";
import { pageFile } from "../../src/platform/page-file.ts";

const ADDRESS = "file:///home/ann/index.html";

let steps: string[];
let permission: PermissionState;
let failing: string;

const step = async (name: string): Promise<void> => {
  steps.push(name);
  if (failing === name) throw new Error(`${name} failed`);
};
const handle = {
  name: "index.html",
  getFile: async () => new File(["<html>old</html>"], "index.html"),
  requestPermission: async () => permission,
  createWritable: async () => ({ write: () => step("write"), close: () => step("close"), abort: () => step("abort") }),
};

function usePicker(pick?: () => Promise<unknown[]>): void {
  Object.defineProperty(globalThis, "window", { value: { showOpenFilePicker: pick }, configurable: true, writable: true });
}

beforeEach(() => {
  [steps, permission, failing] = [[], "granted", ""];
  usePicker(async () => [handle]);
});

describe("the file a page was opened from", () => {
  test("can only be replaced where the browser lets a page pick files", () => {
    expect(pageFile(ADDRESS).canReplace).toBe(true);
    usePicker();
    expect(pageFile(ADDRESS)).toMatchObject({ canReplace: false, name: "index.html", path: "/home/ann/index.html" });
  });

  test("is read once the person picked it and agreed", async () => {
    expect(await pageFile(ADDRESS).open()).toBe("<html>old</html>");
    permission = "denied";
    expect(await pageFile(ADDRESS).open()).toBeNull();
  });

  test("closing the picker is no error, anything else is", async () => {
    usePicker(() => Promise.reject(new DOMException("closed", "AbortError")));
    expect(await pageFile(ADDRESS).open()).toBeNull();
    usePicker(() => Promise.reject(new Error("the disk is gone")));
    await expect(pageFile(ADDRESS).open()).rejects.toThrow("the disk is gone");
  });

  test("is replaced as a whole", async () => {
    const file = pageFile(ADDRESS);
    await file.open();
    await file.replace(new Blob(["new"]));
    expect(steps).toEqual(["write", "close"]);
  });

  test.each(["write", "close"])("keeps its old content when the %s fails", async (name) => {
    failing = name;
    const file = pageFile(ADDRESS);
    await file.open();
    await expect(file.replace(new Blob(["new"]))).rejects.toThrow(`${name} failed`);
    expect(steps.at(-1)).toBe("abort");
  });
});
