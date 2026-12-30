// Runs LaTeX on a finished document.

import { basename, join } from "node:path";

/** The first time, Tectonic fetches the packages it needs. */
const TIMEOUT = 600_000;

/** The line that says what went wrong. */
function reasonOf(output: string): string {
  const lines = output.split(/\r?\n/);
  const line = lines.find((text) => /^! /.test(text)) ?? lines.find((text) => /^error: /.test(text));
  return line?.replace(/^(?:! |error: )/, "").trim() || "LaTeX stopped without a reason";
}

/** Characters no font had, which LaTeX leaves out without failing. */
const missingCharacters = (log: string): string => [...new Set([...log.matchAll(/Missing character: There is no (\S+)/g)].map(([, char]) => char))].join("");

export async function typeset(dir: string, engine: string, signal?: AbortSignal): Promise<{ pdf: Uint8Array<ArrayBuffer>; missing: string }> {
  const isTectonic = /tectonic/i.test(basename(engine));
  const args = isTectonic
    ? ["-X", "compile", "--untrusted", "--keep-logs", "report.tex"]
    : ["-no-shell-escape", "-interaction=nonstopmode", "-halt-on-error", "report.tex"];
  // The contents and the number of pages are only known after a first pass; Tectonic repeats on its own.
  for (let pass = 0; pass < (isTectonic ? 1 : 3); pass += 1) {
    const work = Bun.spawn([engine, ...args], {
      cwd: dir,
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
      windowsHide: true,
      // Keeps LaTeX from reading or writing files outside of its folder.
      env: { ...process.env, openin_any: "p", openout_any: "p" },
      signal: AbortSignal.any([AbortSignal.timeout(TIMEOUT), ...(signal ? [signal] : [])]),
    });
    const [out, err] = await Promise.all([new Response(work.stdout).text(), new Response(work.stderr).text()]);
    if ((await work.exited) !== 0) throw new Error(work.signalCode ? "LaTeX took too long" : reasonOf(`${out}\n${err}`));
  }
  const log = await Bun.file(join(dir, "report.log"))
    .text()
    .catch(() => "");
  return { pdf: new Uint8Array(await Bun.file(join(dir, "report.pdf")).arrayBuffer()), missing: missingCharacters(log) };
}
