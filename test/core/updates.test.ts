import { expect, test } from "bun:test";
import { isBranchName, isNewer, readPublished, updateAddress } from "../../src/core/product/updates.ts";

test("a repository tells where a page can read its files", () => {
  const address = (url: string, branch = "web"): string | null => updateAddress({ url, branch }, "version.json");
  const raw = "https://raw.githubusercontent.com/acme/slate/web/version.json";
  expect(address("https://github.com/acme/slate.git")).toBe(raw);
  expect(address("git@github.com:acme/slate.git")).toBe(raw);
  expect(address("https://gitlab.com/acme/tools/slate")).toBe(
    "https://gitlab.com/api/v4/projects/acme%2Ftools%2Fslate/repository/files/version.json/raw?ref=web",
  );
  expect(address("https://bitbucket.org/acme/slate.git", "builds/web")).toBe(
    "https://api.bitbucket.org/2.0/repositories/acme/slate/src/builds/web/version.json",
  );
  for (const url of ["ssh://git@git.example.com:7999/a/slate.git", "https://git.example.com/a/slate.git", "C:\\repos\\slate", ""])
    expect(address(url)).toBeNull();
  for (const branch of ["", "../main", "a b", "-f", "a//b"]) {
    expect(isBranchName(branch)).toBe(false);
    expect(address("https://github.com/acme/slate.git", branch)).toBeNull();
  }
});

test("only a later commit is newer", () => {
  const own = { commit: "a", date: "2026-12-30T10:00:00Z" };
  expect(isNewer({ commit: "b", date: "2026-12-30T12:00:00+01:00" }, own)).toBe(true);
  expect(isNewer({ commit: "b", date: "2026-12-30T10:30:00+01:00" }, own)).toBe(false);
  expect(isNewer({ ...own, date: "2027-01-01T00:00:00Z" }, own)).toBe(false);
});

test("a version file is only taken when it is whole", () => {
  const version = { commit: "b", date: "2026-12-30T12:00:00Z", sha256: "0".repeat(64), size: 5 };
  expect(readPublished({ ...version, more: 1 })).toEqual(version);
  for (const wrong of [null, "x", {}, { ...version, sha256: "0" }, { ...version, date: "soon" }, { ...version, size: "5" }])
    expect(readPublished(wrong)).toBeNull();
});
