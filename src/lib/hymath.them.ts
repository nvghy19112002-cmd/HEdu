// Phần thêm vào bộ HyMath mà KHÔNG sửa hymath.template.ts (tệp đó sinh tự động).
// - DE_CK1: mẫu "Đề chuẩn CK1" theo theme-de-chuan.tex + nhieu-de.tex của chủ dự án (25/12/2026): chữ Latin Modern, đen, nhãn "Câu n." đỏ,
//   chân trang đổi bên chẵn/lẻ, mỗi mã đề tự đếm số câu và số trang.
// - THEM_MAU: đoạn nối vào cuối tệp mẫu có sẵn. - PHAN_TEX: \PhanI…\PhanIV, \NamHoc trong tệp đề của chủ dự án, dùng được với mọi mẫu.
import type { HyTheme } from './hymath.template';

export const DE_CK1: HyTheme = { file: 'theme-14-de-chuan-ck1.tex', name: 'Đề chuẩn CK1', tex: String.raw`% ĐỀ CHUẨN CK1 — đơn giản, chữ đen, nhãn "Câu n." màu đỏ. Bản "in": toàn bộ đen trắng.
\definecolor{ThemeBase}{gray}{0}
\definecolor{ThemeSecondary}{gray}{.35}
\ifExamColor\definecolor{HyMauCau}{HTML}{E8141C}\else\definecolor{HyMauCau}{gray}{0}\fi
\def\ThemeName{DE CHUAN CK1}
\geometry{left=13mm,right=13mm,top=14mm,bottom=19mm,headheight=0pt,headsep=0pt,footskip=10mm}
\makeatletter
% ---------- Mỗi mã đề: đánh số trang từ 1, tự đếm số câu, số trang (dịch 2 lượt) ----------
\newcounter{hyde}\newcounter{hytongcau}
\AtBeginEnvironment{ex}{\stepcounter{hytongcau}}
\newcommand{\HyDeSet}[3]{\global\@namedef{hyde@trang@#1}{#2}\global\@namedef{hyde@cau@#1}{#3}}
\newcommand{\HyNumPages}{\@ifundefined{hyde@trang@\arabic{hyde}}{\ref{TotPages}}{\@nameuse{hyde@trang@\arabic{hyde}}}}
\newcommand{\HyTongCau}{\@ifundefined{hyde@cau@\arabic{hyde}}{?}{\@nameuse{hyde@cau@\arabic{hyde}}}}
\newcommand{\HyDongDe}{\clearpage\ifnum\value{hyde}>0
 \immediate\write\@auxout{\string\HyDeSet{\arabic{hyde}}{\the\numexpr\value{page}-1\relax}{\arabic{hytongcau}}}\fi}
\newcommand{\HyMoDe}{\HyDongDe\stepcounter{hyde}\setcounter{page}{1}\setcounter{hytongcau}{0}}
\AtEndDocument{\HyDongDe}
% ---------- Khối đầu đề. Tên đơn vị: "--" là chỗ xuống dòng (Sở -- Trường) ----------
\newcommand{\SchoolLineA}{}\newcommand{\HyTenTruong}{}
\def\HyTach#1--#2--#3\HyHet{\ifblank{#2}{\gdef\SchoolLineA{}\gdef\HyTenTruong{#1}}{\gdef\SchoolLineA{#1}\gdef\HyTenTruong{#2}}}
% thêm "MÔN:" khi tên môn chưa ghi sẵn chữ Môn
\ExplSyntaxOn
\NewDocumentCommand{\HyMon}{}{\tl_set:Nx \l_tmpa_tl {\tl_to_str:N \SubjectName}\regex_match:nVF {\A\s*(MÔN|Môn|môn)} \l_tmpa_tl {MÔN:~}}
\ExplSyntaxOff
\newcommand{\HyThemeTitle}{\expandafter\HyTach\SchoolName----\HyHet
 \par\noindent
 \begin{minipage}[c]{.43\linewidth}\centering
  \ifdefempty{\SchoolLineA}{}{\MakeUppercase{\SchoolLineA}\par}%
  {\bfseries\MakeUppercase{\HyTenTruong}\par}%
  \ifdefempty{\SchoolYear}{}{{\bfseries NĂM HỌC \SchoolYear\par}}%
  {\itshape (Đề thi có \HyTongCau\ câu, gồm \HyNumPages\ trang)\par}%
 \end{minipage}\hfill
 \begin{minipage}[c]{.55\linewidth}\centering
  {\bfseries\MakeUppercase{\ExamName}\par}%
  {\bfseries\HyMon\MakeUppercase{\SubjectName}\par}%
  {\itshape Thời gian làm bài: \ExamTime, không kể thời gian phát đề\par}%
 \end{minipage}\par\vspace{4mm}\noindent
 \begin{minipage}[c]{.74\linewidth}
  Họ và tên thí sinh:\ \dotfill\par\vspace{1.5mm}
  Lớp:\ \makebox[.3\linewidth]{\dotfill}\ \ Số báo danh:\ \dotfill
 \end{minipage}\hfill
 {\setlength{\fboxsep}{1.6mm}\fbox{\bfseries Mã đề: \ExamCode}}\par}
\newcommand{\StudentInfo}{\vspace{2.5mm}}
\newcommand{\HyThemePart}[1]{\par\noindent{\bfseries #1}\par}
\newcommand{\AnswerBadge}[1]{\leavevmode{\bfseries #1.}}
% ---------- Chân trang: trang lẻ và trang chẵn đổi bên ----------
\newcommand{\HyChanTrang}{\ifdefempty{\HyTenTruong}{}{\HyTenTruong\ -- }\SubjectName}
\newcommand{\HySoTrang}{Trang \thepage/\HyNumPages}
\newcommand{\HyThemePageStyle}{\pagestyle{fancy}\fancyhf{}%
 \renewcommand{\headrulewidth}{0pt}\renewcommand{\footrulewidth}{0pt}%
 \fancyfoot[L]{\ifodd\value{page}\HyChanTrang\else\HySoTrang\fi}%
 \fancyfoot[R]{\ifodd\value{page}\HySoTrang\else\HyChanTrang\fi}}
\newcommand{\ExamEnd}{\par\addvspace{2mm}\noindent\makebox[\linewidth]{%
 \raisebox{.6ex}{\rule{14mm}{.4pt}}\ \textbf{HẾT}\ \raisebox{.6ex}{\rule{14mm}{.4pt}}}\par}
% ---------- Áp sau khi lõi nạp xong ----------
\newsavebox{\HyNhanCau}
\AtBeginDocument{%
 \immediate\write\@auxout{\string\providecommand\string\HyDeSet[3]{}}%
 \setmainfont{lmroman10}[Extension=.otf,UprightFont=*-regular,BoldFont=*-bold,ItalicFont=*-italic,BoldItalicFont=*-bolditalic]%
 \setmathfont{latinmodern-math.otf}%
 \pretocmd{\TieuDeDeSo}{\HyMoDe}{}{}%
 \renewcommand{\TieuDeDeThi}[6]{\TieuDeDeSo{#1--#2}{#3}{Môn: #4}{#5 phút}{#6}}%
 \linespread{1.08}\selectfont
 \renewtheorem{ex}{\color{HyMauCau}Câu}%
 \setlength{\theorempreskipamount}{.55\baselineskip}%
 \settowidth{\widthalpha}{\AnswerBadge{D}}\addtolength{\widthalpha}{2pt}%
 \def\parskipchoice{1.5mm}\def\IMheight{4mm}%
 \lineskiplimit=1pt \lineskip=2.5pt
 \clubpenalty=10000 \widowpenalty=10000
 % Câu mở đầu bằng \immini: nhãn "Câu n." nằm cùng dòng với chữ
 \NewCommandCopy{\HyImminiGoc}{\immini}%
 \renewcommand{\immini}[3][]{%
  \if@inlabel
   \global\setbox\HyNhanCau\hbox{\unhbox\@labels}\global\@inlabelfalse\global\@newlistfalse\global\@nobreakfalse
   \ifstrequal{#1}{thm}{\global\setbox\HyNhanCau\hbox{}}{}%
   \HyImminiGoc[#1]{\leavevmode\unhcopy\HyNhanCau\ignorespaces#2}{#3}%
  \else\par\nobreak\HyImminiGoc[#1]{#2}{#3}\fi}%
 % Đúng/sai: liệt kê a) b) c) d), không kẻ bảng
 \renewcommand{\choiceTF}[5][]{\par\nobreak\gdef\chType{1}\savekinditch
  \let\originalcenter\center\let\originalendcenter\endcenter
  \xdef\sdotEX{\dotEX}%
  \renewenvironment{center}{\xdef\dotEX{}\par\centering\bgroup}{\egroup\par}%
  \gdef\socot{1}\choiceint[1]{#2}{#3}{#4}{#5}\par}%
 \renewcommand{\loigiaiEX}{\parbox[c]{\dimexpr\linewidth-1mm\relax}{\centering\bfseries Lời giải.}}%
 % Bản Lời giải: phương án / ý đúng màu đỏ đậm và gạch chân (in trắng đen vẫn thấy)
 \renewcommand{\AnswerBadgeTrue}[1]{\leavevmode{\bfseries\color{red!75!black}\underline{#1.}}}%
 \ifExamSolutions\AtBeginEnvironment{ex}{\renewcommand{\TrueTF}{\stepcounter{dapan}\leavevmode{\bfseries\color{red!75!black}\underline{\DapAnTF\sepTF}}\ignorespaces}}\fi
 % Trả lời ngắn: bản Đề không in ô kết quả
 \ifExamSolutions\else\renewcommand{\shortans}[2][]{}\fi
}
\makeatother
` };

export const THEM_MAU: Readonly<Record<string, string>> = {
  // Mẫu B: lời hướng dẫn của phần xuống dòng riêng, không dính vào tiêu đề có gạch chân
  'theme-09-slate-folio.tex': String.raw`
\NewCommandCopy{\HyStyledHeadingGoc}{\HyStyledHeading}
\renewcommand{\HyStyledHeading}[1]{\ifinner\else\ifvmode\Needspace{5\baselineskip}\fi\fi\HyStyledHeadingGoc{#1}\ifinner\else\par\nobreak\vspace{.8mm}\fi}
% "Sở--Trường": xuống dòng ở dấu --
\def\HyTach#1--#2--#3\HyHet{#1\ifblank{#2}{}{\par#2}}
\renewcommand{\TitleSchool}{{\sffamily\bfseries\fontsize{10}{12}\selectfont\expandafter\HyTach\SchoolName----\HyHet\par}}
`,
};

export const PHAN_TEX = String.raw`
% ---------- \PhanI … \PhanIV, \NamHoc (kiểu tệp đề mới của chủ dự án): tự đếm số câu của phần, dịch 2 lượt ----------
\makeatletter
\newcounter{hyphan}
\newcommand{\HyPhanSet}[2]{\global\@namedef{hyphan@#1}{#2}}
\newcommand{\HyPhanClose}{\ifnum\value{hyphan}>0 \immediate\write\@auxout{\string\HyPhanSet{\arabic{hyphan}}{\arabic{ex}}}\fi}
\newcommand{\HyPhanRange}{\@ifundefined{hyphan@\arabic{hyphan}}{từ câu 1 đến câu ?}{%
 \ifnum\@nameuse{hyphan@\arabic{hyphan}}=1 câu 1\else từ câu 1 đến câu \@nameuse{hyphan@\arabic{hyphan}}\fi}}
\AtBeginDocument{\immediate\write\@auxout{\string\providecommand\string\HyPhanSet[2]{}}%
 \pretocmd{\TieuDeDeSo}{\HyPhanDong}{}{}}
% chốt phần cuối của đề trước đúng một lần, trước khi đề sau đặt lại bộ đếm câu
\newif\ifHyPhanMo
\newcommand{\HyPhanDong}{\ifHyPhanMo\HyPhanClose\global\HyPhanMofalse\fi}
\AtEndDocument{\HyPhanDong}
\newcommand{\HyPhan}[3]{\HyPhanDong\stepcounter{hyphan}\global\HyPhanMotrue\setcounter{ex}{0}%
 \par\addvspace{1.6mm}\noindent\textbf{PHẦN #1. #2.} \textit{#3}\par\nobreak}
\NewDocumentCommand{\PhanI}{O{Học sinh trả lời \HyPhanRange. Mỗi câu hỏi học sinh chỉ chọn một phương án.}}{\HyPhan{I}{Trắc nghiệm nhiều phương án lựa chọn}{#1}}
\NewDocumentCommand{\PhanII}{O{Học sinh trả lời \HyPhanRange. Trong mỗi ý a), b), c), d) ở mỗi câu, học sinh chọn đúng hoặc sai.}}{\HyPhan{II}{Trắc nghiệm đúng sai}{#1}}
\NewDocumentCommand{\PhanIII}{O{Học sinh trả lời \HyPhanRange.}}{\HyPhan{III}{Trắc nghiệm trả lời ngắn}{#1}}
\NewDocumentCommand{\PhanIV}{O{Học sinh trình bày lời giải \HyPhanRange.}}{\HyPhan{IV}{Tự luận}{#1}}
\providecommand{\NamHoc}[1]{\gdef\SchoolYear{#1}}
\makeatother
`;
