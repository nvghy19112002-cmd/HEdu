// Biểu đồ thống kê: số liệu → mã TikZ (toạ độ là đúng số liệu, tỉ lệ đặt ở x=…cm, y=…cm).
import { num, r3 } from './expr';
import { asTex, colorName, type Line } from './emit';

export type LoaiBd = 'cot' | 'cotkep' | 'doan' | 'quat' | 'ghep' | 'dagiac' | 'hop';
export interface Bd { t: LoaiBd; ten: string; /** tên các mục / các đầu mút nhóm */ muc: string; /** mỗi dòng một dãy số, cách nhau dấu ; */ sl: string; /** tên các dãy */ day: string; tx: string; ty: string; gach: boolean; an: boolean; /** màu riêng từng phần: "dãy-mục" → màu */ mau: Record<string, string> }
export const LOAI_BD: [LoaiBd, string][] = [['cot', 'Cột'], ['cotkep', 'Cột kép'], ['doan', 'Đoạn thẳng'], ['quat', 'Quạt tròn'], ['ghep', 'Tần số ghép nhóm'], ['dagiac', 'Đa giác tần số'], ['hop', 'Hộp']];
const HOC = 'Toán; Văn; Anh; Lí; Hoá', NHOM = '150; 155; 160; 165; 170; 175';
export const bdMau = (t: LoaiBd): Bd => ({ t, ten: '', day: t === 'cotkep' ? 'Lớp 10A; Lớp 10B' : '', tx: t === 'ghep' || t === 'dagiac' ? 'Chiều cao (cm)' : t === 'hop' || t === 'quat' ? '' : 'Môn', ty: t === 'ghep' || t === 'dagiac' ? 'Tần số' : t === 'hop' || t === 'quat' ? '' : 'Số học sinh', gach: false, an: false, mau: {},
  muc: t === 'ghep' || t === 'dagiac' ? NHOM : t === 'hop' ? 'Tổ 1; Tổ 2' : HOC, sl: t === 'cotkep' ? '12; 8; 10; 6; 9\n10; 11; 7; 8; 6' : t === 'ghep' || t === 'dagiac' ? '4; 9; 14; 8; 5' : t === 'hop' ? '3; 5; 6; 8; 10\n4; 6; 7; 8; 9' : '12; 8; 10; 6; 9' });

const parts = (s: string) => s.split(/[;\n]/).map((x) => x.trim()).filter(Boolean);
export const dayS = (s: string): number[][] => s.split('\n').map((l) => l.split(';').map((x) => x.trim()).filter(Boolean).map((x) => num(x))).filter((l) => l.length);
const COL = ['blue!55', 'red!55', 'green!60!black!60', 'orange!75', 'violet!60', 'cyan!65!black!70', 'yellow!75!orange', 'teal!60'], PAT = ['north east lines', 'north west lines', 'crosshatch', 'horizontal lines', 'vertical lines', 'dots', 'grid', 'crosshatch dots'];
const n2 = (x: number) => r3(x, 2), n3 = (x: number) => r3(x, 3), vi = (x: number) => `$${r3(x, 2).replace('.', '{,}')}$`, chu = (s: string) => (/^[\d.,\s-]+$/.test(s) ? asTex(s) : s.includes('$') ? s : s.replace(/%/g, '\\%'));
/** bước chia đẹp để có khoảng 5 vạch */
function step(max: number): number { const p = 10 ** Math.floor(Math.log10(max / 5 || 1)); return [1, 2, 5, 10].map((k) => k * p).find((s) => max / s <= 6.01) ?? p * 10; }

export function bdLoi(m: Bd): string {
  const s = dayS(m.sl), k = parts(m.muc).length; if (!s.length) return 'Chưa có số liệu.';
  if (s.some((l) => l.some((x) => !Number.isFinite(x)))) return 'Có ô số liệu không phải là số.';
  if (m.t === 'ghep' || m.t === 'dagiac') { if (parts(m.muc).some((x) => !Number.isFinite(num(x)))) return 'Đầu mút các nhóm phải là số.'; return s[0].length === k - 1 ? '' : `Có ${k} đầu mút thì cần ${k - 1} tần số (đang có ${s[0].length}).`; }
  if (m.t === 'hop') return s.some((l) => l.length !== 5) ? 'Mỗi dòng cần đúng 5 số: nhỏ nhất; Q1; trung vị; Q3; lớn nhất.' : s.some((l) => l.some((x, i) => i > 0 && x < l[i - 1])) ? 'Năm số của biểu đồ hộp phải tăng dần.' : '';
  if (s.some((l) => l.length !== k)) return `Có ${k} mục thì mỗi dãy cần ${k} số.`;
  if (m.t === 'quat' && (s[0].some((x) => x < 0) || !s[0].some((x) => x > 0))) return 'Biểu đồ quạt cần các số dương.';
  return m.t !== 'quat' && s.flat().some((x) => x < 0) ? 'Số liệu phải là số không âm.' : '';
}
export function bdTex(m: Bd): Line[] {
  const L: Line[] = [], put = (s: string, ...ids: string[]) => L.push({ s: `  ${s}`, ids }), S = dayS(m.sl), K = parts(m.muc), D = parts(m.day);
  const fill = (d: number, i: number, many: boolean) => { const id = `${d}-${i}`, c = m.mau[id], k = many ? i : d; return m.gach ? `pattern=${PAT[k % 8]}${c ? `, pattern color=${colorName(c)}` : ''}` : `fill=${c ? (/[!]/.test(c) ? c : `${colorName(c)}!55`) : COL[k % 8]}`; };
  const head = (o: string) => L.push({ s: `\\begin{tikzpicture}[${o ? `${o}, ` : ''}font=\\footnotesize, line join=round, line cap=round, >=stealth]`, ids: [] }), own = Object.values(m.mau).filter((c) => c[0] === '#');
  const done = () => { L.splice(1, 0, ...[...new Set(own)].map((c) => ({ s: `  \\definecolor{${colorName(c)}}{HTML}{${c.slice(1).toUpperCase()}}`, ids: [] }))); L.push({ s: '\\end{tikzpicture}', ids: [] }); return L; };
  if (m.t === 'quat') {
    head(''); const s = S[0], T = s.reduce((a, b) => a + b, 0); let a = 90; const R = 2;
    s.forEach((v, i) => { const e = a - (360 * v) / T, id = `0-${i}`, h = ((a + e) / 2) * Math.PI / 180; if (v > 0) put(`\\draw[${fill(0, i, true)}] (0,0)--(${n2(a)}:${R}) arc (${n2(a)}:${n2(e)}:${R})--cycle;`, id); if (v > 0 && !m.an) put(`\\node${m.gach ? '[fill=white, inner sep=1pt]' : ''} at (${n2(1.25 * Math.cos(h))},${n2(1.25 * Math.sin(h))}) {$${r3((100 * v) / T, 1).replace('.', '{,}')}\\%$};`, id); a = e; });
    K.forEach((k, i) => { const y = ((K.length - 1) / 2 - i) * 0.55; put(`\\draw[${fill(0, i, true)}] (2.8,${n2(y - 0.13)}) rectangle (3.2,${n2(y + 0.13)}) node[right, yshift=-1.3mm]{${chu(k)}};`, `0-${i}`); });
    if (m.ten) put(`\\node[font=\\bfseries] at (1,2.6) {${m.ten}};`); return done();
  }
  if (m.t === 'hop') {
    const A = S.flat(), lo = Math.min(...A), hi = Math.max(...A), st = step(hi - lo || 1), x0 = Math.floor(lo / st) * st, x1 = Math.ceil(hi / st) * st, ux = 8 / (x1 - x0), yT = S.length;
    head(`x=${n3(ux)}cm`); put(`\\draw[->] (${n2(x0 - st / 2)},0)--(${n2(x1 + st * 0.7)},0)${m.tx ? ` node[below]{${chu(m.tx)}}` : ''};`);
    const tk: string[] = []; for (let x = x0; x <= x1 + 1e-9; x += st) tk.push(n2(x)); put(`\\foreach \\x in {${tk.join(',')}} \\draw (\\x,2pt)--(\\x,-2pt) node[below]{$\\x$};`);
    S.forEach((s, d) => { const y = yT - d, id = `${d}-0`, [a, q1, me, q3, b] = s.map(n2), h = 0.28; put(`\\draw (${a},${n2(y)})--(${q1},${n2(y)}) (${q3},${n2(y)})--(${b},${n2(y)}) (${a},${n2(y - 0.15)})--(${a},${n2(y + 0.15)}) (${b},${n2(y - 0.15)})--(${b},${n2(y + 0.15)});`, id); put(`\\draw[${fill(d, 0, false)}] (${q1},${n2(y - h)}) rectangle (${q3},${n2(y + h)});`, id); put(`\\draw[thick] (${me},${n2(y - h)})--(${me},${n2(y + h)});`, id); if (!m.an) put(`\\foreach \\x in {${[...new Set([a, q1, me, q3, b])].join(',')}} \\node[above] at (\\x,${n2(y + h)}) {$\\x$};`, id); if (K[d]) put(`\\node[left] at (${n2(x0 - st / 2)},${n2(y)}) {${chu(K[d])}};`, id); });
    if (m.ten) put(`\\node[font=\\bfseries] at (${n2((x0 + x1) / 2)},${n2(yT + 0.95)}) {${m.ten}};`); return done();
  }
  const max = Math.max(...S.flat(), 1e-9), st = step(max), top = Math.ceil(max / st - 1e-9) * st, uy = 4.5 / top, hist = m.t === 'ghep' || m.t === 'dagiac', n = hist ? K.length - 1 : K.length, ux = Math.max(m.t === 'cotkep' ? 1.5 : 1.1, Math.min(1.8, 8 / n)), W = n + 0.6;
  head(`x=${n2(ux)}cm, y=${n3(uy)}cm`);
  const ys: string[] = []; for (let y = st; y <= top + 1e-9; y += st) ys.push(n2(y));
  if (!hist) put(`\\foreach \\y in {${ys.join(',')}} \\draw[gray!35, very thin] (0,\\y)--(${n2(n + 0.3)},\\y);`);
  const val = (x: number, v: number, id: string) => { if (!m.an) put(`\\node[above] at (${n2(x)},${n2(v)}) {${vi(v)}};`, id); };
  if (hist) {
    const e = K.map((x) => num(x)), w = Math.min(...e.slice(1).map((x, i) => x - e[i])), px = (x: number) => (x - e[0]) / w * 1 + 0.6; // nhóm không đều thì cột rộng theo độ dài nhóm
    S[0].forEach((v, i) => { const id = `0-${i}`; put(`\\draw[${m.t === 'dagiac' ? `${fill(0, i, false).replace(/!55$/, '!15')}, thin` : fill(0, i, false)}] (${n2(px(e[i]))},0) rectangle (${n2(px(e[i + 1]))},${n2(v)});`, id); val((px(e[i]) + px(e[i + 1])) / 2, v, id); });
    if (m.t === 'dagiac') { const c = e.slice(1).map((x, i) => (px(x) + px(e[i])) / 2), p = [[c[0] - 1, 0], ...c.map((x, i) => [x, S[0][i]]), [c[c.length - 1] + 1, 0]]; put(`\\draw[thick, red] ${p.map(([x, y]) => `(${n2(Math.max(0, x))},${n2(y)})`).join('--')};`, '1-0'); put(`\\foreach \\x/\\y in {${p.map(([x, y]) => `${n2(Math.max(0, x))}/${n2(y)}`).join(',')}} \\fill[red] (\\x,\\y) circle (1.3pt);`, '1-0'); }
    put(`\\foreach \\x/\\t in {${e.map((x) => `${n2(px(x))}/{${r3(x, 2).replace('.', '{,}')}}`).join(',')}} \\draw (\\x,2pt)--(\\x,-2pt) node[below]{$\\t$};`);
    const xe = px(e[e.length - 1]) + (m.t === 'dagiac' ? 1 : 0.6); axis(xe);
  } else {
    if (m.t === 'doan') S.forEach((s, d) => { const c = m.mau[`${d}-0`] ? colorName(m.mau[`${d}-0`]) : ['blue', 'red', 'green!50!black', 'orange'][d % 4]; put(`\\draw[thick, ${c}] ${s.map((v, i) => `(${i + 1},${n2(v)})`).join('--')};`, `${d}-0`); put(`\\foreach \\x/\\y in {${s.map((v, i) => `${i + 1}/${n2(v)}`).join(',')}} \\fill[${c}] (\\x,\\y) circle (1.5pt)${m.an ? '' : ' node[above, black]{$\\y$}'};`, `${d}-0`); });
    else { const g = m.t === 'cotkep' ? S.length : 1, w = m.t === 'cotkep' ? 0.76 / g : 0.56; S.slice(0, g).forEach((s, d) => s.forEach((v, i) => { const x = i + 1 - (g * w) / 2 + d * w, id = `${d}-${i}`, own1 = m.mau[id] ? fill(d, i, false) : m.mau[`${d}-*`] ? fill(d, i, false) : fill(d, i, false); put(`\\draw[${own1}] (${n2(x)},0) rectangle (${n2(x + w)},${n2(v)});`, id); val(x + w / 2, v, id); })); }
    put(`\\foreach \\x/\\t in {${K.map((k, i) => `${i + 1}/{${chu(k)}}`).join(',')}} \\node[below, text height=1.6ex, text depth=.4ex] at (\\x,0) {\\t};`);
    if (D.length && S.length > 1) D.slice(0, S.length).forEach((t, d) => put(m.t === 'doan' ? `\\draw[thick, ${m.mau[`${d}-0`] ? colorName(m.mau[`${d}-0`]) : ['blue', 'red', 'green!50!black', 'orange'][d % 4]}] (${n2(n + 0.7)},${n2(top * (0.95 - d * 0.12))})--+(0.3,0) node[right, black]{${chu(t)}};` : `\\draw[${fill(d, 0, false)}] (${n2(n + 0.7)},${n2(top * (0.92 - d * 0.12))}) rectangle +(0.25,${n2(top * 0.06)}) node[right, yshift=-1.3mm]{${chu(t)}};`, `${d}-0`));
    axis(W);
  }
  function axis(w: number): void { put(`\\draw[->] (0,0)--(${n2(w + 0.15)},0)${m.tx ? ` node[below right]{${chu(m.tx)}}` : ''};`); put(`\\draw[->] (0,0)--(0,${n2(top * 1.15)})${m.ty ? ` node[above]{${chu(m.ty)}}` : ''};`); put(`\\foreach \\y in {${ys.join(',')}} \\draw (2pt,\\y)--(-2pt,\\y) node[left]{$\\y$};`); put('\\node[below left] at (0,0) {$0$};'); if (m.ten) put(`\\node[font=\\bfseries] at (${n2(w / 2)},${n2(top * 1.32)}) {${m.ten}};`); }
  return done();
}
