// Writes a report as LaTeX for XeTeX or LuaTeX. Everything that comes from a
// design goes through `tex`, so that no text of it can act as a command.

import { reportSummary } from "./report.ts";
import { type PrintReport, type PageMarks, type PrintPictures, type PrintFonts, FLOW_PICTURE } from "./print-report.ts";
import { tex, mm } from "./tex-text.ts";
import { drawnSize, TEXT_WIDTH, mapImage } from "./tex-pictures.ts";
import { type Places, noteList, table } from "./tex-parts.ts";
import { preamble } from "./tex-preamble.ts";
import { coveragePart } from "./tex-coverage.ts";
import { storyPart } from "./tex-story.ts";
import { screenPart } from "./tex-screen.ts";

const MAP_HEIGHT = 200;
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
    ["Contains", tex(reportSummary(report))],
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
${report.coverage ? coveragePart(report.coverage, places) : ""}
${flow && flowSize ? `\\Needspace{${mm(flowSize.h + 25)}}\\section{Map of the screens}\n{\\centering ${mapImage(flow, flowSize, places)}\\par}` : ""}
\\clearpage
${report.screens.map((screen, index) => screenPart(screen, index + 1, report, pictures, places)).join("\n\n")}
${report.otherNotes.length > 0 ? `\\section{Comments beside the screens}\n${noteList(report.otherNotes)}` : ""}
${colors.length > 0 ? `\\section{Colors}\n${table(["Name", "Color"], colors, [0.5, 0.5])}` : ""}
\\end{document}
`;
}
