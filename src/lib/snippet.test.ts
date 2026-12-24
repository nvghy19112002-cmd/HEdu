import { insertAt, plainSnippet, stemHtml, stemSnippet } from './snippet';
let fail = 0;
const ok = (c: boolean, m: string) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };
console.log('Trích đoạn cho danh sách');
const a = plainSnippet('Cho hàm số $y=\\dfrac{x-1}{x+2}$ có đồ thị \\textbf{như hình} bên. \\hspace{3cm} % ghi chú\n Tính $\\sqrt{x}\\le 3$.');
ok(!/[\\{}$]/.test(a), `không lộ lệnh/ngoặc/đô-la: “${a}”`);
ok(a.includes('(x-1)/(x+2)') && a.includes('như hình') && a.includes('≤'), 'giữ chữ và công thức dưới dạng đọc được');
ok(!a.includes('ghi chú') && !a.includes('3cm'), 'bỏ chú thích % và tham số \\hspace');
const b = plainSnippet('Xét \\begin{tikzpicture}\\draw (0,0)--(1,1);\\end{tikzpicture} hình trên.');
ok(/\[hình\]/.test(b) && !/draw/.test(b), 'hình TikZ thay bằng [hình]');
ok(plainSnippet('x '.repeat(200), 50).length <= 51, 'cắt ngắn có dấu …');
const c = stemSnippet("\\begin{ex}%[2D1H1-1]\n Hàm số $y=x^4-2x^2+3$ có bao nhiêu điểm cực trị?\n \\choice{\\True $3$}{$1$}{$2$}{$0$}\n \\loigiai{$y'=4x^3$}\n\\end{ex}");
ok(c === 'Hàm số y=x⁴-2x²+3 có bao nhiêu điểm cực trị?', `chỉ lấy đề, số mũ đọc được: “${c}”`);
const d = plainSnippet('$u_n=2^{n+1}$, $x^{1/2}$');
ok(d === 'uₙ=2ⁿ⁺¹ , x^(1/2)', `chỉ số dưới/trên: “${d}”`);
// câu #3743: căn trong phân số, căn bậc n, tên hàm sin/cos không được mất trong bảng gọn
const e = plainSnippet(String.raw`Cho $\sin\alpha=\dfrac{1}{5}$. Biết $\cos\alpha=\dfrac{2\sqrt{a}}{b}$, $\sqrt[3]{x+1}$, $N(6;-4)$.`);
ok(e === 'Cho sin α=1/5 . Biết cos α=2√a/b , ³√(x+1) , N(6;-4) .', `căn lồng phân số, căn bậc 3, sin/cos, dấu chấm phẩy: “${e}”`);
const f = plainSnippet(String.raw`$\frac{\sqrt{3}+1}{\sqrt{2}}$`);
ok(f === '(√3+1)/√2', `phân số có căn ở cả tử và mẫu: “${f}”`);
// danh sách câu có công thức thật
const g = stemHtml("\\begin{ex}%[2D1H1-1]\n\\immini{Lãi 5\\% và \\textbf{số $x<\\dfrac{1}{2}$ dương} <b>.}{\\begin{tikzpicture}\\draw (0,0);\\end{tikzpicture}}\n\\choice{\\True $3$}{$1$}{$2$}{$0$}\n\\end{ex}");
ok(g.includes('class="katex"') && g.startsWith('Lãi 5% và số <span') && g.includes('&lt;b&gt;'), 'đề trong danh sách: công thức dựng thật, giữ %, chữ được thoát HTML');
ok(!/tikz|draw|textbf|immini/.test(g.replace(/<[^>]*>/g, '')), 'đề trong danh sách không lộ lệnh LaTeX, không có hình');
ok(plainSnippet('Lãi 5\\% một năm % ghi chú') === 'Lãi 5% một năm', 'dấu \\% không bị coi là chú thích');
const h = '\\begin{ex}%[2D1H1-1]\n Tính đạo hàm\n \\choice{1}{2}{3}{4}\n\\end{ex}';
ok(h.slice(0, insertAt(h, 0)).endsWith('Tính đạo hàm') && insertAt(h, 30) === 30, 'chèn khi con trỏ ở dòng mở câu ⇒ vào cuối đề; con trỏ trong đề thì giữ nguyên');
ok(insertAt('\\begin{ex}Cho', 10) === 10 && insertAt('chữ thường', 0) === 0, 'đề viết liền sau \\begin{ex} hoặc không phải câu ex ⇒ giữ con trỏ');
const tap = plainSnippet(String.raw`Cho $A=\{-1;2\}$, $B=\left\{1\right\}$, $0^\circ<x<180^{\circ}$, $A\setminus B$, \textbf{đậm}`);
ok(tap === 'Cho A={-1;2} , B={1} , 0°<x<180° , A∖ B , đậm', `tập hợp giữ ngoặc nhọn, độ, hiệu hai tập hợp: “${tap}”`);
if (fail) { console.log(`${fail} lỗi`); process.exit(1); }
