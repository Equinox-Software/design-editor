// Typesets the design as a PDF with the LaTeX of this machine, every page marked
// with the project, its version, the export date and the page number.
//
//   GET  /api/document   which LaTeX there is
//   POST /api/document   a form with `report` (JSON), one PNG per frame and own fonts → PDF

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { embeddedFile } from "../workspace/assets.ts";
import { isLocalRequest } from "./local-requests.ts";
import { projectFileAt, projectHistory } from "../workspace/versions.ts";
import { projectsRoot } from "../workspace/files.ts";
import { parseDesign } from "../src/core/format/parse.ts";
import { serializeDesign } from "../src/core/format/serialize.ts";
import { FONT_ROLES, isFontData, type FontRole } from "../src/core/fonts.ts";
import type { MapArea } from "../src/exchange/screen-map.ts";
import { reportToTex, type PageMarks, type PrintFonts, type PrintPicture, type PrintReport } from "../src/exchange/report-tex.ts";

export interface DocumentRequest {
  report: PrintReport;
  /** Where the design is kept; null for one that is only in the browser. */
  source: { project: string; path: string } | null;
  /** The design as text, to tell whether it is still the saved version. */
  text: string;
  /** Sizes of the pictures sent along, by the name of their field. */
  pictures: Record<string, { w: number; h: number; areas?: MapArea[] }>;
}

const ENGINES = ["tectonic", "xelatex", "lualatex"];
/** The first time, Tectonic fetches the packages it needs. */
const TIMEOUT = 600_000;
const PNG = [0x89, 0x50, 0x4e, 0x47];

/** The LaTeX to use; `SLATE_LATEX` may name another one. */
export function findLatex(env: Record<string, string | undefined> = process.env): string | null {
  if (env.SLATE_LATEX) return Bun.which(env.SLATE_LATEX, { PATH: env.PATH }) ?? null;
  return ENGINES.map((name) => Bun.which(name, { PATH: env.PATH })).find((path) => path !== null) ?? null;
}

/** The design as Slate writes it, so that only its content counts. */
function canonical(text: string): string {
  try {
    return serializeDesign(parseDesign(text));
  } catch {
    return text;
  }
}

export async function pageMarks({ source, report, text }: DocumentRequest, root: string, now = new Date()): Promise<PageMarks> {
  const exported = now.toLocaleString("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(" at ", ", ");
  const unsaved = { project: source?.project ?? report.title, version: "unsaved", versionNote: "", exported };
  if (!source) return unsaved;
  const [entry] = await projectHistory(root, source.project, source.path, 1);
  if (!entry) return unsaved;
  const saved = await projectFileAt(root, source.project, entry.hash, source.path).catch(() => null);
  const isSaved = saved !== null && canonical(saved) === canonical(text);
  const day = new Date(entry.date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  return {
    ...unsaved,
    version: `${entry.short}${isSaved ? "" : " + changes"}`,
    versionNote: `${entry.subject}, ${day}${isSaved ? "" : ", with changes that are not saved"}`,
  };
}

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
  let output: string;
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
    output = `${out}\n${err}`;
    if ((await work.exited) !== 0) throw new Error(work.signalCode ? "LaTeX took too long" : reasonOf(output));
  }
  const log = await Bun.file(join(dir, "report.log"))
    .text()
    .catch(() => "");
  return { pdf: new Uint8Array(await Bun.file(join(dir, "report.pdf")).arrayBuffer()), missing: missingCharacters(log) };
}

const FONTS = join(import.meta.dir, "../fonts");
const BUNDLED: PrintFonts = {
  regular: "Inter-Regular.ttf",
  bold: "Inter-SemiBold.ttf",
  italic: "Inter-Italic.ttf",
  boldItalic: "Inter-SemiBoldItalic.ttf",
  mono: "JetBrainsMono-Regular.ttf",
};

/** Puts the fonts beside the document: those sent along, else the ones of Slate. */
async function writeFonts(dir: string, form: FormData): Promise<PrintFonts> {
  const own: Partial<Record<FontRole, string>> = {};
  for (const role of FONT_ROLES) {
    const sent = form.get(`font-${role}`);
    if (!(sent instanceof Blob)) continue;
    const data = new Uint8Array(await sent.arrayBuffer());
    if (!isFontData(data)) throw new Error("Fonts have to be TrueType or OpenType files");
    own[role] = `own-${role}.${data[0] === 0x4f ? "otf" : "ttf"}`;
    await Bun.write(join(dir, own[role]), data);
  }
  const fonts: PrintFonts = own.regular ? { ...own, regular: own.regular, mono: BUNDLED.mono } : BUNDLED;
  for (const file of Object.values(BUNDLED))
    if (Object.values(fonts).includes(file)) await Bun.write(join(dir, file), embeddedFile(`fonts/${file}`) ?? Bun.file(join(FONTS, file)));
  return fonts;
}

async function writeFiles(dir: string, form: FormData, request: DocumentRequest, marks: PageMarks): Promise<void> {
  const pictures = new Map<string, PrintPicture>();
  for (const [key, { w, h, areas }] of Object.entries(request.pictures)) {
    const sent = form.get(key);
    if (!(sent instanceof Blob) || !(w > 0) || !(h > 0)) continue;
    const data = new Uint8Array(await sent.arrayBuffer());
    if (!PNG.every((byte, index) => data[index] === byte)) throw new Error("Pictures have to be PNG files");
    const file = `picture-${pictures.size + 1}.png`;
    await Bun.write(join(dir, file), data);
    pictures.set(key, { file, w: Number(w), h: Number(h), areas });
  }
  await Bun.write(join(dir, "report.tex"), reportToTex(request.report, marks, pictures, await writeFonts(dir, form)));
}

export async function handleDocumentRequest(
  request: Request,
  { address, root = projectsRoot(), engine = findLatex() }: { address: string | null; root?: string; engine?: string | null },
): Promise<Response | null> {
  if (new URL(request.url).pathname !== "/api/document") return null;
  if (!isLocalRequest(request, address)) return Response.json({ error: "Documents can only be typeset from the machine the editor runs on" }, { status: 403 });
  if (request.method === "GET") return Response.json({ engine: engine && basename(engine).replace(/\.exe$/i, "") });
  if (request.method !== "POST") return new Response("Not found", { status: 404 });
  if (!engine) return Response.json({ error: "No LaTeX was found on this machine" }, { status: 501 });
  const dir = await mkdtemp(join(tmpdir(), "slate-document-"));
  try {
    const form = await request.formData();
    const input = JSON.parse(String(form.get("report"))) as DocumentRequest;
    await writeFiles(dir, form, input, await pageMarks(input, root));
    const { pdf, missing } = await typeset(dir, engine, request.signal);
    return new Response(pdf, { headers: { "content-type": "application/pdf", "cache-control": "no-store", "x-slate-missing": encodeURIComponent(missing) } });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
