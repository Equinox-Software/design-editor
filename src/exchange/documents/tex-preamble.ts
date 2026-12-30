// The look of a printed report: fonts, colors and the commands its parts use.

import type { PrintFonts } from "./print-report.ts";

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

export const preamble = (fonts: PrintFonts): string => `\\documentclass[10pt,a4paper]{article}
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
