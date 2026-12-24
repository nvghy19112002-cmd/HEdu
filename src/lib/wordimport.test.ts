import assert from 'node:assert/strict';
import { convertWord, parseWord } from './wordimport';

const t = (name: string, f: () => void) => { f(); console.log('  ✓ ' + name); };

const TN = String.raw`\textbf{PHẦN I.} \textbf{Câu trắc nghiệm nhiều phương án lựa chọn.} Học sinh trả lời từ câu 1 đến câu 2.

\textbf{Câu 1.} Cho hai vectơ $\overrightarrow{a},\overrightarrow{b}$ trong hình sau:

Đẳng thức nào sau đây đúng?

\textbf{A.} $\overrightarrow{a}=-2\overrightarrow{b}$. \textbf{\underline{B.}} $\overrightarrow{a}=\frac{1}{2}\overrightarrow{b}$. \textbf{C.} $x$. \textbf{D.} $2ab$.

\textbf{Câu 2.} Cho tập hợp A. Mệnh đề nào đúng?

\textbf{A.} Một. \textbf{B.} Hai. \textbf{C.} Ba. \textbf{D.} Bốn.

\textbf{Lời giải.} Vì $a=2$ nên chọn A.
`;

t('câu trắc nghiệm: tách đề, 4 phương án, phương án gạch chân là đáp án đúng, lời giải', () => {
  const { questions } = parseWord(TN);
  assert.equal(questions.length, 2);
  const q1 = questions[0];
  assert.equal(q1.type, 'tn'); assert.equal(q1.options.length, 4); assert.equal(q1.correct, 1);
  assert.ok(q1.stem.includes('Đẳng thức nào sau đây đúng?'));
  assert.equal(q1.options[0], '$\\overrightarrow{a}=-2\\overrightarrow{b}$');
  assert.equal(q1.options[3], '$2ab$');
  const q2 = questions[1];
  assert.ok(q2.stem.includes('tập hợp A.'), 'chữ "A." trong đề không bị nhầm là phương án');
  assert.equal(q2.correct, -1);
  assert.ok(q2.solution.includes('Vì $a=2$'));
});

t('xuất khối ex_test: \\choice, \\True ở phương án đúng, \\loigiai', () => {
  const c = convertWord(TN);
  assert.ok(c.tex.includes('\\begin{ex}') && c.tex.includes('\\choice\n'));
  assert.ok(c.tex.includes('{\\True $\\overrightarrow{a}=\\frac{1}{2}\\overrightarrow{b}$}'));
  assert.ok(c.tex.includes('\\loigiai{'));
  assert.equal(c.stats.total, 2); assert.equal(c.stats.byType.tn, 2); assert.equal(c.stats.noAnswer, 1); assert.equal(c.stats.withSolution, 1);
});

const DS = String.raw`\textbf{PHẦN II.} \textbf{Câu trắc nghiệm đúng sai.}

\textbf{Câu 13.} Cho tam giác $ABC$.

\textbf{a)} Một ý đúng.

\textbf{\underline{b)}} Một ý khác.

\textbf{c)} Ý ba.

\textbf{d)} Ý bốn.

\textbf{PHẦN III.} \textbf{Câu trắc nghiệm trả lời ngắn.}

\textbf{Câu 17}\textbf{.} Tính $1+1$.

\textbf{Câu 18 (1,0 điểm)} Tính $2+2$ (đơn vị cm).

\textbf{-\/-\/-\/- HẾT -\/-\/-\/-}
`;

t('câu đúng/sai (ý a–d, gạch chân là ý đúng), trả lời ngắn, nhãn dạng "Câu 17" + "." tách khối, bỏ dòng HẾT', () => {
  const { questions } = parseWord(DS);
  assert.deepEqual(questions.map((q) => [q.n, q.type]), [[13, 'ds'], [17, 'tln'], [18, 'tln']]);
  const q = questions[0];
  assert.equal(q.tf.length, 4); assert.deepEqual(q.tfTrue, [false, true, false, false]);
  assert.equal(questions[1].stem, 'Tính $1+1$.');
  assert.ok(questions[2].stem.startsWith('Tính $2+2$'));
  assert.ok(!questions[2].stem.includes('HẾT'));
  const c = convertWord(DS);
  assert.ok(c.tex.includes('\\choiceTF') && c.tex.includes('{\\True Một ý khác.}'));
  assert.ok(c.tex.includes('\\shortans{}'));
});

t('không có gợi ý loại và không có phương án: để dạng tự luận và báo rõ', () => {
  const { questions } = parseWord('\\textbf{Câu 1.} Chứng minh rằng $a>0$.\n');
  assert.equal(questions[0].type, 'tl'); assert.ok(questions[0].issues[0].startsWith('Không rõ loại'));
});

t('nhiều phương án bị gạch chân thì không đoán đáp án', () => {
  const { questions } = parseWord('\\textbf{Câu 1.} Đề.\n\n\\underline{A.} x \\underline{B.} y C. z D. w\n');
  assert.equal(questions[0].correct, -1); assert.ok(questions[0].issues.some((s) => s.startsWith('Nhiều phương án')));
});

t('danh sách enumerate 4 mục trong câu đúng/sai', () => {
  const tex = String.raw`\textbf{PHẦN II.} \textbf{Câu trắc nghiệm đúng sai.}

\textbf{Câu 1.} Cho hàm số.

\begin{enumerate}
\def\labelenumi{\alph{enumi})}
\tightlist
\item Một.
\item Hai.
\item Ba.
\item Bốn.
\end{enumerate}
`;
  const { questions } = parseWord(tex);
  assert.equal(questions[0].type, 'ds'); assert.deepEqual(questions[0].tf, ['Một.', 'Hai.', 'Ba.', 'Bốn.']);
});

const BANG = (cols: number, body: string, head = '') => String.raw`{\def\LTcaptype{none} % do not increment counter
\begin{longtable}[]{@{}
${Array(cols).fill(String.raw`  >{\raggedright\arraybackslash}p{(\linewidth - 6\tabcolsep) * \real{0.2061}}`).join('\n')}@{}}
\toprule\noalign{}
${head}\endhead
\bottomrule\noalign{}
\endlastfoot
${body}
\end{longtable}
}`;

t('phương án xếp trong bảng Word: tách đủ A–D, nhận \\ul là gạch chân, không lẫn mã bảng', () => {
  const { questions, tex } = convertWord(String.raw`\textbf{Câu 1.} Hàm số nào?

${BANG(4, String.raw`\textbf{A.} \(3\) & \textbf{\ul{B.}} \(\begin{pmatrix} 1 & 2 \\ 3 & 4 \end{pmatrix}\) & \textbf{C.} \(2\) & \textbf{D.} \(0\) \\`)}

\textbf{Lời giải.} Vì thế.

\textbf{Câu 2.} Câu nào là mệnh đề?

${BANG(2, String.raw`\textbf{A.} Một & \textbf{B.} Hai \\
\textbf{C.} Ba & \textbf{D.} Bốn \\`)}`);
  assert.deepEqual(questions[0].options, [String.raw`\(3\)`, String.raw`\(\begin{pmatrix} 1 & 2 \\ 3 & 4 \end{pmatrix}\)`, String.raw`\(2\)`, String.raw`\(0\)`]);
  assert.equal(questions[0].correct, 1); assert.equal(questions[0].stem, 'Hàm số nào?'); assert.equal(questions[0].solution, 'Vì thế.');
  assert.deepEqual(questions[1].options, ['Một', 'Hai', 'Ba', 'Bốn']); assert.equal(questions[1].correct, -1);
  assert.ok(!/longtable|LTcaptype|raggedright/.test(tex));
});

t('bảng số liệu trong đề được giữ thành tabular, kể cả hàng tiêu đề', () => {
  const { questions } = convertWord(String.raw`\textbf{Câu 1.} Cho bảng

${BANG(2, String.raw`Tần số & 5 \\`, String.raw`\begin{minipage}[b]{\linewidth}\raggedright
Nhóm
\end{minipage} & \begin{minipage}[b]{\linewidth}\raggedright
\([0;10)\)
\end{minipage} \\
\midrule\noalign{}
`)}

\textbf{A.} 1. \textbf{B.} 2. \textbf{C.} 3. \textbf{D.} 4.`);
  assert.ok(questions[0].stem.includes('\\begin{tabular}{|c|c|}\\hline\nNhóm & \\([0;10)\\) \\\\ \\hline\nTần số & 5 \\\\ \\hline\n\\end{tabular}'), questions[0].stem);
  assert.equal(questions[0].options.length, 4);
});

t('đề và hình đặt cạnh nhau trong bảng: hình về đề bài; phương án là hình không làm mất dấu }', () => {
  const HINH = '% HÌNH TRONG WORD: a.png (chưa nhập)\n';
  const c = convertWord(`${BANG(2, `\\textbf{Câu 1.} Cho đồ thị như hình bên.\n\n\\textbf{A.} 1\n\n\\textbf{\\ul{B.}} 2\n\n\\textbf{C.} 3\n\n\\textbf{D.} 4 & ${HINH} \\\\`)}\n\n\\textbf{Câu 2.} Hình nào?\n\n${BANG(4, ['A', 'B', 'C', 'D'].map((x) => `\\textbf{${x}.} ${HINH}`).join(' & ') + ' \\\\')}`);
  const [q1, q2] = c.questions;
  assert.deepEqual(q1.options, ['1', '2', '3', '4']); assert.equal(q1.correct, 1); assert.ok(q1.stem.endsWith(HINH.trim()));
  assert.equal(q2.options.length, 4); assert.equal(q2.stem, 'Hình nào?');
  const bare = c.tex.replace(/%[^\n]*/g, '');
  assert.equal(bare.split('{').length, bare.split('}').length, 'ngoặc cân bằng khi bỏ chú thích');
});

t('dòng "Đáp án: …" cuối câu (Word do HEdu xuất): nhận loại và đáp án, không dính vào đề hay ý d', () => {
  const { questions: q } = parseWord(String.raw`\textbf{Câu 1.} Hỏi gì?

\textbf{A.} 1. \textbf{B.} 2. \textbf{C.} 3. \textbf{D.} 4.

\textbf{Đáp án:} C

\textbf{Câu 2.} Xét các ý.

\textbf{a)} Một. \textbf{b)} Hai. \textbf{c)} Ba. \textbf{d)} Bốn.

\textbf{Đáp án:} Đ S Đ S

\textbf{Lời giải.} Tính.

\textbf{Câu 3.} Tính giá trị.

\textbf{Đáp án:} $-0{,}5$

\textbf{Lời giải.} Tính.

\textbf{Câu 4.} Chứng minh.

\textbf{Đáp án:} xem hình vẽ
`);
  assert.deepEqual(q.map((x) => x.type), ['tn', 'ds', 'tln', 'tl']);
  assert.equal(q[0].correct, 2); assert.equal(q[0].options[3], '4.');
  assert.deepEqual(q[1].tfTrue, [true, false, true, false]); assert.equal(q[1].tf[3], 'Bốn.');
  assert.equal(q[2].answer, '-0,5'); assert.equal(q[2].stem, 'Tính giá trị.');
  assert.ok(q[3].stem.includes('xem hình vẽ'));
});
