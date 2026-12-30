// Writes a report as LaTeX for XeTeX or LuaTeX. Everything that comes from a
// design goes through `tex`, so that no text of it can act as a command.

import type { FontRole } from "../../core/design/fonts.ts";
import {
  captionOf,
  reportSummary,
  type Report,
  type ReportCover,
  type ReportNote,
  type ReportScreen,
  type ReportState,
  type ReportStory,
  type StateChanges,
} from "./report.ts";
import type { MapArea } from "../diagrams/screen-map-picture.ts";

export type PrintState = Omit<ReportState, "picture">;
export type PrintScreen = Omit<ReportScreen, "states"> & { states: PrintState[] };
/** A report whose pictures are files beside it. */
export type PrintReport = Omit<Report, "screens" | "map"> & { screens: PrintScreen[] };

/** What every page is marked with. */
export interface PageMarks {
  project: string;
  /** The short hash, or that there is none. */
  version: string;
  /** What the version is about, for the first page. */
  versionNote: string;
  exported: string;
}

export interface PrintPicture {
  file: string;
  /** Size it was drawn at, in pixels of the design. */
  w: number;
  h: number;
  /** The screens on a map, which lead to their pages. */
  areas?: MapArea[];
}

/** Pictures by frame id, and the navigation under `FLOW_PICTURE`. */
export type PrintPictures = ReadonlyMap<string, PrintPicture>;
export const FLOW_PICTURE = "flow";
/** Name of the picture of a screen's states, by the frame of its first one. */
/** Name of the picture of where a screen sits, by the same frame. */
export const placePicture = (frameId: string): string => `place-${frameId}`;
export const stateFlowPicture = (frameId: string): string => `states-${frameId}`;

/** Font files beside the document, by style; only the regular one has to be there. */
export type PrintFonts = Partial<Record<FontRole, string>> & { regular: string; mono: string };

const TEXT_WIDTH = 170;
const MAX_HEIGHT = 205;
const COLUMN_GAP = 6;
const MM_PER_PX = 25.4 / 96;

const SPECIAL: Record<string, string> = {
  "\\": "\\textbackslash{}",
  "{": "\\{",
  "}": "\\}",
  $: "\\$",
  "&": "\\&",
  "#": "\\#",
  "%": "\\%",
  _: "\\_",
  "^": "\\textasciicircum{}",
  "~": "\\textasciitilde{}",
};

export const tex = (text: string): string =>
  String(text)
    // eslint-disable-next-line no-control-regex -- TeX stops at control characters.
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f\ufffe\uffff]/g, "")
    .replace(/[\\{}$&#%_^~]/g, (char) => SPECIAL[char])
    .replace(/\s+/g, " ");

const texLines = (text: string): string =>
  text
    .split("\n")
    .map((line) => tex(line).trim())
    .filter(Boolean)
    .join("\\newline ");

const mm = (value: number): string => `${Math.round(value * 100) / 100}mm`;

/** A link when the address is one for a browser, else only its text. */
function link(address: string, text: string): string {
  if (!/^(?:https?:\/\/|mailto:)/i.test(address)) return text;
  const safe = address.replace(/[\s\\{}^`"<>|]/g, (char) => encodeURIComponent(char)).replace(/[%#&_~$]/g, (char) => `\\${char}`);
  return `\\href{${safe.replace(/\\~/g, "\\string~").replace(/\\\$/g, "\\string$")}}{${text}}`;
}

const INLINE = /\*\*(.+?)\*\*|__(.+?)__|`([^`]+)`|(?<![*\w])\*([^*\s][^*]*)\*|!?\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g;

/** Bold, italic, code and links of a line of Markdown. */
function inline(text: string): string {
  let out = "";
  let at = 0;
  for (const match of text.matchAll(INLINE)) {
    out += tex(text.slice(at, match.index));
    const [whole, strong, alsoStrong, code, emphasis, label, target] = match;
    if (strong ?? alsoStrong) out += `\\textbf{${inline(strong ?? alsoStrong)}}`;
    else if (code) out += `\\texttt{${tex(code)}}`;
    else if (emphasis) out += `\\emph{${inline(emphasis)}}`;
    else out += link(target, tex(label || target));
    at = match.index + whole.length;
  }
  return out + tex(text.slice(at));
}

const codeBlock = (lines: string[]): string =>
  `\\begin{quote}\\ttfamily\\small\\raggedright ${lines.map((line) => line.replace(/\t/g, "  ").split(" ").map(tex).join("~") || "~").join("\\\\*\n")}\\end{quote}`;

/** LaTeX has room for four levels, and a comment is already in one. */
const MAX_LEVEL = 3;

/** The Markdown of a comment: paragraphs, headings, lists, tasks and code. */
export function markdownToTex(source: string): string {
  const out: string[] = [];
  const lists: Array<{ indent: number; kind: "itemize" | "enumerate" }> = [];
  let code: string[] | null = null;
  const closeLists = (indent: number): void => {
    while (lists.length > 0 && lists.at(-1)!.indent > indent) out.push(`\\end{${lists.pop()!.kind}}`);
  };
  for (const line of source.replace(/\r/g, "").split("\n")) {
    if (/^\s*(?:```|~~~)/.test(line)) {
      if (code?.length) out.push(codeBlock(code));
      code = code ? null : [];
      continue;
    }
    if (code) {
      code.push(line);
      continue;
    }
    const item = /^(\s*)([-*+]|\d+[.)])\s+(?:\[([ x])\]\s+)?(.*)$/i.exec(line);
    if (item) {
      const [, space, mark, box, text] = item;
      const kind = /\d/.test(mark) ? "enumerate" : "itemize";
      const indent = space.length;
      closeLists(indent);
      const last = lists.at(-1);
      if (last && last.indent === indent && last.kind !== kind) out.push(`\\end{${lists.pop()!.kind}}`);
      if ((!lists.length || lists.at(-1)!.indent < indent) && lists.length < MAX_LEVEL) {
        lists.push({ indent, kind });
        out.push(`\\begin{${kind}}`);
      }
      out.push(`\\item${box === undefined ? "" : box === " " ? "[$\\square$]" : "[$\\boxtimes$]"} ${inline(text) || "~"}`);
      continue;
    }
    if (!line.trim()) {
      out.push("");
      continue;
    }
    if (!/^\s/.test(line)) closeLists(-1);
    const heading = /^\s*#{1,6}\s+(.*)$/.exec(line);
    out.push(heading ? `\\textbf{${inline(heading[1])}}\\par` : inline(line.trim()));
  }
  if (code?.length) out.push(codeBlock(code));
  closeLists(-1);
  return out.join("\n");
}

const noteItem = (note: ReportNote): string =>
  `\\item[\\pin{${Math.trunc(Number(note.number))}}{${note.isResolved ? "muted" : "pin"}}] ${note.isResolved ? "\\color{soft}" : ""}${markdownToTex(note.text)}\\par{\\small\\color{soft}${tex(note.author)}${note.isResolved ? " · resolved" : ""}}`;

const noteList = (notes: ReportNote[]): string => `\\begin{notes}\n${notes.map(noteItem).join("\n")}\n\\end{notes}`;

function table(head: string[], rows: string[][], shares: number[]): string {
  const columns = shares
    .map((share, index) => `>{\\raggedright\\arraybackslash}p{\\dimexpr ${share}\\linewidth${index < shares.length - 1 ? "-2\\tabcolsep" : ""}\\relax}`)
    .join("");
  return `\\begin{longtable}{@{}${columns}@{}}\n${head.map((text) => `\\soft{${text}}`).join(" & ")} \\\\\\hline\\endhead\n${rows.map((cells) => `${cells.join(" & ")} \\\\\\hline`).join("\n")}\n\\end{longtable}`;
}

/** Phones share a row, tablets go in pairs, wider screens take all of it. */
const perRow = (w: number): number => (w <= 480 ? 3 : w <= 820 ? 2 : 1);

function drawnSize({ w, h }: PrintPicture, maxWidth: number, maxHeight = MAX_HEIGHT): { w: number; h: number } {
  const scale = Math.min(MM_PER_PX, maxWidth / w, maxHeight / h);
  return { w: w * scale, h: h * scale };
}

const image = ({ file }: PrintPicture, { w, h }: { w: number; h: number }): string => `\\includegraphics[width=${mm(w)},height=${mm(h)}]{${file}}`;

/** Long names stay plain text, as a pill cannot break. */
const pill = (text: string, color: "state" | "change" | "start"): string => (text.length > 26 ? `\\textbf{${tex(text)}}` : `\\pill{${color}}{${tex(text)}}`);

/** Where screens are in the document, so that others can point there. */
type Places = ReadonlyMap<string, number>;

const placeOf = (screen: string, places: Places): string => {
  const index = places.get(screen);
  return index === undefined ? tex(screen) : `\\hyperref[screen:${index}]{${tex(screen)}}\\enspace{\\color{soft}\\footnotesize p.~\\pageref{screen:${index}}}`;
};

/** A map whose screens lead to their page and name its number. */
function mapImage(picture: PrintPicture, size: { w: number; h: number }, places: Places, current = ""): string {
  const scale = size.w / picture.w;
  const at = (x: number, y: number): string => `(${mm(Number(x) * scale)},${mm(-Number(y) * scale)})`;
  const font = Math.max(4, 10 * scale * (72 / 25.4));
  const nodes = (picture.areas ?? []).flatMap(({ screen, x, y, w, h, page }) => {
    const index = places.get(screen);
    if (index === undefined || screen === current) return [];
    return [
      `\\node[anchor=north west] at ${at(x, y)} {\\hyperref[screen:${index}]{\\rule{0pt}{${mm(Number(h) * scale)}}\\hspace*{${mm(Number(w) * scale)}}}};`,
      `\\node[anchor=base east,text=soft] at ${at(page.x, page.y)} {\\fontsize{${font.toFixed(1)}}{${(font * 1.2).toFixed(1)}}\\selectfont p.\\,\\pageref{screen:${index}}};`,
    ];
  });
  return `\\begin{tikzpicture}[inner sep=0pt,outer sep=0pt]\n\\node[anchor=north west] at (0,0) {${image(picture, size)}};\n${nodes.join("\n")}\n\\end{tikzpicture}`;
}

function changeLines(changes: StateChanges | null, base: string): string {
  if (!changes) return "";
  const lines = [
    ...changes.shown.map((text) => `\\shown{${tex(text)}}`),
    ...changes.hidden.map((text) => `\\hidden{${tex(text)}}`),
    ...changes.changed.map((text) => `\\changed{${tex(text)}}`),
  ];
  return lines.length > 0
    ? `\\\\[1.5mm]\\begin{minipage}{\\linewidth}\\raggedright\\footnotesize\\soft{Compared with ${tex(base)}:}\\par
${lines.join("\n")}\\end{minipage}`
    : "";
}

function stateRows(screen: PrintScreen, pictures: PrintPictures): { body: string; firstHeight: number } {
  const rows: PrintState[][] = [];
  for (const state of screen.states) {
    const last = rows.at(-1);
    if (last && last.length < perRow(state.w) && perRow(last[0].w) === perRow(state.w)) last.push(state);
    else rows.push([state]);
  }
  let firstHeight = 0;
  const body = rows.map((states, index) => {
    const columns = perRow(states[0].w);
    const width = (TEXT_WIDTH - COLUMN_GAP * (columns - 1)) / columns;
    const cells = states.map((state) => {
      const caption = captionOf(screen as ReportScreen, state as ReportState);
      const picture = pictures.get(state.frameId);
      const size = picture && drawnSize(picture, width - 0.4);
      if (index === 0) firstHeight = Math.max(firstHeight, size?.h ?? 0);
      return `\\begin{minipage}[t]{${mm(width)}}\\raggedright ${caption ? `${pill(caption, "state")}\\enspace ` : ""}{\\footnotesize\\color{soft}${Math.round(state.w)} × ${Math.round(state.h)}}\\\\[2mm]${picture && size ? `\\framed{${image(picture, size)}}` : "\\emph{The picture could not be drawn}"}${changeLines(state.changes, screen.states[0].name)}\\end{minipage}`;
    });
    return `\\noindent ${cells.join(`\\hspace{${mm(COLUMN_GAP)}}%\n`)}\\par\\vspace{5mm}`;
  });
  return { body: body.join("\n"), firstHeight };
}

/** What each layer does: the state only where it changes, state changes apart from ways to other screens. */
function behavior(screen: PrintScreen, places: Places): string {
  const hasStates = screen.states.length > 1;
  const hasConditions = screen.links.some((link) => link.when);
  const order = screen.states.map((state) => state.name);
  const links = [...screen.links].sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state));
  let state = "";
  let layer = "";
  const rows = links.map((link) => {
    const isSameState = link.state === state;
    const isSameLayer = isSameState && link.layer === layer;
    ({ state, layer } = link);
    const target = link.isStateChange
      ? `\\stays\\enspace ${pill(link.toState || order[0], "change")}`
      : `\\leads\\enspace ${placeOf(link.screen, places)}${link.toState ? `\\enspace ${pill(link.toState, "state")}` : ""}`;
    return [
      ...(hasStates ? [isSameState ? "" : pill(link.state, "state")] : []),
      isSameLayer ? "" : tex(link.layer),
      ...(hasConditions ? [link.when ? tex(link.when) : "{\\color{soft}always}"] : []),
      target,
    ];
  });
  const head = [...(hasStates ? ["In state"] : []), "Using", ...(hasConditions ? ["When"] : []), "Leads to"];
  const shares = hasStates ? (hasConditions ? [0.16, 0.24, 0.3, 0.3] : [0.2, 0.4, 0.4]) : hasConditions ? [0.3, 0.35, 0.35] : [0.5, 0.5];
  return table(head, rows, shares);
}

const coverTable = (covers: ReportCover[]): string =>
  table(
    ["Key", "Title", "Status"],
    covers.map(({ key, title, status, url }) => [url ? link(url, tex(key)) : tex(key), tex(title), tex(status)]),
    [0.2, 0.6, 0.2],
  );

const PAGE_HEIGHT = 235;
const ROW = 8;
const HEADING = 18;

/** Rough height of a screen's part, to keep it on one page when one is enough. */
function roomFor(screen: PrintScreen, firstHeight: number, pictures: PrintPictures): number {
  const place = pictures.get(placePicture(screen.states[0]?.frameId ?? ""));
  const least = firstHeight + 34 + (place ? drawnSize(place, TEXT_WIDTH, PLACE_HEIGHT).h + 5 : 0);
  const flow = pictures.get(stateFlowPicture(screen.states[0]?.frameId ?? ""));
  const notes = screen.states.flatMap((state) => state.notes);
  const changes = Math.max(0, ...screen.states.map(({ changes: all }) => (all ? all.shown.length + all.hidden.length + all.changed.length : 0)));
  const wanted =
    least +
    changes * 5 +
    (flow ? HEADING + drawnSize(flow, TEXT_WIDTH, 90).h : 0) +
    [screen.links, screen.covers, screen.tasks].reduce((sum, rows) => sum + (rows.length > 0 ? HEADING + (rows.length + 1) * ROW : 0), 0) +
    notes.reduce((sum, note) => sum + 12 + note.text.split("\n").length * 5, notes.length > 0 ? HEADING : 0);
  return wanted <= PAGE_HEIGHT ? wanted : least;
}

const PLACE_HEIGHT = 48;

function screenPart(screen: PrintScreen, index: number, report: PrintReport, pictures: PrintPictures, places: Places): string {
  const { body, firstHeight } = stateRows(screen, pictures);
  const from = [
    ...new Set(report.screens.filter((other) => other !== screen && other.links.some((link) => link.screen === screen.name)).map((other) => other.name)),
  ];
  const stories = report.stories.flatMap((story) => {
    const steps = story.steps.flatMap((step, at) => (step.screen === screen.name ? [at + 1] : []));
    return steps.length > 0 ? [`\\emph{${tex(story.name)}}, ${steps.length === 1 ? "step" : "steps"} ${steps.join(", ")}`] : [];
  });
  const place = pictures.get(placePicture(screen.states[0]?.frameId ?? ""));
  const about = [
    ...(!place && from.length > 0 ? [`Reached from ${from.map((name) => `\\hyperref[screen:${places.get(name)}]{\\color{ink}${tex(name)}}`).join(", ")}`] : []),
    ...(stories.length > 0 ? [`Part of ${stories.join("; ")}`] : []),
  ];
  const parts = [
    `\\Needspace{${mm(roomFor(screen, firstHeight, pictures))}}\\section[${tex(screen.name)}]{${tex(screen.name)}${screen.isStart ? "\\enspace\\normalsize\\normalfont\\pill{start}{Start}" : ""}}\\label{screen:${index}}`,
    ...(about.length > 0 ? [`{\\small\\color{soft}${about.join("\\quad ")}\\par}\\vspace{3mm}`] : []),
    ...(place ? [`${mapImage(place, drawnSize(place, TEXT_WIDTH, PLACE_HEIGHT), places, screen.name)}\\par\\vspace{4mm}`] : []),
    body,
  ];
  if (screen.links.length > 0) {
    const flow = pictures.get(stateFlowPicture(screen.states[0]?.frameId ?? ""));
    const size = flow && drawnSize(flow, TEXT_WIDTH, 90);
    if (flow && size) parts.push(`\\Needspace{${mm(size.h + 12)}}\\heading{How its states change}`, `${image(flow, size)}\\par\\vspace{2mm}`);
    parts.push("\\heading{What happens}", behavior(screen, places));
  }
  if (screen.covers.length > 0) parts.push("\\heading{Covers}", coverTable(screen.covers));
  const notes = screen.states.flatMap((state) => state.notes).sort((a, b) => a.number - b.number);
  if (notes.length > 0) parts.push("\\heading{Comments}", noteList(notes));
  if (screen.tasks.length > 0)
    parts.push(
      "\\heading{Tasks}",
      table(
        ["Layer", "Task"],
        screen.tasks.map((task) => [tex(task.layer), texLines(task.text)]),
        [0.4, 0.6],
      ),
    );
  return parts.join("\n");
}

const MAP_HEIGHT = 200;
const STEPS_PER_ROW = 4;
const STEP_GAP = 8;
const STEP_WIDTH = (TEXT_WIDTH - STEP_GAP * (STEPS_PER_ROW - 1)) / STEPS_PER_ROW;
const STEP_HEIGHT = 68;

function storyPart(story: ReportStory, pictures: PrintPictures, places: Places): string {
  const hasStates = story.steps.some((step) => step.state);
  const cells = story.steps.map((step, index) => {
    const picture = step.frameId ? pictures.get(step.frameId) : undefined;
    const size = picture && drawnSize(picture, STEP_WIDTH - 0.4, STEP_HEIGHT);
    const place = places.get(step.screen);
    const name = place === undefined ? tex(step.screen) : `\\hyperref[screen:${place}]{${tex(step.screen)}}`;
    return {
      h: size?.h ?? 0,
      body: `\\begin{minipage}[t]{${mm(STEP_WIDTH)}}\\raggedright\\pin{${index + 1}}{accentsoft}\\enspace\\textbf{${name}}\\\\${hasStates ? `[1mm]${step.state ? pill(step.state, "state") : "\\strut"}\\\\[2mm]` : "[2mm]"}${picture && size ? `\\framed{${image(picture, size)}}` : "{\\color{soft}No picture}"}\\\\[2mm]\\begin{minipage}{\\linewidth}\\raggedright\\footnotesize ${step.expect ? `\\expect{${tex(step.expect)}}` : ""}${step.action ? `\\action{${tex(step.action)}}` : ""}\\end{minipage}\\end{minipage}`,
    };
  });
  const rows = Array.from({ length: Math.ceil(cells.length / STEPS_PER_ROW) }, (_, row) => cells.slice(row * STEPS_PER_ROW, (row + 1) * STEPS_PER_ROW));
  const first = Math.max(0, ...(rows[0] ?? []).map((cell) => cell.h));
  return [
    `\\Needspace{${mm(first + 45)}}\\subsection{${tex(story.name)}}`,
    ...(story.sentence ? [`{\\color{soft}${tex(story.sentence)}\\par}`] : []),
    ...(story.covers.length > 0
      ? [
          `{\\small ${story.covers.map(({ key, title, status, url }) => `${url ? link(url, `\\textbf{${tex(key)}}`) : `\\textbf{${tex(key)}}`} ${tex(title)}${status ? `\\enspace{\\color{soft}${tex(status)}}` : ""}`).join("\\\\")}\\par}`,
        ]
      : []),
    "\\vspace{3mm}",
    ...rows.map(
      (row, at) =>
        `\\noindent ${row.map((cell) => cell.body).join(`\\makebox[${mm(STEP_GAP)}]{\\raisebox{-32mm}[0pt][0pt]{\\color{accent}$\\rightarrow$}}%\n`)}${at < rows.length - 1 ? "\\hfill\\raisebox{-32mm}[0pt][0pt]{\\color{accent}$\\hookleftarrow$}" : ""}\\par\\vspace{5mm}`,
    ),
  ].join("\n");
}

const fontOptions = (fonts: PrintFonts): string => {
  const options = [
    fonts.bold ? `BoldFont=${fonts.bold}` : "AutoFakeBold=2",
    fonts.italic ? `ItalicFont=${fonts.italic}` : "AutoFakeSlant=0.2",
    fonts.boldItalic
      ? `BoldItalicFont=${fonts.boldItalic}`
      : `BoldItalicFont=${fonts.bold ?? fonts.regular},BoldItalicFeatures={FakeSlant=0.2${fonts.bold ? "" : ",FakeBold=2"}}`,
  ];
  return options.join(",");
};

const preamble = (fonts: PrintFonts): string => `\\documentclass[10pt,a4paper]{article}
\\usepackage[table]{xcolor}
\\usepackage{fontspec}
\\usepackage[a4paper,left=20mm,right=20mm,top=27mm,bottom=23mm,headheight=14pt,headsep=9mm,footskip=11mm]{geometry}
\\usepackage{amssymb,array,enumitem,fancyhdr,graphicx,lastpage,longtable,needspace,tikz,titlesec,tocloft}
\\usepackage[hidelinks,unicode]{hyperref}
\\defaultfontfeatures{}
\\setmainfont{${fonts.regular}}[Path=./,${fontOptions(fonts)}]
\\setmonofont{${fonts.mono}}[Path=./,Scale=0.92]
\\definecolor{ink}{HTML}{1B1B1A}
\\definecolor{soft}{HTML}{6B6963}
\\definecolor{line}{HTML}{E3E0D8}
\\definecolor{pin}{HTML}{F2B84B}
\\definecolor{muted}{HTML}{DCD9D0}
\\definecolor{accent}{HTML}{3F5AE0}
\\definecolor{accentsoft}{HTML}{DFE4FD}
\\definecolor{state}{HTML}{ECEAE3}
\\definecolor{change}{HTML}{FBE7BF}
\\definecolor{start}{HTML}{DFE4FD}
\\definecolor{plus}{HTML}{2F7A3C}
\\definecolor{minus}{HTML}{B03A2E}
\\color{ink}
\\linespread{1.12}
\\setlength{\\parindent}{0pt}
\\setlength{\\parskip}{3pt}
\\setlength{\\LTleft}{0pt}
\\setlength{\\LTpre}{0pt}
\\setlength{\\LTpost}{6pt}
\\renewcommand{\\arraystretch}{1.5}
\\arrayrulecolor{line}
\\emergencystretch=3em
\\setcounter{secnumdepth}{0}
\\setcounter{tocdepth}{2}
\\titleformat{\\section}[block]{\\LARGE\\bfseries}{}{0pt}{}
\\titlespacing*{\\section}{0pt}{14mm}{2mm}
\\titleformat{\\subsection}{\\large\\bfseries}{}{0pt}{}
\\titlespacing*{\\subsection}{0pt}{7mm}{1mm}
\\newcommand{\\heading}[1]{\\Needspace{34mm}\\vspace{3mm}{\\bfseries #1}\\par\\nopagebreak\\vspace{1mm}}
\\newcommand{\\framed}[1]{{\\setlength{\\fboxsep}{0pt}\\setlength{\\fboxrule}{0.2mm}\\fcolorbox{muted}{white}{#1}}}
\\newcommand{\\pin}[2]{\\tikz[baseline=(n.base)]\\node[circle,fill=#2,inner sep=0pt,minimum size=5mm,font=\\scriptsize\\bfseries,text=ink](n){#1};}
\\newcommand{\\pill}[2]{\\tikz[baseline=(n.base)]\\node[rounded corners=1.1mm,fill=#1,inner xsep=1.6mm,inner ysep=0.7mm,font=\\footnotesize,text=ink](n){\\strut #2};}
\\newcommand{\\sign}[3]{\\hangindent=4mm\\hangafter=1\\makebox[4mm][l]{\\color{#1}#2}#3\\par}
\\newcommand{\\shown}[1]{\\sign{plus}{$+$}{#1}}
\\newcommand{\\hidden}[1]{\\sign{minus}{$-$}{\\color{soft}#1}}
\\newcommand{\\changed}[1]{\\sign{accent}{$\\sim$}{#1}}
\\newcommand{\\expect}[1]{\\sign{plus}{$\\checkmark$}{#1}}
\\newcommand{\\action}[1]{\\sign{accent}{$\\rightarrow$}{#1}}
% The color must not come before the line it is on, or it starts one of its own.
\\newcommand{\\soft}[1]{\\leavevmode{\\color{soft}#1}}
\\newcommand{\\leads}{{\\color{accent}$\\rightarrow$}}
\\newcommand{\\stays}{{\\color{accent}$\\circlearrowright$}}
\\newlist{notes}{itemize}{1}
\\setlist[notes]{leftmargin=8mm,labelwidth=5mm,labelsep=3mm,itemsep=3mm,topsep=1mm}
\\setlist[itemize]{leftmargin=5mm,itemsep=0.5mm,topsep=0.5mm,parsep=0.5mm}
\\setlist[enumerate]{leftmargin=6mm,itemsep=0.5mm,topsep=0.5mm,parsep=0.5mm}
\\renewcommand{\\cfttoctitlefont}{\\large\\bfseries}
\\renewcommand{\\cftsecfont}{\\normalfont}
\\renewcommand{\\cftsecpagefont}{\\normalfont\\color{soft}}
\\renewcommand{\\cftsubsecfont}{\\small\\color{soft}}
\\renewcommand{\\cftsubsecpagefont}{\\small\\color{soft}}
\\renewcommand{\\cftsecleader}{\\color{line}\\cftdotfill{\\cftdotsep}}
\\renewcommand{\\cftsubsecleader}{\\color{line}\\cftdotfill{\\cftdotsep}}
\\setlength{\\cftsubsecindent}{5mm}
\\setlength{\\cftbeforesecskip}{1.2mm}
\\renewcommand{\\sectionmark}[1]{\\markboth{#1}{}}
\\renewcommand{\\headrule}{{\\color{line}\\hrule height 0.2mm}}
\\renewcommand{\\footrule}{{\\color{line}\\hrule height 0.2mm}\\vspace{2mm}}
`;

export function reportToTex(report: PrintReport, marks: PageMarks, pictures: PrintPictures, fonts: PrintFonts): string {
  const project = tex(marks.project);
  const version = tex(marks.version);
  const flow = pictures.get(FLOW_PICTURE);
  const flowSize = flow && drawnSize(flow, TEXT_WIDTH, MAP_HEIGHT);
  const places: Places = new Map(report.screens.map((screen, index) => [screen.name, index + 1]));
  const facts: Array<[string, string]> = [
    ["Project", `\\textbf{${project}}`],
    ...(report.file ? [["File", tex(report.file)] as [string, string]] : []),
    ["Version", `\\texttt{${version}}${marks.versionNote ? `\\enspace{\\color{soft}${tex(marks.versionNote)}}` : ""}`],
    ["Exported", tex(marks.exported)],
    ["Contains", tex(reportSummary(report as unknown as Report))],
  ];
  const colors = report.tokens.map(({ name, color }) => {
    const hex = /^#([0-9a-f]{6})/i.exec(color)?.[1].toUpperCase();
    return [`${hex ? `\\framed{\\textcolor[HTML]{${hex}}{\\rule{4mm}{4mm}}}\\enspace ` : ""}${tex(name)}`, `\\texttt{${tex(color)}}`];
  });
  return `${preamble(fonts)}
\\hypersetup{pdftitle={${tex(report.title)}},pdfsubject={${project}, version ${version}},pdfcreator={Slate}}
\\fancyhf{}
\\fancyhead[L]{\\small\\textbf{${project}}}
\\fancyhead[C]{\\small\\soft{\\nouppercase{\\leftmark}}}
\\fancyhead[R]{\\small\\texttt{${version}}}
\\fancyfoot[L]{\\small\\soft{Exported ${tex(marks.exported)}}}
\\fancyfoot[R]{\\small Page \\thepage\\ of \\pageref*{LastPage}}
\\pagestyle{fancy}
\\tocloftpagestyle{fancy}
\\begin{document}
{\\color{accent}\\rule{14mm}{1.2mm}\\par}
\\vspace{4mm}
{\\fontsize{28}{33}\\selectfont\\bfseries\\raggedright ${tex(report.title)}\\par}
\\vspace{6mm}
\\begin{tabular}{@{}p{22mm}>{\\raggedright\\arraybackslash}p{140mm}@{}}
${facts.map(([name, value]) => `\\soft{${name}} & \\leavevmode ${value} \\\\`).join("\n")}
\\end{tabular}
\\vspace{5mm}
\\tableofcontents
${report.stories.length > 0 ? `\\clearpage\\section{User stories}\n${report.stories.map((story) => storyPart(story, pictures, places)).join("\n\n")}` : ""}
${flow && flowSize ? `\\Needspace{${mm(flowSize.h + 25)}}\\section{Map of the screens}\n{\\centering ${mapImage(flow, flowSize, places)}\\par}` : ""}
\\clearpage
${report.screens.map((screen, index) => screenPart(screen, index + 1, report, pictures, places)).join("\n\n")}
${report.otherNotes.length > 0 ? `\\section{Comments beside the screens}\n${noteList(report.otherNotes)}` : ""}
${colors.length > 0 ? `\\section{Colors}\n${table(["Name", "Color"], colors, [0.5, 0.5])}` : ""}
\\end{document}
`;
}
