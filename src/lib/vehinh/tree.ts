// Sơ đồ cây xác suất: các nhánh lồng nhau → mã TikZ, toạ độ tính sẵn theo tầng.
import { num, r3 } from './expr';
import { asTex, colorName, type Line } from './emit';

export interface Nut { /** biến cố */ e: string; /** xác suất; trống = phần còn lại */ p: string; k: Nut[]; c?: string }
export interface Cay { k: Nut[]; /** chữ trên nhánh */ kieu: 'so' | 'kh' | 'ca' | 'trong'; khung: boolean; tich: boolean; /** tên các tầng, cách nhau ; */ tang: string; goc: string }
const N = (e: string, p = '', k: Nut[] = []): Nut => ({ e, p, k });
const twice = (a: [string, string][], d: number): Nut[] => (d ? a.map(([e, p]) => N(e, p, twice(a, d - 1))) : []);
const C = (k: Nut[], x: Partial<Cay> = {}): Cay => ({ k, kieu: 'so', khung: false, tich: true, tang: '', goc: '', ...x });
export const CAY_MAU: [string, () => Cay][] = [
  ['Xác suất có điều kiện', () => C([N('A', '0,6', [N('B', '0,3'), N('\\overline{B}')]), N('\\overline{A}', '', [N('B', '0,5'), N('\\overline{B}')])])],
  ['Ba trường hợp', () => C(['1', '2', '3'].map((i, n) => N(`A_${i}`, ['0,5', '0,3', ''][n], [N('B', ['0,02', '0,03', '0,04'][n]), N('\\overline{B}')])))],
  ['Lấy 2 bi không hoàn lại', () => C([N('Đỏ', '5/8', [N('Đỏ', '4/7'), N('Xanh')]), N('Xanh', '', [N('Đỏ', '5/7'), N('Xanh')])], { tang: 'Lần 1; Lần 2' })],
  ['Xét nghiệm bệnh', () => C([N('Bệnh', '0,01', [N('+', '0,95'), N('-')]), N('Không bệnh', '', [N('+', '0,02'), N('-')])], { tang: 'Tình trạng; Kết quả' })],
  ['Hai con, gặp một đứa', () => C([N('Hai trai', '1/4', [N('Gặp trai', '1')]), N('Một trai, một gái', '1/2', [N('Gặp trai', '1/2'), N('Gặp gái')]), N('Hai gái', '', [N('Gặp gái', '1')])])],
  ['Hai xạ thủ', () => C([N('A trúng', '0,8', [N('B trúng', '0,7'), N('B trượt')]), N('A trượt', '', [N('B trúng', '0,7'), N('B trượt')])])],
  ['Gieo đồng xu 2 lần', () => C(twice([['S', '1/2'], ['N', '']], 2), { tang: 'Lần 1; Lần 2' })],
  ['Gieo đồng xu 3 lần', () => C(twice([['S', '1/2'], ['N', '']], 3), { tang: 'Lần 1; Lần 2; Lần 3' })],
  ['Sơ đồ trống', () => C([N('', '', [N(''), N('')]), N('', '', [N(''), N('')])], { kieu: 'trong', tich: false, khung: true })],
];
const isNum = (s: string) => Number.isFinite(num(s));
/** xác suất từng nhánh: ô trống lấy phần còn lại */
export function probs(k: Nut[]): (number | null)[] {
  const v = k.map((n) => (n.p.trim() && isNum(n.p) ? num(n.p) : null)), blank = k.filter((n) => !n.p.trim()).length;
  if (blank === 1 && v.filter((x) => x === null).length === 1) { const r = 1 - v.reduce<number>((a, b) => a + (b ?? 0), 0); return v.map((x, i) => (k[i].p.trim() ? x : Math.max(0, r))); }
  return v;
}
/** số viết theo kiểu của các số cùng nhóm: đang dùng phân số thì ra phân số */
function show(x: number, like: Nut[]): string { if (like.some((n) => /\//.test(n.p))) for (let d = 1; d <= 5000; d++) { const k = Math.round(x * d); if (Math.abs(k / d - x) < 1e-10) return d === 1 ? String(k) : `\\frac{${k}}{${d}}`; } return r3(x, 4).replace('.', '{,}'); }
export function cayLoi(t: Cay): string {
  const go = (k: Nut[], at: string): string => { const v = probs(k); if (v.some((x) => x !== null && (x < -1e-9 || x > 1 + 1e-9))) return `Xác suất${at} phải nằm từ 0 đến 1.`; if (k.length && v.every((x) => x !== null)) { const s = v.reduce<number>((a, b) => a + b!, 0); if (Math.abs(s - 1) > 1e-6) return `Tổng xác suất các nhánh${at} là ${r3(s, 4).replace('.', ',')}, phải bằng 1.`; } for (const n of k) { const r = go(n.k, ` từ “${n.e.replace(/\\overline\{(.*?)\}/g, '$1 gạch')}”`); if (r) return r; } return ''; };
  return t.kieu === 'trong' ? '' : go(t.k, '');
}
const word = (s: string) => (/^[^\s]{0,3}$/.test(s) || /[\\_^]/.test(s) ? (s.trim() ? asTex(/^[+-]$/.test(s) || /[\\_^]/.test(s) ? `$${s}$` : s) : '') : s), bare = (s: string) => { const w = word(s); return w.startsWith('$') ? w.slice(1, -1) : `\\text{${w}}`; };
export function cayTex(t: Cay): Line[] {
  const L: Line[] = [], put = (s: string, ...ids: string[]) => L.push({ s: `  ${s}`, ids }), leaves = (n: Nut): number => (n.k.length ? n.k.reduce((a, x) => a + leaves(x), 0) : 1), deep = (k: Nut[]): number => (k.length ? 1 + Math.max(...k.map((n) => deep(n.k))) : 0);
  const D = deep(t.k), all = t.k.reduce((a, n) => a + leaves(n), 0), dy = 0.95, tang = t.tang.split(';').map((s) => s.trim());
  // bề rộng chữ lớn nhất của từng tầng quyết định khoảng cách tới tầng sau
  const wide = Array.from({ length: D + 1 }, () => 0.35); const w = (k: Nut[], d: number) => k.forEach((n) => { wide[d] = Math.max(wide[d], word(n.e).replace(/\$|\\[a-z]+|[{}_^]/g, '').length * 0.17 + 0.2); w(n.k, d + 1); }); w(t.k, 1);
  const X = [0]; for (let d = 1; d <= D; d++) X.push(X[d - 1] + 2.2 + (d > 1 ? wide[d - 1] : 0));
  const own: string[] = [], n2 = (x: number) => r3(x, 2), nodes: Line[] = [], ends: Line[] = [];
  let row = 0;
  const go = (k: Nut[], d: number, path: string, chain: Nut[], vals: (number | null)[], groups: Nut[][], from: (y: number) => string): number[] => {
    const v = probs(k);
    return k.map((n, i) => {
      const id = `${path}${path ? '.' : ''}${i}`, ch = [...chain, n], vs = [...vals, v[i]], gs = [...groups, k]; let y: number;
      const slot = L.length; put('', id); // giữ chỗ cho nhánh (vẽ sau khi biết vị trí các con)
      if (n.k.length) { const ys = go(n.k, d + 1, id, ch, vs, gs, () => ''); y = (ys[0] + ys[ys.length - 1]) / 2; } else { y = -row * dy; row++; }
      const cl = n.c ? colorName(n.c) : '', prob = v[i] === null ? asTex(n.p) : `$${n.p.trim() ? asTex(n.p).replace(/^\$|\$$/g, '').replace(/^([\d]+)\/([\d]+)$/, '\\tfrac{$1}{$2}') : show(v[i]!, k).replace('\\frac', '\\tfrac')}$`;
      if (n.c?.[0] === '#') own.push(n.c);
      const cond = chain.length ? `P(${bare(n.e)}\\mid ${chain.map((c) => bare(c.e)).join('')})` : `P(${bare(n.e)})`, num1 = prob.replace(/^\$|\$$/g, '');
      const txt = t.kieu === 'so' ? prob : t.kieu === 'kh' ? (n.e ? `$${cond}$` : '') : t.kieu === 'ca' ? (n.e ? `$${cond}${num1 ? `=${num1}` : ''}$` : prob) : '';
      L[slot] = { ids: [id], s: `@${d}|${n2(X[d])}|${y}|${cl}|${txt}` };
      nodes.push({ ids: [id], s: `  \\node[anchor=west${t.khung ? ', draw, rounded corners=2pt, inner sep=3pt' : ''}${cl ? `, ${cl}` : ''}] at (${n2(X[d])},${n2(y)}) {${word(n.e) || (t.khung ? '\\phantom{$A$}' : '')}};` });
      if (!n.k.length && t.tich) { const ev = ch.map((c) => bare(c.e)).join(ch.some((c) => /\\text/.test(bare(c.e))) ? '\\cap ' : ''), ok = vs.every((x) => x !== null), p = ok ? vs.reduce<number>((a, b) => a * b!, 1) : null; if (ch.length > 1 || ok) ends.push({ ids: [id], s: `  \\node[anchor=west] at (${n2(X[D] + wide[D] + 0.45)},${n2(y)}) {$P(${ev})=${ch.length > 1 ? vs.map((x, j) => (x === null ? asTex(ch[j].p).replace(/\$/g, '') || '?' : show(x, gs[j]).replace('\\frac', '\\tfrac'))).join('\\cdot ') : ''}${ok ? `${ch.length > 1 ? '=' : ''}${show(p!, gs.flat()).replace('\\frac', '\\tfrac')}` : ''}$};` }); }
      return y;
    });
  };
  const top = go(t.k, 1, '', [], [], [], () => ''), y0 = top.length ? (top[0] + top[top.length - 1]) / 2 : 0;
  // vẽ nhánh từ nút cha
  const Y = new Map<string, number>(); L.forEach((l) => { const p = l.s.split('|'); Y.set(l.ids[0], Number(p[2])); });
  L.forEach((l) => { const [d0, x, y, cl, ...tx] = l.s.split('|'), d = Number(d0.slice(1)), id = l.ids[0], pa = id.includes('.') ? id.slice(0, id.lastIndexOf('.')) : '', py = pa ? Y.get(pa)! : y0, px = d > 1 ? X[d - 1] + wide[d - 1] + 0.1 : 0.05, txt = tx.join('|'); l.s = `  \\draw${cl ? `[${cl}]` : ''} (${n2(px)},${n2(py)})--(${x},${n2(Number(y))})${txt ? ` node[midway, ${t.kieu === 'so' ? 'fill=white, inner sep=1.5pt' : `${Number(y) >= py - 1e-6 ? 'above' : 'below'}, sloped, font=\\scriptsize`}]{${txt}}` : ''};`; });
  L.push(...nodes, ...ends); if (t.goc) L.push({ ids: [], s: `  \\node[left] at (0,${n2(y0)}) {${word(t.goc)}};` }); else L.push({ ids: [], s: `  \\fill (0.05,${n2(y0)}) circle (1.2pt);` });
  tang.forEach((s, i) => { if (s && i < D) L.push({ ids: [], s: `  \\node[anchor=west, font=\\footnotesize\\bfseries] at (${n2(X[i + 1] - 0.2)},0.8) {${s}};` }); });
  void all;
  return [{ ids: [], s: '\\begin{tikzpicture}[font=\\footnotesize, line join=round, line cap=round, >=stealth]' }, ...[...new Set(own)].map((c) => ({ ids: [], s: `  \\definecolor{${colorName(c)}}{HTML}{${c.slice(1).toUpperCase()}}` })), ...L, { ids: [], s: '\\end{tikzpicture}' }];
}
