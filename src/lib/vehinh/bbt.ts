// Bảng biến thiên / bảng xét dấu: tự khảo sát hàm số rồi sinh mã tkz-tab; mọi ô vẫn sửa tay được.
import { ev, parse, pretty, texOf, type Ast } from './expr';
import { asymptotes } from './scene';

export type Dau = '+' | '-' | '' | 'h';
export interface Cot { x: string; /** tại đây y' … */ d: '' | '0' | '||'; y: string; /** giá trị bên phải khi hàm gián đoạn */ y2: string; /** y'' tại đây */ dd: '' | '0' | '||' }
export interface Bbt { /** tên biến, tên hàm */ v: string; n: string; f: string; /** chỉ xét trên [a; b] */ a: string; b: string; cols: Cot[]; /** dấu y', y'' trên từng khoảng; h = không xác định */ s: Dau[]; s2: Dau[]; dd: boolean; chi: boolean; fx: boolean; /** bảng xét dấu nhiều dòng; có = đang dùng thay cho bảng biến thiên */ xd?: Xd; /** chỉnh tay cỡ bảng, bỏ trống = tự tính: độ rộng cột đầu, khoảng cách hai mốc (cm); bo = không khung ngoài */ cot1?: number; gian?: number; bo?: boolean }
/** một dòng xét dấu: ở mỗi mốc là 0, || (không xác định) hoặc vạch chấm; `s` = dấu trên từng khoảng */
export interface Hang { n: string; d: ('0' | '||' | 't')[]; s: Dau[] }
export interface Xd { bt: string; xs: string[]; hang: Hang[] }

const N = (v: number): Ast => ({ k: 'num', v }), B = (op: '+' | '-' | '*' | '/' | '^', a: Ast, b: Ast): Ast => ({ k: 'bin', op, a, b }), Fn = (n: string, ...a: Ast[]): Ast => ({ k: 'fn', n, a });
const has = (a: Ast, v: string): boolean => (a.k === 'var' ? a.n === v : a.k === 'neg' ? has(a.a, v) : a.k === 'bin' ? has(a.a, v) || has(a.b, v) : a.k === 'fn' ? a.a.some((x) => has(x, v)) : false);
/** đạo hàm theo biến v (không rút gọn, chỉ để tính giá trị) */
export function diff(a: Ast, v: string): Ast {
  if (!has(a, v)) return N(0);
  if (a.k === 'var') return N(1);
  if (a.k === 'neg') return { k: 'neg', a: diff(a.a, v) };
  if (a.k === 'bin') {
    const { a: p, b: q } = a, P = () => diff(p, v), Q = () => diff(q, v);
    if (a.op === '+' || a.op === '-') return B(a.op, P(), Q());
    if (a.op === '*') return B('+', B('*', P(), q), B('*', p, Q()));
    if (a.op === '/') return B('/', B('-', B('*', P(), q), B('*', p, Q())), B('^', q, N(2)));
    if (!has(q, v)) return B('*', B('*', q, B('^', p, B('-', q, N(1)))), P());
    return B('*', a, has(p, v) ? B('+', B('*', Q(), Fn('ln', p)), B('/', B('*', q, P()), p)) : B('*', Q(), Fn('ln', p)));
  }
  if (a.k !== 'fn') return N(0);
  const u = a.a[a.a.length - 1], du = diff(u, v), sq = (x: Ast) => B('^', x, N(2));
  const T: Record<string, () => Ast> = {
    sin: () => Fn('cos', u), cos: () => ({ k: 'neg', a: Fn('sin', u) }), tan: () => B('+', N(1), sq(a)), cot: () => ({ k: 'neg', a: B('+', N(1), sq(a)) }),
    asin: () => B('/', N(1), Fn('sqrt', B('-', N(1), sq(u)))), acos: () => B('/', N(-1), Fn('sqrt', B('-', N(1), sq(u)))), atan: () => B('/', N(1), B('+', N(1), sq(u))),
    sqrt: () => B('/', N(0.5), a), cbrt: () => B('/', N(1 / 3), sq(a)), ln: () => B('/', N(1), u), log: () => B('/', N(1 / Math.LN10), u), exp: () => a, abs: () => B('/', u, a), logb: () => B('/', N(1), B('*', u, Fn('ln', a.a[0]))),
  };
  const g = T[a.n]; if (!g) throw new Error(`Chưa lấy được đạo hàm của ${a.n}.`);
  return B('*', g(), du);
}

/** "s(t)=t^3-3t" → tên hàm, tên biến, biểu thức */
export function readName(src: string, n = 'y'): { n: string; v: string; f: string } {
  const m = /^\s*([A-Za-z]\w*)\s*(?:\(\s*([a-zA-Z])\s*\))?\s*=\s*(.+)$/s.exec(src);
  const f = m ? m[3] : src, v = m?.[2] ?? (/(?<![a-z])x(?![a-z])/i.test(f) || !/(?<![a-z\\])t(?![a-z])/.test(f) ? 'x' : 't');
  return { n: m ? (m[2] ? `${m[1]}(${m[2]})` : m[1]) : n, v, f };
}
const INF = '+\\infty', NINF = '-\\infty';
const val = (y: number) => (Number.isFinite(y) ? pretty(Math.abs(y) < 1e-7 ? 0 : y) : y > 0 ? INF : NINF);
function limit(f: (x: number) => number, xs: number[]): number {
  const y = xs.map(f).filter((v) => !Number.isNaN(v)); if (!y.length) return NaN;
  const l = y[y.length - 1], m = y[Math.max(0, y.length - 3)]; if (!Number.isFinite(l)) return l;
  if (Math.abs(l) > 6 && Math.abs(l) > 1.3 * Math.abs(m)) return l > 0 ? Infinity : -Infinity;
  const r = Math.round(l * 1e4) / 1e4; return Math.abs(r - l) < 3e-5 ? r : l;
}

/** Khảo sát hàm số trên R (hoặc trên [a; b]) và lập các cột của bảng. */
export function khaoSat(src: string, a = '', b = '', chi = false): Pick<Bbt, 'v' | 'n' | 'f' | 'cols' | 's' | 's2'> {
  const q = readName(src), t = parse(q.f, [q.v]), at = (A: Ast) => (x: number) => { try { return ev(A, { [q.v]: x }); } catch { return NaN; } };
  const one = (z: string, d: number) => (z.trim() ? ev(parse(z.replace(/\+?\\?inf(ty|inity)?|∞/i, '1/0'), []), {}) : d), lo = one(a, -Infinity), hi = one(b, Infinity);
  if (!(lo < hi)) throw new Error('Đầu trái phải nhỏ hơn đầu phải.');
  const f = at(t), d1A = diff(t, q.v), d1 = at(d1A), d2A = diff(d1A, q.v), d2 = at(d2A), g = chi ? f : d1;
  const L = Math.max(lo, -40), R = Math.min(hi, 40), S = 8000, X = (i: number) => (i <= 0 ? L : i >= S ? R : L + ((R - L) * (i + 0.01273)) / S), ok = (x: number) => Number.isFinite(f(x));
  const snap = (x: number) => { for (const k of [1, 2, 3, 4, 5, 6, 12, 60]) { const r = Math.round(x * k) / k; if (Math.abs(r - x) < 1e-6) return r; } return x; };
  interface Pt { x: number; k: 'end' | 'bien' | 'pole' | '0' | 'goc' | '02' }
  const P: Pt[] = [], add = (x: number, k: Pt['k']) => { x = snap(x); if (x < lo - 1e-9 || x > hi + 1e-9) return; const o = P.find((p) => Math.abs(p.x - x) < 1e-5); if (!o) P.push({ x, k }); else if (o.k === '0' && k !== '0' && k !== '02') o.k = k; };
  add(lo, 'end'); add(hi, 'end');
  const bis = (A: number, C: number, same: (x: number) => boolean) => { for (let i = 0; i < 80; i++) { const m = (A + C) / 2; if (same(m)) A = m; else C = m; } return (A + C) / 2; };
  for (let i = 1; i <= S; i++) { const p = X(i - 1), x = X(i), o = ok(p); if (o !== ok(x)) add(bis(p, x, (m) => ok(m) === o), 'bien'); }
  asymptotes(f, L, R).v.forEach((x) => add(x, 'pole'));
  const roots = (h: (x: number) => number, near: (x: number, y: number) => void) => { for (let i = 1; i <= S; i++) { const p = X(i - 1), x = X(i), u = h(p), w = h(x); if (!Number.isFinite(u) || !Number.isFinite(w)) continue; if (u === 0) { if (w !== 0 && h(X(i - 2)) !== 0) near(p, 0); } else if (u * w < 0) { const z = bis(p, x, (m) => h(m) * u > 0); near(z, Math.min(Math.abs(h(z - 1e-9)), Math.abs(h(z + 1e-9)), Math.abs(h(snap(z))) || 0)); } } };
  roots(g, (x, y) => { if (!P.some((p) => p.k === 'pole' && Math.abs(p.x - x) < 1e-5)) add(x, y < 1e-4 ? '0' : 'goc'); });
  // nghiệm bội chẵn: đạo hàm triệt tiêu mà không đổi dấu
  roots(chi ? d1 : d2, (x) => { if (Math.abs(g(snap(x))) < 1e-9) add(x, '0'); });
  if (!chi) for (const x of [0, ...asymptotes(d1, L, R).v]) if (x > lo && x < hi && !Number.isFinite(d1(x)) && ok(x)) add(x, 'goc'); // liên tục nhưng không có đạo hàm
  P.sort((p, r) => p.x - r.x);
  if (P.length > 9) throw new Error('Hàm số có quá nhiều mốc. Hãy ghi thêm “từ x = … đến x = …”.');
  // bỏ hẳn phần đầu / cuối không thuộc tập xác định
  const inside = (i: number) => { const p = P[i].x, r = P[i + 1].x; return Number.isFinite(p) ? (Number.isFinite(r) ? (p + r) / 2 : p + 1.2345) : Number.isFinite(r) ? r - 1.2345 : 0.12345; };
  while (P.length > 2 && !ok(inside(0))) P.shift(); while (P.length > 2 && !ok(inside(P.length - 2))) P.pop();
  if (!ok(inside(0)) && P.length === 2) throw new Error('Hàm số không xác định trên khoảng này.');
  const sg = (h: (x: number) => number, i: number): Dau => { const x = inside(i); if (!ok(x)) return 'h'; const y = h(x); return Math.abs(y) < 1e-12 || Number.isNaN(y) ? '' : y > 0 ? '+' : '-'; };
  const lim = (x: number, s: 1 | -1) => limit(f, Number.isFinite(x) ? [1e-2, 1e-3, 1e-4, 1e-6, 1e-8, 1e-10].map((e) => x + s * e) : [1e2, 1e3, 1e4, 1e5, 1e6, 1e7].map((e) => -s * e));
  const E = P.length - 1, cols = P.map(({ x, k }, i): Cot => {
    const c: Cot = { x: val(x), d: '', y: '', y2: '', dd: '' }, own = Number.isFinite(x) ? f(x) : NaN, dfd = Number.isFinite(own);
    if (Number.isFinite(x)) { const e = d2(x); if (Number.isFinite(e) && Math.abs(e) < 1e-7) c.dd = '0'; else if (!Number.isFinite(e)) c.dd = '||'; }
    if (i === 0 || i === E) { c.y = val(dfd ? own : lim(x, i ? -1 : 1)); if (Number.isFinite(x)) c.d = !dfd ? '||' : k === '0' ? '0' : k === 'bien' && !Number.isFinite(g(x)) ? '||' : ''; if (c.d === '||' && !dfd) c.y2 = '!'; return c; }
    c.d = k === '0' ? '0' : k === '02' ? '' : '||';
    if (dfd && k !== 'pole') { c.y = val(own); return c; }
    const hl = ok(inside(i - 1)), hr = ok(inside(i)); c.y = hl ? val(lim(x, -1)) : ''; c.y2 = hr ? val(lim(x, 1)) : ''; return c;
  });
  return { ...q, cols, s: P.slice(1).map((_, i) => sg(g, i)), s2: P.slice(1).map((_, i) => sg(d2, i)) };
}
/** thêm mốc của y'' vào bảng (khi bật dòng y'') */
export function khaoSat2(src: string, a = '', b = ''): Pick<Bbt, 'v' | 'n' | 'f' | 'cols' | 's' | 's2'> {
  const m = khaoSat(src, a, b), t = diff(parse(m.f, [m.v]), m.v), d2 = diff(t, m.v), h = (x: number) => ev(d2, { [m.v]: x }), f = (x: number) => ev(parse(m.f, [m.v]), { [m.v]: x });
  const at = m.cols.map((c) => (/infty/.test(c.x) ? (c.x[0] === '-' ? -40 : 40) : ev(parse(c.x, []), {}))), cols: Cot[] = [], s: Dau[] = [], s2: Dau[] = [];
  m.cols.forEach((c, i) => {
    cols.push(c); if (i === m.cols.length - 1) return;
    const z: number[] = [], n = 1200; if (m.s[i] !== 'h') for (let k = 1; k < n; k++) { let p = at[i] + ((at[i + 1] - at[i]) * (k + 0.0137)) / (n + 1), q = p + (at[i + 1] - at[i]) / (n + 1); if (q >= at[i + 1] - 1e-9) break; const u = h(p); if (u * h(q) < 0) { for (let r = 0; r < 70; r++) { const w = (p + q) / 2; if (h(w) * u > 0) p = w; else q = w; } if (Math.abs(p - at[i]) > 1e-5 && Math.abs(p - at[i + 1]) > 1e-5) z.push(p); } }
    const pts = [at[i], ...z, at[i + 1]]; pts.slice(1).forEach((p, k) => { const x = (pts[k] + p) / 2; s.push(m.s[i]); s2.push(m.s[i] === 'h' ? 'h' : Math.abs(h(x)) < 1e-12 ? '' : h(x) > 0 ? '+' : '-'); if (k < z.length) cols.push({ x: val(p), d: '', y: val(f(p)), y2: '', dd: '0' }); });
  });
  if (cols.length > 9) throw new Error('Hàm số có quá nhiều mốc. Hãy tắt dòng y″ hoặc ghi khoảng cần xét.');
  return { ...m, cols, s, s2 };
}

/** ô người dùng gõ: inf, sqrt(3)/2, m+1, LaTeX… → LaTeX */
export function cell(s: string): string {
  const t = s.trim().replace(/^\$|\$$/g, ''); if (!t) return '';
  if (/^([+-]?)\s*(\\infty|inf|oo|∞)$/i.test(t)) return `${t[0] === '-' ? '-' : '+'}\\infty`;
  if (/\\/.test(t)) return t;
  return texOf(t, ['x', 't', 'm', 'a', 'b', 'c', 'n', 'k', 'p', 'q']);
}
const W = (s: string) => { const c = cell(s); return c ? `$${c}$` : ''; };
export const BBT0: Bbt = { v: 'x', n: 'y', f: 'x^3-3x+1', a: '', b: '', cols: [{ x: '-\\infty', d: '', y: '-\\infty', y2: '', dd: '' }, { x: '-1', d: '0', y: '3', y2: '', dd: '' }, { x: '1', d: '0', y: '-1', y2: '', dd: '' }, { x: '+\\infty', d: '', y: '+\\infty', y2: '', dd: '' }], s: ['+', '-', '+'], s2: ['', '', ''], dd: false, chi: false, fx: false };
export const deriv = (n: string, k = 1) => { const q = "'".repeat(k), m = /^(\w+)(\(.*\))$/.exec(n); return m ? `${m[1]}${q}${m[2]}` : `${n}${q}`; };

/** dòng tuỳ chọn của bảng: số tự tính, hoặc số gõ tay nếu nằm trong khoảng dùng được */
const co = (m: Bbt, lgt: number, esp: number) => { const g = (x: number | undefined, tu: number, a: number, b: number) => (x !== undefined && x >= a && x <= b ? x : tu); return `  \\tkzTabInit[nocadre${m.bo ? '' : '=false'}, lgt=${g(m.cot1, lgt, 0.5, 8)}, espcl=${g(m.gian, esp, 0.8, 8)}, deltacl=0.6]`; };
export function bbtTex(m: Bbt): { text: string; /** cột ứng với từng dòng */ rows: string[] } {
  if (m.xd) { const L = xdTex(m, m.xd); return { text: L.join('\n'), rows: L }; }
  const n = m.cols.length, name = m.fx && !/\(/.test(m.n) ? `f(${m.v})` : m.n, dn = (k: number) => deriv(name, k), tall = m.cols.some((c) => /frac/.test(cell(c.y) + cell(c.y2))) ? '2.6' : '2';
  const xh = m.cols.some((c) => /frac/.test(cell(c.x))) ? '1' : '0.7', line = (d: string[], s: Dau[]) => `  \\tkzTabLine{${d.flatMap((c, i) => [c === '||' ? 'd' : c === '0' ? '0' : '', ...(i < n - 1 ? [s[i]] : [])]).join(', ')}}`;
  const long = Math.max(...m.cols.map((c) => cell(c.y).replace(/\\[a-z]+|[{}]/g, '').length + cell(c.y2).replace(/\\[a-z]+|[{}]/g, '').length)), esp = n > 7 ? 1.7 : n > 5 ? 2 : long > 10 ? 3 : 2.5, lgt = name.length > 5 ? 1.6 : 1.2;
  const L = ['\\begin{tikzpicture}', co(m, lgt, esp), `    {$${m.v}$/${xh}, ${m.chi ? `$${name}$/0.7` : `$${dn(1)}$/0.7${m.dd ? `, $${dn(2)}$/0.7` : ''}, $${name}$/${tall}`}}`, `    {${m.cols.map((c) => W(c.x)).join(', ')}}`, line(m.cols.map((c) => c.d), m.s)];
  if (!m.chi) {
    if (m.dd) L.push(line(m.cols.map((c) => c.dd), m.s2));
    const V = m.cols.map((c, i) => {
      const l = i ? m.s[i - 1] : 'x', r = i < n - 1 ? m.s[i] : 'x', lp = l === '+' ? '+' : '-', rp = r === '+' ? '-' : '+', hl = i > 0 && l !== 'h', hr = i < n - 1 && r !== 'h', br = c.d === '||';
      if (!hl && !hr) return 'R';
      if (!hl) return `${br && c.y2 ? 'D' : ''}${rp}/${W(c.y2 && c.y2 !== '!' ? c.y2 : c.y)}`;
      if (!hr) return `${lp}${r === 'h' ? (br && c.y2 !== '' ? 'DH' : 'CH') : br && c.y2 ? 'D' : ''}/${W(c.y)}`;
      if (br && c.y2) return `${lp}D${rp}/${W(c.y)}/${W(c.y2)}`;
      return lp === rp ? `${lp}/${W(c.y)}` : 'R';
    });
    L.push(`  \\tkzTabVar{${V.join(', ')}}`);
  }
  L.push('\\end{tikzpicture}');
  return { text: L.join('\n'), rows: L };
}
/** xét dấu nhiều biểu thức trên cùng một bảng; mỗi dòng của `bt` là một biểu thức */
export function xetDau(bt: string, v = 'x'): Xd {
  const l = bt.split('\n').map((x) => x.trim()).filter(Boolean); if (!l.length) throw new Error('Hãy gõ ít nhất một biểu thức.'); if (l.length > 8) throw new Error('Mỗi bảng tối đa 8 dòng.');
  const so = (x: string) => (/infty/.test(x) ? (x[0] === '-' ? -Infinity : Infinity) : ev(parse(x, []), {}));
  const B1 = l.map((src) => { let t; try { t = parse(src, [v]); } catch (e) { throw new Error(`Dòng “${src}”: ${e instanceof Error ? e.message : 'chưa đúng'}`); } return { src, t, m: khaoSat(src, '', '', true).cols.filter((c) => !/infty/.test(c.x)).map((c) => ({ x: so(c.x), t: c.x, d: c.d })) }; });
  const moc = [...B1.flatMap((b) => b.m.filter((c) => c.d))].sort((a, b) => a.x - b.x).filter((c, i, a) => !i || c.x - a[i - 1].x > 1e-6); if (moc.length > 9) throw new Error('Bảng có quá nhiều mốc.');
  const X = moc.map((c) => c.x), mid = [...X.map((x, i) => (i ? (X[i - 1] + x) / 2 : x - 1)), X.length ? X[X.length - 1] + 1 : 0];
  return { bt, xs: [NINF, ...moc.map((c) => c.t), INF], hang: B1.map((b) => ({ n: gon(texOf(b.src, [v])), d: X.map((x) => { const c = b.m.find((q) => Math.abs(q.x - x) < 1e-6 && q.d); return c ? (c.d as '0' | '||') : 't'; }), s: mid.map((x): Dau => { let y = NaN; try { y = ev(b.t, { [v]: x }); } catch { /* không xác định */ } return Number.isFinite(y) ? (y > 0 ? '+' : y < 0 ? '-' : '') : 'h'; }) })) };
}
/** ngoặc thường là đủ khi bên trong không có phân số */
const gon = (t: string) => (/frac/.test(t) ? t : t.replace(/\\(left|right)(?=[()])/g, ''));
function xdTex(m: Bbt, x: Xd): string[] {
  const cao = (t: string) => (/frac/.test(t) ? '1' : '0.7'), dai = Math.max(...x.hang.map((h) => h.n.replace(/\\[a-z]+|[{}]/g, '').length)), n = x.xs.length;
  return ['\\begin{tikzpicture}', co(m, Math.round(Math.min(6, Math.max(1.6, 0.21 * dai + 0.4)) * 10) / 10, n > 7 ? 1.4 : n > 5 ? 1.7 : 2.2), `    {$${m.v}$/${x.xs.some((c) => /frac/.test(cell(c))) ? '1' : '0.7'}, ${x.hang.map((h) => `$${h.n}$/${cao(h.n)}`).join(', ')}}`, `    {${x.xs.map(W).join(', ')}}`,
    ...x.hang.map((h) => `  \\tkzTabLine{${['', ...h.s.flatMap((d, i) => [d, ...(i < h.s.length - 1 ? [h.d[i] === '||' ? 'd' : h.d[i] === '0' ? 'z' : 't'] : [])]), ''].join(', ')}}`), '\\end{tikzpicture}'];
}
export const BBT_MAU: [string, string][] = [['Bậc hai', 'x^2-2x-3'], ['Bậc ba', 'x^3-3x+1'], ['Trùng phương', 'x^4-2x^2+1'], ['Bậc nhất / bậc nhất', '(2x-1)/(x-1)'], ['Bậc hai / bậc nhất', '(x^2-x+1)/(x-1)'], ['√(4−x²)', 'sqrt(4-x^2)'], ['x·e⁻ˣ', 'x*e^(-x)'], ['x − ln x', 'x-ln(x)']];
