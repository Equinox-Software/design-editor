// The screens of a connected codebase: Java pages, JSONForms forms and React
// components, found and drawn in place. Nothing is copied from the codebase or
// written to it.

import { createDoc, type DesignDoc, type DesignNode } from "../src/core/design/model.ts";
import { parseUiSchema } from "../src/core/jsonforms/bundle.ts";
import { drawForm } from "../src/core/jsonforms/form-layout.ts";
import { appLook } from "./app-look.ts";
import { arrangeScreens } from "./arrange.ts";
import type { CodeScreen } from "./code-screen.ts";
import { findForms, type Form } from "./forms.ts";
import { drawPage } from "./java/draw/draw-page.ts";
import { JavaProject } from "./java/java-project.ts";
import { PHONE, type ScreenSize } from "./java/widgets.ts";
import { listFiles } from "./listing.ts";
import { messageLanguages, messagesFor } from "./messages.ts";
import { namePages } from "./page-names.ts";
import { DrawnPictures, findPicture, pngSize } from "./pictures.ts";
import { drawReactScreen } from "./react/draw/screen.ts";
import { findReactScreens, REACT_FILE, type ReactScreen } from "./react/find.ts";
import { SourceFiles } from "./source-files.ts";

export interface CodeScreens {
  screens: CodeScreen[];
  /** Languages the texts exist in, besides the default ones. */
  languages: string[];
}

interface FailedScreen {
  name: string;
  reason: string;
}

export class Codebase {
  private constructor(
    private readonly files: SourceFiles,
    private readonly language: string,
    private readonly java: JavaProject,
    private readonly hasMenu: boolean,
    private readonly pages: CodeScreen[],
    private readonly forms: Form[],
    private readonly react: ReactScreen[],
  ) {}

  static async open(root: string, language: string): Promise<Codebase> {
    const { paths, candidates, hasMenu } = await listFiles(root);
    const files = new SourceFiles(root, paths);
    const java: JavaProject = new JavaProject(files, candidates, language, (path, loader) => {
      const file = findPicture(paths, path, java.fileOf(loader));
      return file ? pngSize(files.fullPath(file)) : null;
    });
    const pages = namePages(java.pages());
    const components = paths.filter((path) => REACT_FILE.test(path));
    const react = await Promise.all(components.map(async (file) => findReactScreens(file, await files.textLater(file))));
    return new Codebase(files, language, java, hasMenu, pages, findForms(paths), react.flat());
  }

  isStale(): boolean {
    return this.files.isStale();
  }

  private screens(): Array<CodeScreen | Form | ReactScreen> {
    return [...this.pages, ...this.forms, ...this.react];
  }

  list(): CodeScreens {
    const screens = this.screens().map(({ id, name, module, kind, file }): CodeScreen => ({ id, name, module, kind, file }));
    screens.sort((a, b) => a.module.localeCompare(b.module) || a.name.localeCompare(b.name));
    return { screens, languages: messageLanguages(this.files.paths) };
  }

  /** Draws screens as a design; the ones that cannot be drawn are named instead. */
  async draw(ids: string[], name: string, size: ScreenSize = PHONE): Promise<{ doc: DesignDoc; failed: FailedScreen[] }> {
    const doc = createDoc(name);
    const failed: FailedScreen[] = [];
    const messages: Record<string, string> = {};
    const pictures = new DrawnPictures(this.files);
    const look = appLook({ files: this.files, java: this.java, pages: this.pages, hasMenu: this.hasMenu }, size, pictures);
    const drawScreen = (screen: CodeScreen): DesignNode => {
      if (screen.kind === "page") return drawPage(this.java.render(screen.id, size), screen.name, look);
      if (screen.kind === "form") return this.drawForm(screen as Form, messages);
      return drawReactScreen(screen as ReactScreen, messagesFor(this.files, screen.file, this.language), size, (src) =>
        pictures.addReferenced(src, screen.file),
      );
    };
    const all = new Map(this.screens().map((screen) => [screen.id, screen]));
    for (const id of ids) {
      const screen = all.get(id);
      if (!screen) {
        failed.push({ name: id, reason: "not in the codebase" });
        continue;
      }
      try {
        doc.root.push(Object.assign(drawScreen(screen), { source: id }));
      } catch (error) {
        failed.push({ name: screen.name, reason: error instanceof Error ? error.message : String(error) });
      }
      // Drawing is plain computation; other requests get their turn in between.
      await Bun.sleep(0);
    }
    arrangeScreens(doc.root);
    if (Object.keys(messages).length > 0) doc.jsonforms = { messages };
    if (Object.keys(pictures.images).length > 0) doc.images = pictures.images;
    return { doc, failed };
  }

  /** Adds the texts the form uses to `used`. */
  private drawForm(form: Form, used: Record<string, string>): DesignNode {
    const uiSchema = parseUiSchema(this.files.text(form.file));
    const dataSchema = form.schema ? (JSON.parse(this.files.text(form.schema)) as unknown) : undefined;
    const messages = messagesFor(this.files, form.file, this.language);
    const node = drawForm(form.name, uiSchema, { dataSchema, messages });
    for (const [, key] of JSON.stringify([uiSchema, dataSchema]).matchAll(/\$\{([^}]+)\}/g)) if (messages[key] !== undefined) used[key] = messages[key];
    return node;
  }
}

const opened = new Map<string, { codebase: Promise<Codebase>; at: number }>();
const LIST_AGE = 60_000;

/** The scanned codebase, kept until one of its files changes; new files are noticed after a minute or on demand. */
export async function openCodebase(root: string, language: string, isFresh = false): Promise<Codebase> {
  const key = `${root}\n${language}`;
  const known = opened.get(key);
  if (known && !isFresh && Date.now() - known.at < LIST_AGE) {
    const codebase = await known.codebase;
    if (!codebase.isStale()) return codebase;
  }
  const codebase = Codebase.open(root, language);
  opened.set(key, { codebase, at: Date.now() });
  codebase.catch(() => opened.delete(key));
  // Sources of many repositories would add up in a server that runs for days.
  if (opened.size > 4) opened.delete(opened.keys().next().value!);
  return codebase;
}
