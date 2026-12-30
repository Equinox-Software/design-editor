// Typesets a design as a PDF with the LaTeX of this machine.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FONT_ROLES, type FontRole, isFontData } from "../../src/core/design/fonts.ts";
import { reportToTex } from "../../src/exchange/documents/report-tex.ts";
import { embeddedFile } from "../assets.ts";
import { typeset } from "./latex.ts";
import { type DocumentRequest, pageMarks } from "./marks.ts";
import type { PageMarks, PrintFonts, PrintPicture } from "../../src/exchange/documents/print-report.ts";

const PNG = [0x89, 0x50, 0x4e, 0x47];

const FONTS = join(import.meta.dir, "../../fonts");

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

/** Makes the PDF of a form with `report` (JSON), one PNG per frame and own fonts. */
export async function makePdf(form: FormData, engine: string, root: string, signal?: AbortSignal): ReturnType<typeof typeset> {
  const dir = await mkdtemp(join(tmpdir(), "slate-document-"));
  try {
    const input = JSON.parse(String(form.get("report"))) as DocumentRequest;
    await writeFiles(dir, form, input, await pageMarks(input, root));
    return await typeset(dir, engine, signal);
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
