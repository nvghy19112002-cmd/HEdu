// Bộ đọc TikZ của màn Vẽ hình: chạy mã TikZ (phần hay dùng) thành nét, vùng tô, chữ để vẽ ngay lên khung, không cần TeX Live.
// Khung vẽ LUÔN dựng từ mã qua đây nên hình trên màn và mã không lệch nhau. Lệnh chưa hiểu được bỏ qua và ghi vào `errs`; bản in LaTeX vẫn đủ.
import { ev, group, parse, type Ast, type Env } from './expr';
import { tabPrims } from './tkztab';

export type Pt = [number, number];
export type Seg = ['M', Pt] | ['L', Pt] | ['C', Pt, Pt, Pt] | ['Z'];
export interface Txt { p: Pt; tex: string; /** điểm neo theo bề rộng (0 trái … 1 phải) và bề cao (0 trên … 1 dưới) */ ax: number; ay: number; pt: number; c: string; rot?: number; pad: number; /** khung quanh chữ */ bs?: string; bf?: string; round?: boolean; w?: number; op?: number }
export interface Prim {
  /** dòng (từ 0) của lệnh sinh ra nét này; `it` = lượt \foreach */
  ln: number; it?: number;
  path?: Seg[]; stroke?: string; sw?: number; dash?: number[]; so?: number;
  fill?: string; fo?: number; pat?: string; eo?: boolean; grad?: { t: 'ball' | 'h' | 'v'; c: string[] };
  /** mũi tên đầu/cuối */ a0?: string; a1?: string;
  text?: Txt; clip?: Seg[][];
}
export interface ReadOut { prims: Prim[]; pts: Map<string, Pt>; errs: { ln: number; msg: string }[] }

type M = [number, number, number, number, number, number]; // x' = a x + c y + e ; y' = b x + d y + f
const ID: M = [1, 0, 0, 1, 0, 0];
const mul = (p: M, q: M): M => [p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1], p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3], p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5]];
const ap = (m: M, p: Pt): Pt => (m === ID ? p : [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]]);
const inv = (m: M): M => { const D = m[0] * m[3] - m[1] * m[2] || 1e-12; return [m[3] / D, -m[1] / D, -m[2] / D, m[0] / D, (m[2] * m[5] - m[3] * m[4]) / D, (m[1] * m[4] - m[0] * m[5]) / D]; };
const rotM = (deg: number): M => { const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180); return [c, s, -s, c, 0, 0]; };
const add = (a: Pt, b: Pt, k = 1): Pt => [a[0] + k * b[0], a[1] + k * b[1]];
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const len = (a: Pt) => Math.hypot(a[0], a[1]);
export const PT = 2.54 / 72.27; // 1pt theo cm

interface St {
  m: M; ux: Pt; uy: Pt; uz: Pt;
  c: string; draw: string | null; fill: string | null; txt: string | null; lw: number; dash?: string; so: number; fo: number; pat?: string; patc?: string; eo: boolean; grad?: Prim['grad'];
  a0: string; a1: string; tip: string; sh0: number; sh1: number; fs: number; tscale: number; clip?: Seg[][];
  domain: [string, string]; samples: number; vr: string; smooth: boolean; tension: number; cyc: boolean; npath?: string; isect?: string;
  every: string; /** bán kính bo góc (cm) */ rc: number;
  n: { ax: number; ay: number; pos: number | null; sloped: boolean; pad: number; name: string; at: string | null; box: boolean; shape: string; minw: number; minh: number; rot: number; sc: number; dx: number; dy: number; tw: number; quote?: string; ecc: number; rad: number };
}

const NAMED: Record<string, [number, number, number]> = {
  black: [0, 0, 0], white: [255, 255, 255], red: [255, 0, 0], green: [0, 255, 0], blue: [0, 0, 255], cyan: [0, 255, 255], magenta: [255, 0, 255], yellow: [255, 255, 0],
  gray: [128, 128, 128], grey: [128, 128, 128], darkgray: [64, 64, 64], lightgray: [191, 191, 191], brown: [191, 128, 64], lime: [191, 255, 0], olive: [128, 128, 0], orange: [255, 128, 0], pink: [255, 191, 191], purple: [191, 0, 64], teal: [0, 128, 128], violet: [128, 0, 128],
};
const WIDTH: Record<string, number> = { 'ultra thin': 0.1, 'very thin': 0.2, thin: 0.4, semithick: 0.6, thick: 0.8, 'very thick': 1.2, 'ultra thick': 1.6 };
const DASH = ['dashed', 'dotted', 'densely dashed', 'loosely dashed', 'densely dotted', 'loosely dotted', 'dash dot', 'densely dash dot', 'dash dot dot', 'solid'];
const FONT: Record<string, number> = { tiny: 5, scriptsize: 7, footnotesize: 8, small: 9, normalsize: 10, large: 12, Large: 14.4, LARGE: 17.28, huge: 20.74 };
const SIDE: Record<string, [number, number]> = { above: [0.5, 1], below: [0.5, 0], left: [1, 0.5], right: [0, 0.5], 'above left': [1, 1], 'above right': [0, 1], 'below left': [1, 0], 'below right': [0, 0], centered: [0.5, 0.5] };
const ANCH: Record<string, [number, number]> = { north: [0.5, 0], south: [0.5, 1], west: [0, 0.5], east: [1, 0.5], 'north west': [0, 0], 'north east': [1, 0], 'south west': [0, 1], 'south east': [1, 1], center: [0.5, 0.5], base: [0.5, 0.75], 'base west': [0, 0.75], 'base east': [1, 0.75], mid: [0.5, 0.5] };
const TIP = /^(|<|>|<<|>>|\||latex'?|stealth'?|to|Latex|Stealth|Triangle|Circle|Bar|angle \d+|triangle \d+|\{?(Latex|Stealth|Triangle|To|Bar)(\[.*\])?\}?)$/;

/** Tách ở dấu phân cách ngoài mọi ngoặc. */
export function splitTop(s: string, sep = ','): string[] {
  const out: string[] = [];
  let d = 0, from = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\') { i++; continue; }
    if ('{[('.includes(c)) d++; else if ('}])'.includes(c)) d--;
    else if (c === sep && d === 0) { out.push(s.slice(from, i)); from = i + 1; }
  }
  out.push(s.slice(from));
  return out;
}
const unbrace = (s: string): string => { let t = s.trim(); for (;;) { const g = group(t, 0); if (g && g[1] === t.length) t = g[0].trim(); else return t; } };
const stripMath = (s: string) => s.replace(/\\(?:dfrac|tfrac|frac)\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_, a: string, b: string) => (a.length > b.length ? a : b)).replace(/\\(?:text|mathrm|textbf|overrightarrow|vec|overline|widehat|sqrt)\b/g, '').replace(/\\[a-zA-Z]+/g, 'm').replace(/[${}\\^_\s]/g, '');
/** ước lượng cỡ chữ (cm) — đủ để căn khung hình và bắt chuột; trên màn chữ được đo thật */
export function textSize(tex: string, pt: number): Pt { const n = stripMath(tex).length; return [Math.max(0.35, n * 0.52) * pt * PT, (/frac/.test(tex) ? 2 : 1) * pt * PT * 0.85]; }

export function mixColor(c: string, own: ReadonlyMap<string, string>): string | null {
  const base = (n: string): [number, number, number] | null => {
    const k = n.trim(), h = own.get(k);
    if (h) return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
    return NAMED[k] ?? null;
  };
  const p = c.trim().replace(/^-/, '').split('!');
  let cur = base(p[0]);
  if (!cur) return null;
  for (let i = 1; i < p.length; i += 2) {
    const k = Number(p[i]) / 100, o = p[i + 1] === undefined || p[i + 1] === '' ? NAMED.white : base(p[i + 1]);
    if (!Number.isFinite(k) || !o) return null;
    cur = cur.map((v, j) => v * k + o[j] * (1 - k)) as [number, number, number];
  }
  return `#${cur.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}

/** Bẻ đường cong thành chuỗi điểm (mỗi nhánh một chuỗi). */
export function flatten(path: readonly Seg[], n = 16): Pt[][] {
  const out: Pt[][] = [];
  let cur: Pt[] = [], st: Pt = [0, 0];
  for (const s of path) {
    if (s[0] === 'M') { cur = [s[1]]; st = s[1]; out.push(cur); }
    else if (s[0] === 'L') cur.push(s[1]);
    else if (s[0] === 'Z') { cur.push(st); }
    else {
      const a = cur[cur.length - 1];
      for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; cur.push([0, 1].map((k) => u * u * u * a[k] + 3 * u * u * t * s[1][k] + 3 * u * t * t * s[2][k] + t * t * t * s[3][k]) as Pt); }
    }
  }
  return out;
}
export function crossSeg(a: Pt, b: Pt, c: Pt, d: Pt): [Pt, number, number] | null {
  const r = sub(b, a), s = sub(d, c), D = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(D) < 1e-12) return null;
  const q = sub(c, a), t = (q[0] * s[1] - q[1] * s[0]) / D, u = (q[0] * r[1] - q[1] * r[0]) / D;
  return [add(a, r, t), t, u];
}
/** cung elip tâm c, hai bán trục (vectơ) p, q, từ góc a tới b (độ) → các đoạn Bézier */
export function arcSegs(c: Pt, p: Pt, q: Pt, a: number, b: number): Seg[] {
  const n = Math.max(1, Math.ceil(Math.abs(b - a) / 45)), h = ((b - a) / n) * Math.PI / 180, k = (4 / 3) * Math.tan(h / 4), out: Seg[] = [];
  const at = (t: number): Pt => [c[0] + p[0] * Math.cos(t) + q[0] * Math.sin(t), c[1] + p[1] * Math.cos(t) + q[1] * Math.sin(t)];
  const dv = (t: number): Pt => [-p[0] * Math.sin(t) + q[0] * Math.cos(t), -p[1] * Math.sin(t) + q[1] * Math.cos(t)];
  for (let i = 0; i < n; i++) { const t = a * Math.PI / 180 + i * h; out.push(['C', add(at(t), dv(t), k), add(at(t + h), dv(t + h), -k), at(t + h)]); }
  return out;
}
function smoothSegs(p: Pt[], tension: number, closed: boolean): Seg[] {
  const n = p.length, k = 0.2761 * tension, out: Seg[] = [['M', p[0]]];
  const at = (i: number) => p[(i + n) % n];
  const tg = (i: number): Pt => (!closed && (i === 0 || i === n - 1) ? [0, 0] : sub(at(i + 1), at(i - 1)));
  for (let i = 0; i < n - (closed ? 0 : 1); i++) out.push(['C', add(at(i), tg(i), k), add(at(i + 1), tg((i + 1) % n), -k), at(i + 1)]);
  if (closed) out.push(['Z']);
  return out;
}

class Bad extends Error {}

/** biểu thức đã đọc, dùng lại khi kéo hình */
const astCache = new Map<string, Ast>();
function astOf(s: string): Ast { let a = astCache.get(s); if (!a) { a = parse(s, [], true); if (astCache.size > 3000) astCache.clear(); astCache.set(s, a); } return a; }
const UNIT: Record<string, number> = { cm: 1, mm: 0.1, pt: PT, bp: 2.54 / 72, in: 2.54, em: 10 * PT, ex: 4.3 * PT };

class Reader {
  prims: Prim[] = []; pts = new Map<string, Pt>(); errs: ReadOut['errs'] = [];
  private box = new Map<string, Pt>(); // nửa cỡ của nút có tên
  private macros = new Map<string, string>(); private colors = new Map<string, string>(); private styles = new Map<string, string>(); private fns: Env = {}; private named = new Map<string, Seg[]>();
  private tdp: [number, number] = [70, 110]; private it: number | undefined; private ln = 0; private src: string; private nl: number[] = [];
  private tab: Parameters<typeof tabPrims>[0] | null = null;

  constructor(src: string) {
    // xoá chú thích nhưng giữ nguyên vị trí để còn biết số dòng
    this.src = src.replace(/(^|[^\\])%[^\n]*/g, (m, a: string) => a + ' '.repeat(m.length - a.length));
    for (let i = this.src.indexOf('\n'); i >= 0; i = this.src.indexOf('\n', i + 1)) this.nl.push(i);
  }
  private lineAt(i: number) { let a = 0, b = this.nl.length; while (a < b) { const m = (a + b) >> 1; if (this.nl[m] < i) a = m + 1; else b = m; } return a; }
  private fail(msg: string) { if (this.errs.length < 40) this.errs.push({ ln: this.ln, msg }); }
  run(): ReadOut { this.exec(0, this.src.length, this.init()); this.flushTab(); return { prims: this.prims, pts: this.pts, errs: this.errs }; }
  private init(): St {
    return { m: ID, ux: [1, 0], uy: [0, 1], uz: [-0.385, -0.385], c: '#000000', draw: null, fill: null, txt: null, lw: 0.4, so: 1, fo: 1, eo: false, a0: '', a1: '', tip: '>', sh0: 0, sh1: 0, fs: 10, tscale: 1, domain: ['-5', '5'], samples: 25, vr: 'x', smooth: false, tension: 0.55, cyc: false, every: '', rc: 0,
      n: { ax: 0.5, ay: 0.5, pos: null, sloped: false, pad: 3.33, name: '', at: null, box: false, shape: 'rectangle', minw: 0, minh: 0, rot: 0, sc: 1, dx: 0, dy: 0, tw: 0, ecc: 0.6, rad: 0.5 } };
  }

  // ---- số và toạ độ ----
  private sub(s: string, keep?: string): string {
    if (!s.includes('\\') || !this.macros.size) return s;
    for (let g = 0; g < 6; g++) { const t = s.replace(/\\([a-zA-Z]+)(?![a-zA-Z])/g, (m, n: string) => (n !== keep && this.macros.has(n) ? this.macros.get(n)! : m)); if (t === s) break; s = t; }
    return s;
  }
  /** giá trị biểu thức; có đơn vị thì ra cm */
  num(src: string, env?: Env): number { return this.numU(src, env)[0]; }
  private numU(src: string, env?: Env): [number, boolean] {
    const s = unbrace(src).trim();
    if (/^[-+]?\d*\.?\d+$/.test(s)) return [Number(s), false];
    let u = false;
    const t = s.replace(/([\d.)])\s*(cm|mm|pt|bp|in|em|ex)\b/g, (_, a: string, k: string) => { u = true; return `${a}*${UNIT[k]}`; }).replace(/\\([a-zA-Z]+)/g, '$1');
    try { return [ev(astOf(t), env ? { ...this.fns, ...env } : this.fns, true), u]; } catch (e) { throw new Bad(e instanceof Error ? e.message : String(e)); }
  }
  private xyz(s: St, c: string[], env?: Env): Pt {
    let o: Pt = [0, 0];
    c.forEach((e, i) => { const [v, u] = this.numU(e, env); o = u ? add(o, i === 0 ? [v, 0] : [0, v]) : add(o, i === 0 ? s.ux : i === 1 ? s.uy : s.uz, v); });
    if (!Number.isFinite(o[0]) || !Number.isFinite(o[1])) throw new Bad('Toạ độ không tính được.');
    return o;
  }
  private loc(s: St, name: string): Pt | null {
    let n = name.trim(), an = '';
    let p = this.pts.get(n);
    if (!p) { const k = n.lastIndexOf('.'); if (k > 0) { an = n.slice(k + 1); n = n.slice(0, k); p = this.pts.get(n); } }
    if (!p) return null;
    const b = this.box.get(n);
    if (an && b) { const a = ANCH[an]; if (a) p = [p[0] + (a[0] - 0.5) * 2 * b[0], p[1] - (a[1] - 0.5) * 2 * b[1]]; else if (/^[-\d.]+$/.test(an)) { const t = Number(an) * Math.PI / 180, k = 1 / Math.max(Math.abs(Math.cos(t)) / b[0], Math.abs(Math.sin(t)) / b[1]); p = [p[0] + k * Math.cos(t), p[1] + k * Math.sin(t)]; } }
    return s.m === ID ? p : ap(inv(s.m), p);
  }
  /** ruột trong ngoặc tròn → toạ độ trong hệ hiện tại (cm) */
  coord(s: St, raw: string, env?: Env): Pt {
    let c = raw.trim();
    if (c[0] === '[') {
      const g = group(c, 0, '[', ']'); if (!g) throw new Bad('Thiếu dấu ].');
      const t: St = { ...s, m: ID, n: { ...s.n } }; this.opts(t, g[0]);
      return ap(t.m, this.coord(s, c.slice(g[1]), env));
    }
    if (c[0] === '$') return this.calc(s, c.replace(/^\$|\$$/g, ''), env);
    const d = /^intersection\s+of\s+(.+?)\s*--\s*(.+?)\s+and\s+(.+?)\s*--\s*(.+)$/.exec(c);
    if (d) { const q = d.slice(1, 5).map((x) => this.any(s, x)); const r = crossSeg(q[0], q[1], q[2], q[3]); if (!r) throw new Bad('Hai đường song song, không có giao điểm.'); return r[0]; }
    if (c.startsWith('barycentric cs:')) { let w = 0, o: Pt = [0, 0]; for (const t of splitTop(c.slice(15))) { const [n, k] = t.split('='); const v = this.num(k); o = add(o, this.any(s, n), v); w += v; } return [o[0] / w, o[1] / w]; }
    const pl = /^canvas polar cs:|^xy polar cs:|^canvas cs:/.exec(c);
    if (pl) throw new Bad('Chưa đọc được kiểu toạ độ này.');
    const pp = splitTop(c);
    if (pp.length === 2 || pp.length === 3) return this.xyz(s, pp, env);
    const po = splitTop(c, ':');
    if (po.length === 2) {
      const a = this.num(po[0], env) * Math.PI / 180, rr = unbrace(po[1]).split(/\s+and\s+/), [r1, u1] = this.numU(rr[0], env), [r2, u2] = rr[1] ? this.numU(rr[1], env) : [r1, u1];
      return add(u1 ? [r1 * Math.cos(a), 0] : [s.ux[0] * r1 * Math.cos(a), s.ux[1] * r1 * Math.cos(a)], u2 ? [0, r2 * Math.sin(a)] : [s.uy[0] * r2 * Math.sin(a), s.uy[1] * r2 * Math.sin(a)]);
    }
    const h = /^(.+?)\s*(\|-|-\|)\s*(.+)$/.exec(c);
    if (h) { const a = this.any(s, h[1]), b = this.any(s, h[3]); return h[2] === '|-' ? [a[0], b[1]] : [b[0], a[1]]; }
    c = unbrace(c);
    const p = this.loc(s, c);
    if (!p) throw new Bad(`Chưa có điểm “${c}”.`);
    return p;
  }
  private any(s: St, x: string): Pt { const t = x.trim(); return this.coord(s, t[0] === '(' ? t.slice(1, -1) : t); }
  private calc(s: St, src: string, env?: Env): Pt {
    let i = 0, o: Pt = [0, 0], sg = 1;
    const ws = () => { while (/\s/.test(src[i] ?? '')) i++; };
    const point = (): Pt => { ws(); const g = group(src, i, '(', ')'); if (!g) throw new Bad('Phép tính toạ độ $…$ viết chưa đúng.'); i = g[1]; return this.coord(s, g[0], env); };
    for (ws(); i < src.length; ws()) {
      if (src[i] === '+') { sg = 1; i++; ws(); } else if (src[i] === '-') { sg = -1; i++; ws(); }
      let k = 1;
      if (src[i] !== '(' || !this.isCoord(src, i)) { const m = src.indexOf('*(', i); const z = src.indexOf('*', i); const e = m >= 0 ? m : z; if (e < 0) throw new Bad('Phép tính toạ độ $…$ viết chưa đúng.'); k = this.num(src.slice(i, e), env); i = e + 1; }
      let p = point();
      for (ws(); src[i] === '!'; ws()) {
        i++; ws();
        if (src[i] === '(') { const g = group(src, i, '(', ')')!; if (src.slice(g[1]).trimStart()[0] === '!') { const q = point(); ws(); i++; const b = point(), d = sub(b, p), t = ((q[0] - p[0]) * d[0] + (q[1] - p[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2 || 1); p = add(p, d, t); continue; } }
        const e = src.indexOf('!', i); if (e < 0) throw new Bad('Thiếu dấu ! trong phép chia đoạn.');
        const [f, u] = this.numU(src.slice(i, e), env); i = e + 1; ws();
        let ang = 0; if (src[i] !== '(') { const z = src.indexOf(':', i); ang = this.num(src.slice(i, z), env); i = z + 1; }
        const b = point(), d = ap(rotM(ang), sub(b, p));
        p = add(p, d, u ? f / (len(d) || 1) : f);
      }
      o = add(o, p, sg * k); sg = 1;
    }
    return o;
  }
  /** "(…)" này là toạ độ hay là ngoặc của một số nhân với toạ độ? */
  private isCoord(src: string, i: number): boolean { const g = group(src, i, '(', ')'); return !g || src.slice(g[1]).trimStart()[0] !== '*'; }

  // ---- tuỳ chọn ----
  private opts(s: St, raw: string, node = false): void { for (const o of splitTop(raw)) if (o.trim()) this.opt(s, o.trim(), node); }
  private opt(s: St, o: string, node: boolean): void {
    const col = (v: string) => mixColor(unbrace(v), this.colors);
    if (o[0] === '"') { const q = /^"((?:[^"\\]|\\.)*)"'?\s*(.*)$/.exec(o); if (q) { s.n.quote = unbrace(q[1]); if (q[2]) this.opts(s, unbrace(q[2]), true); } return; }
    const eq = splitTop(o, '=');
    const k = eq[0].trim(), v = eq.length > 1 ? o.slice(o.indexOf('=') + 1).trim() : undefined;
    const st = /^(.+?)\/\.(style|append style|pic|default)(?: args)?$/.exec(k);
    if (st) { if (st[2] === 'pic' || st[2] === 'default') { this.styles.set(`${st[2]}:${st[1]}`, unbrace(v ?? '')); return; } const nm = st[1]; this.styles.set(nm, st[2] === 'style' ? unbrace(v ?? '') : `${this.styles.get(nm) ?? ''},${unbrace(v ?? '')}`); if (nm === 'every node') s.every = this.styles.get(nm)!; return; }
    if (this.styles.has(k)) { this.opts(s, this.styles.get(k)!.replace(/#1/g, v ? unbrace(v) : ''), node); return; }
    const T = (t: M) => { s.m = mul(s.m, t); };
    if (v === undefined) {
      if (k in WIDTH) { s.lw = WIDTH[k]; return; }
      if (DASH.includes(k)) { s.dash = k === 'solid' ? undefined : k; return; }
      if (k in SIDE) { [s.n.ax, s.n.ay] = SIDE[k]; return; }
      switch (k) {
        case 'draw': s.draw = s.c; if (node) s.n.box = true; return;
        case 'fill': s.fill = s.c; return;
        case 'smooth': s.smooth = true; return;
        case 'smooth cycle': s.smooth = true; s.cyc = true; return;
        case 'sharp plot': s.smooth = false; return;
        case 'even odd rule': s.eo = true; return;
        case 'midway': s.n.pos = 0.5; return;
        case 'near start': s.n.pos = 0.25; return;
        case 'near end': s.n.pos = 0.75; return;
        case 'very near start': s.n.pos = 0.125; return;
        case 'very near end': s.n.pos = 0.875; return;
        case 'at start': s.n.pos = 0; return;
        case 'at end': s.n.pos = 1; return;
        case 'sloped': s.n.sloped = true; return;
        case 'rounded corners': s.n.shape = k; if (!node) s.rc = 4 * PT; return;
        case 'sharp corners': s.rc = 0; return;
        case 'circle': case 'ellipse': case 'rectangle': s.n.shape = k; return;
        case 'tdplot_main_coords': { const [t, p] = this.tdp.map((x) => x * Math.PI / 180); s.ux = [Math.cos(p), -Math.cos(t) * Math.sin(p)]; s.uy = [Math.sin(p), Math.cos(t) * Math.cos(p)]; s.uz = [0, Math.sin(t)]; return; }
        case 'transform shape': s.tscale = -1; return;
      }
      const a = /^([^-]*)-([^-]*)$/.exec(k);
      if (a && TIP.test(a[1]) && TIP.test(a[2])) { s.a0 = a[1]; s.a1 = a[2]; return; }
      const c = col(k);
      if (c) { s.c = c; s.txt = c; if (s.draw) s.draw = c; if (s.fill && !node) s.fill = c; return; }
      return; // kiểu lạ (decorate, step…): bỏ qua, không ảnh hưởng nét chính
    }
    const dim = () => this.num(v);
    switch (k) {
      case 'color': { const c = col(v); if (c) { s.c = c; s.txt = c; if (s.draw) s.draw = c; if (s.fill) s.fill = c; } return; }
      case 'draw': s.draw = v === 'none' ? null : col(v); if (node) s.n.box = v !== 'none'; return;
      case 'fill': s.fill = v === 'none' ? null : col(v); return;
      case 'text': s.txt = col(v); return;
      case 'line width': s.lw = dim() / PT; return;
      case 'dash pattern': s.dash = v; return;
      case 'opacity': s.so = s.fo = dim(); return;
      case 'draw opacity': s.so = dim(); return;
      case 'fill opacity': s.fo = dim(); return;
      case 'pattern': s.pat = v; return;
      case 'pattern color': s.patc = col(v) ?? undefined; return;
      case 'ball color': s.grad = { t: 'ball', c: [col(v) ?? '#888888'] }; return;
      case 'left color': case 'top color': s.grad = { t: k === 'left color' ? 'h' : 'v', c: [col(v) ?? '#fff', s.grad?.c[1] ?? '#ffffff'] }; return;
      case 'right color': case 'bottom color': s.grad = { t: k === 'right color' ? 'h' : 'v', c: [s.grad?.c[0] ?? '#ffffff', col(v) ?? '#fff'] }; return;
      case '>': s.tip = unbrace(v); return;
      case 'arrows': this.opt(s, unbrace(v), node); return;
      case 'shorten <': s.sh0 = dim(); return; case 'shorten >': s.sh1 = dim(); return;
      case 'scale': if (node) s.n.sc *= dim(); else T([dim(), 0, 0, dim(), 0, 0]); return;
      case 'xscale': T([dim(), 0, 0, 1, 0, 0]); return; case 'yscale': T([1, 0, 0, dim(), 0, 0]); return;
      case 'rotate': if (node) s.n.rot += dim(); else T(rotM(dim())); return;
      case 'xshift': if (node) s.n.dx += dim(); else T([1, 0, 0, 1, dim(), 0]); return; case 'yshift': if (node) s.n.dy += dim(); else T([1, 0, 0, 1, 0, dim()]); return;
      case 'shift': { const p = this.any(s, unbrace(v)); T([1, 0, 0, 1, p[0], p[1]]); return; }
      case 'rotate around': { const b = unbrace(v), i = b.indexOf(':'), p = this.any(s, b.slice(i + 1)); T(mul(mul([1, 0, 0, 1, p[0], p[1]], rotM(this.num(b.slice(0, i)))), [1, 0, 0, 1, -p[0], -p[1]])); return; }
      case 'x': case 'y': case 'z': { const b = unbrace(v), z: Pt = b[0] === '(' ? this.coord({ ...s, ux: [1, 0], uy: [0, 1] }, b.slice(1, -1)) : k === 'y' ? [0, this.num(b)] : [this.num(b), 0]; if (k === 'x') s.ux = z; else if (k === 'y') s.uy = z; else s.uz = z; return; }
      case 'domain': { const d = splitTop(unbrace(v), ':'); if (d.length === 2) s.domain = [d[0], d[1]]; return; }
      case 'samples': s.samples = Math.min(400, Math.max(2, Math.round(dim()))); return;
      case 'variable': s.vr = unbrace(v).replace(/\\/g, ''); return;
      case 'tension': s.tension = dim(); return;
      case 'font': case 'node font': { const f = /\\([a-zA-Z]+)/g; for (let q = f.exec(v); q; q = f.exec(v)) if (q[1] in FONT) s.fs = FONT[q[1]]; return; }
      case 'declare function': for (const d of splitTop(unbrace(v), ';')) this.fn(d); return;
      case 'every node/.style': s.every = unbrace(v); return;
      case 'name path': s.npath = unbrace(v); return;
      case 'name intersections': s.isect = unbrace(v); return;
      case 'anchor': { const a = ANCH[unbrace(v)]; if (a) [s.n.ax, s.n.ay] = a; return; }
      case 'pos': s.n.pos = dim(); return; case 'name': s.n.name = unbrace(v); return; case 'at': s.n.at = unbrace(v).slice(1, -1); return;
      case 'inner sep': s.n.pad = dim() / PT; return;
      case 'minimum size': s.n.minw = s.n.minh = dim(); return; case 'minimum width': s.n.minw = dim(); return; case 'minimum height': s.n.minh = dim(); return;
      case 'text width': s.n.tw = dim(); return; case 'shape': s.n.shape = v; return; case 'rounded corners': s.n.shape = 'rounded corners'; if (!node) s.rc = dim(); return;
      case 'angle radius': s.n.rad = dim(); return; case 'angle eccentricity': s.n.ecc = dim(); return;
      case 'style': this.opts(s, unbrace(v), node); return;
      case 'execute at begin node': case 'outer sep': case 'align': case 'line cap': case 'line join': case 'baseline': case 'step': case 'miter limit': return;
    }
    if (k in SIDE) { [s.n.ax, s.n.ay] = SIDE[k]; const m = /^(.*?)\s*of\s+(.+)$/.exec(v), d = v && !m ? this.num(v) : 0; const [ax, ay] = SIDE[k]; s.n.dx += (0.5 - ax) * 2 * d; s.n.dy += (ay - 0.5) * 2 * d; if (m) { const p = this.any(s, m[2]), g = m[1].trim() ? this.num(m[1]) : 1; s.n.at = `${p[0] + (0.5 - ax) * 2 * g}cm,${p[1] + (ay - 0.5) * 2 * g}cm`; } }
  }
  private fn(d: string): void {
    const m = /^\s*([a-zA-Z]\w*)\s*(?:\(([^)]*)\))?\s*=([\s\S]+)$/.exec(d);
    if (!m) return;
    const ar = (m[2] ?? '').split(',').map((x) => x.trim().replace(/\\/g, '')).filter(Boolean), body = this.sub(m[3]);
    if (!ar.length) { this.fns[m[1]] = this.num(body); return; }
    this.fns[m[1]] = (...a: number[]) => this.num(body, Object.fromEntries(ar.map((n, i) => [n, a[i]])));
  }

  // ---- lệnh ----
  exec(i: number, end: number, s: St): void {
    const src = this.src;
    const ws = () => { while (i < end && /[\s;]/.test(src[i])) i++; };
    const arg = (o = '{', c = '}'): string | null => { while (i < end && /\s/.test(src[i])) i++; const g = group(src, i, o, c); if (!g) return null; i = g[1]; return g[0]; };
    const semi = () => { let d = 0, j = i; for (; j < end; j++) { const c = src[j]; if (c === '\\') { j++; continue; } if (c === '{') d++; else if (c === '}') d--; else if (c === ';' && d <= 0) break; } return j; };
    for (ws(); i < end; ws()) {
      this.ln = this.lineAt(i);
      const at = i;
      try {
        if (src[i] === '{') { const g = group(src, i); if (!g) break; const b = i + 1; i = g[1]; this.exec(b, i - 1, { ...s, n: { ...s.n } }); continue; }
        const m = /^\\([a-zA-Z@]+)\*?/.exec(src.slice(i, i + 60));
        if (!m) { i++; while (i < end && src[i] !== '\\' && src[i] !== '{') i++; continue; }
        i += m[0].length;
        const cmd = m[1];
        if (cmd === 'begin') {
          const env = arg() ?? '';
          const op = arg('[', ']');
          const re = new RegExp(`\\\\(begin|end)\\{${env.replace(/[*]/g, '\\*')}\\}`, 'g'); re.lastIndex = i;
          let d = 1, b = end, e = end;
          for (let q = re.exec(src); q && q.index < end; q = re.exec(src)) { d += q[1] === 'begin' ? 1 : -1; if (d === 0) { b = q.index; e = q.index + q[0].length; break; } }
          if (env === 'document') continue;
          const t: St = { ...s, n: { ...s.n } };
          if (env === 'tikzpicture') { this.flushTab(); if (op) this.opts(t, this.sub(op)); if (this.styles.has('every picture')) this.opts(t, this.styles.get('every picture')!); }
          else if (op) this.opts(t, this.sub(op));
          this.exec(i, b, t); this.flushTab(); i = e; continue;
        }
        if (cmd === 'end' || cmd === 'centering' || cmd === 'noindent') { if (cmd === 'end') arg(); continue; }
        if (cmd === 'documentclass' || cmd === 'usepackage' || cmd === 'usetikzlibrary' || cmd === 'usepgfplotslibrary' || cmd === 'pgfplotsset') { arg('[', ']'); arg(); continue; }
        if (cmd === 'tikzset' || cmd === 'tikzstyle') { const a = arg(); if (a) this.opts(s, a); continue; }
        if (cmd === 'definecolor') { const n = arg()!, md = arg()!, v = arg()!; const p = v.split(',').map(Number); const hex = md === 'HTML' ? v.trim() : p.map((x) => Math.round(md === 'rgb' ? x * 255 : x).toString(16).padStart(2, '0')).join(''); this.colors.set(n.trim(), `#${hex}`); continue; }
        if (cmd === 'colorlet') { const n = arg()!, c = mixColor(arg()!, this.colors); if (c) this.colors.set(n.trim(), c); continue; }
        if (cmd === 'def' || cmd === 'newcommand' || cmd === 'renewcommand' || cmd === 'edef' || cmd === 'gdef') {
          while (/\s/.test(src[i])) i++;
          let n: string | undefined;
          if (src[i] === '{') n = arg()!.trim().slice(1); else { const q = /^\\([a-zA-Z]+)/.exec(src.slice(i, i + 40)); if (q) { n = q[1]; i += q[0].length; } }
          const v = arg(); if (n && v !== null) this.macros.set(n, this.sub(v)); continue;
        }
        if (cmd === 'pgfmathsetmacro' || cmd === 'pgfmathtruncatemacro' || cmd === 'pgfmathsetlengthmacro') {
          while (/\s/.test(src[i])) i++;
          let n: string; if (src[i] === '{') n = arg()!.trim().slice(1); else { const q = /^\\([a-zA-Z]+)/.exec(src.slice(i, i + 40))!; n = q[1]; i += q[0].length; }
          const v = this.num(this.sub(arg()!)); this.macros.set(n, `${cmd === 'pgfmathtruncatemacro' ? Math.trunc(v) : Number(v.toFixed(6))}`); continue;
        }
        if (cmd === 'pgfmathdeclarefunction' || cmd === 'pgfsetlayers' || cmd === 'pgfdeclarelayer') { while (arg() !== null) { /* bỏ qua */ } continue; }
        if (cmd === 'tdplotsetmaincoords') { this.tdp = [this.num(this.sub(arg()!)), this.num(this.sub(arg()!))]; continue; }
        if (/^tkzTab/.test(cmd)) { const o = arg('[', ']') ?? ''; const a: string[] = []; for (let v = arg(); v !== null; v = arg()) a.push(this.sub(v)); if (cmd === 'tkzTabInit') { this.flushTab(); this.tab = { ln: this.ln, opts: o, rows: a[0] ?? '', cols: a[1] ?? '', lines: [] }; } else if (this.tab && (cmd === 'tkzTabLine' || cmd === 'tkzTabVar')) this.tab.lines.push({ ln: this.ln, k: cmd === 'tkzTabVar' ? 'var' : 'line', s: a[0] ?? '' }); else this.fail(`Khung xem chưa vẽ lệnh \\${cmd}.`); continue; }
        if (cmd === 'foreach') { i = this.each(i, end, s); continue; }
        this.flushTab();
        const e = semi(), body = src.slice(i, e);
        i = e + 1;
        if (['draw', 'fill', 'filldraw', 'path', 'shade', 'shadedraw', 'clip', 'node', 'coordinate', 'pattern', 'pic'].includes(cmd)) this.path(cmd, this.sub(body, undefined), body, s);
        else this.fail(`Khung xem chưa vẽ lệnh \\${cmd}.`);
      } catch (e) {
        this.fail(e instanceof Error ? e.message : String(e));
        if (i === at || i <= at + 1) i = semi() + 1;
      }
    }
  }
  private flushTab(): void { if (this.tab) { this.prims.push(...tabPrims(this.tab, (n, p) => this.pts.set(n, p))); this.tab = null; } }

  private items(list: string): string[] {
    const raw = splitTop(list).map((x) => x.trim()), out: string[] = [];
    for (let i = 0; i < raw.length; i++) {
      if (raw[i] !== '...') { out.push(raw[i]); continue; }
      const to = this.num(raw[i + 1]), last = this.num(out[out.length - 1]), step = out.length > 1 && raw[i - 2] !== undefined && raw[i - 2] !== '...' ? last - this.num(out[out.length - 2]) : Math.sign(to - last) || 1;
      if (!step || Math.abs((to - last) / step) > 2000) continue;
      for (let v = last + step; step > 0 ? v <= to + 1e-6 : v >= to - 1e-6; v += step) out.push(String(Number(v.toFixed(6))));
      i++; // mốc cuối đã nằm trong dãy
    }
    return out;
  }
  /** \foreach bắt đầu ngay sau tên lệnh; trả vị trí sau thân lặp */
  private each(i: number, end: number, s: St, inPath?: (body: string) => void, text?: string): number {
    const src = text ?? this.src;
    const m = /^\s*((?:\\[a-zA-Z]+\s*\/?\s*)+)(\[[^\]]*\])?\s*in\s*/.exec(src.slice(i, i + 300));
    if (!m) throw new Bad('Lệnh \\foreach viết chưa đúng.');
    i += m[0].length;
    const vars = m[1].split('/').map((x) => x.trim().slice(1)), count = /count\s*=\s*\\([a-zA-Z]+)/.exec(m[2] ?? '')?.[1];
    let list: string;
    if (src[i] === '{') { const g = group(src, i)!; list = this.sub(g[0]); i = g[1]; } else { const q = /^\\([a-zA-Z]+)/.exec(src.slice(i, i + 40)); if (!q) throw new Bad('Lệnh \\foreach viết chưa đúng.'); list = this.macros.get(q[1]) ?? ''; i += q[0].length; }
    while (/\s/.test(src[i] ?? '')) i++;
    let b: number, e: number, next: number;
    if (src[i] === '{') { const g = group(src, i); if (!g) throw new Bad('Thiếu dấu } của \\foreach.'); b = i + 1; e = g[1] - 1; next = g[1]; }
    else if (/^\\foreach\b/.test(src.slice(i, i + 9)) && !text) { // lặp lồng nhau không có ngoặc: lấy tới hết lệnh trong cùng
      let j = i, d = 0; for (; j < end; j++) { if (src[j] === '{') d++; else if (src[j] === '}') { d--; if (d === 0 && !/^\s*(\\foreach|\\[a-zA-Z]|[{])/.test(src.slice(j + 1, j + 20))) { j++; break; } } else if (src[j] === ';' && d === 0) { j++; break; } }
      b = i; e = j; next = j;
    } else { let d = 0, j = i; for (; j < end; j++) { if (src[j] === '\\') { j++; continue; } if (src[j] === '{') d++; else if (src[j] === '}') d--; else if (src[j] === ';' && d === 0) break; } b = i; e = j + 1; next = j + 1; }
    const old = new Map(this.macros), it0 = this.it, outer = it0 === undefined;
    this.items(list).forEach((v, k) => {
      const p = splitTop(v, '/');
      vars.forEach((n, j) => this.macros.set(n, unbrace(p[j] ?? p[p.length - 1])));
      if (count) this.macros.set(count, String(k + 1));
      if (outer) this.it = k;
      if (inPath) inPath(src.slice(b, e)); else this.exec(b, e, { ...s, n: { ...s.n } });
    });
    this.macros = old; this.it = it0;
    return next;
  }

  // ---- đường vẽ ----
  private path(cmd: string, t: string, raw: string, s0: St): void {
    const s: St = { ...s0, n: { ...s0.n }, a0: s0.a0, a1: s0.a1 };
    if (cmd === 'draw' || cmd === 'filldraw' || cmd === 'shadedraw') s.draw = s.c; else s.draw = null;
    s.fill = cmd === 'fill' || cmd === 'filldraw' ? s.c : null;
    if (cmd === 'node' || cmd === 'coordinate' || cmd === 'pic') { t = `${cmd}${t}`; raw = `${cmd}${raw}`; }
    const ln = this.ln, d: Seg[] = [], start = this.prims.length;
    let i = 0, cur: Pt = [0, 0], first: Pt = [0, 0], open = false, op = '', ctl: Pt[] | null = null, to: { o: string } | null = null;
    let wait: (() => void)[] = []; let seg: ((u: number) => [Pt, Pt]) | null = null; // [điểm, hướng] trên đoạn vừa vẽ
    const P = (p: Pt) => ap(s.m, p);
    const ws = () => { while (/\s/.test(t[i] ?? '')) i++; };
    const take = (o: string, c: string) => { ws(); const g = group(t, i, o, c); if (!g) return null; i = g[1]; return g[0]; };
    const word = (w: string) => t.startsWith(w, i) && !/[a-zA-Z]/.test(t[i + w.length] ?? '');
    const move = (p: Pt) => { cur = p; first = p; open = false; seg = null; };
    const begin = () => { if (!open) { d.push(['M', P(cur)]); first = cur; open = true; } };
    const line = (p: Pt) => { const a = cur; begin(); d.push(['L', P(p)]); seg = (u) => [add(a, sub(p, a), u), sub(p, a)]; cur = p; };
    const curve = (c1: Pt, c2: Pt, p: Pt) => { const a = cur; begin(); d.push(['C', P(c1), P(c2), P(p)]); seg = (u) => { const v = 1 - u; return [[0, 1].map((k) => v * v * v * a[k] + 3 * v * v * u * c1[k] + 3 * v * u * u * c2[k] + u * u * u * p[k]) as Pt, [0, 1].map((k) => 3 * v * v * (c1[k] - a[k]) + 6 * v * u * (c2[k] - c1[k]) + 3 * u * u * (p[k] - c2[k])) as Pt]; }; cur = p; };
    const flush = () => { const w = wait; wait = []; w.forEach((f) => f()); };
    const closed = (segs: Seg[]) => { d.push(...segs); };
    const reach = (p: Pt) => {
      const o = op; op = '';
      if (o === '--') line(p);
      else if (o === '|-') { line([cur[0], p[1]]); line(p); }
      else if (o === '-|') { line([p[0], cur[1]]); line(p); }
      else if (o === '..' && ctl) { const c = ctl; ctl = null; curve(c[0], c[1] ?? c[0], p); }
      else if (o === 'rectangle') { const a = first = cur, q: Pt[] = [a, [p[0], a[1]], p, [a[0], p[1]]]; closed([['M', P(q[0])], ['L', P(q[1])], ['L', P(q[2])], ['L', P(q[3])], ['Z']]); cur = p; first = p; open = false; }
      else if (o === 'grid') { const st = gridStep, a = cur; for (let k = 0; k < 2; k++) { const lo = Math.min(a[k], p[k]), hi = Math.max(a[k], p[k]), v = st[k]; for (let x = Math.ceil(lo / v - 1e-6) * v; x <= hi + 1e-6; x += v) closed(k === 0 ? [['M', P([x, a[1]])], ['L', P([x, p[1]])]] : [['M', P([a[0], x])], ['L', P([p[0], x])]]); } move(p); }
      else if (o === 'parabola') { const a = cur, b = bend ?? a; bend = null; const half = (u: Pt, v: Pt, rev: boolean) => { const q: Pt = [(u[0] + v[0]) / 2, u[1]], c1 = add(u, sub(q, u), 2 / 3), c2 = add(v, sub(q, v), 2 / 3); if (rev) curve(c2, c1, u); else curve(c1, c2, v); }; if (len(sub(a, b)) > 1e-9) half(b, a, true); if (len(sub(p, b)) > 1e-9) half(b, p, false); }
      else if (o === 'to' && to) {
        const g = (r: RegExp) => { const q = r.exec(to!.o); return q ? this.num(q[1]) : null; };
        let ou = g(/\bout\s*=\s*([-\d.]+)/), inn = g(/\bin\s*=\s*([-\d.]+)/); const dv = sub(p, cur), an = Math.atan2(dv[1], dv[0]) * 180 / Math.PI;
        const bl = /bend left(?:\s*=\s*([\d.]+))?/.exec(to.o), br = /bend right(?:\s*=\s*([\d.]+))?/.exec(to.o);
        if (bl) { const k = Number(bl[1] ?? 30); ou = an + k; inn = an + 180 - k; } else if (br) { const k = Number(br[1] ?? 30); ou = an - k; inn = an + 180 + k; }
        if (ou === null && inn === null) line(p); else { const lo = (g(/looseness\s*=\s*([\d.]+)/) ?? 1) * 0.3915 * len(dv), r = Math.PI / 180, a1 = (ou ?? an) * r, a2 = (inn ?? an + 180) * r; curve(add(cur, [Math.cos(a1), Math.sin(a1)], lo), add(p, [Math.cos(a2), Math.sin(a2)], lo), p); }
        to = null;
      } else move(p);
      flush();
    };
    let gridStep: Pt = [1, 1], bend: Pt | null = null, rel: Pt | null = null;
    const radii = (g: string): [Pt, Pt] => { const r = unbrace(g).split(/\s+and\s+/), [a, u] = this.numU(r[0]), [b, w] = r[1] ? this.numU(r[1]) : [a, u]; return [u ? [a, 0] : [s.ux[0] * a, s.ux[1] * a], w ? [0, b] : [s.uy[0] * b, s.uy[1] * b]]; };
    const key = (o: string, k: string) => { for (const x of splitTop(o)) { const j = x.indexOf('='); if (j > 0 && x.slice(0, j).trim() === k) return x.slice(j + 1).trim(); } return null; };
    const node = (kind: string) => {
      const n: St = { ...s, n: { ...this.init().n }, draw: null, fill: null, fs: s.fs }; n.txt = s.txt ?? s.c; n.c = s.c;
      if (n.every || this.styles.has('every node')) this.opts(n, n.every || this.styles.get('every node')!, true);
      let name = '', at: Pt | null = null;
      for (ws(); ; ws()) {
        if (t[i] === '[') this.opts(n, take('[', ']')!, true);
        else if (t[i] === '(' && !name) name = take('(', ')')!;
        else if (word('at')) { i += 2; at = this.coord(s, take('(', ')') ?? ''); }
        else if (word('foreach') || t.startsWith('\\foreach', i)) break;
        else break;
      }
      if (n.n.name) name = n.n.name;
      if (n.n.at) at = this.coord(s, n.n.at);
      let tex = ''; if (kind === 'node') { const g = take('{', '}'); if (g === null) throw new Bad('Nút chữ thiếu { }.'); tex = g; }
      if (kind === 'pic') { const g = take('{', '}') ?? ''; this.pic(g, n, at ? P(at) : P(cur), s, ln); return; }
      const put = () => {
        let p = at ?? cur, dir: Pt = [1, 0];
        if (!at && seg && (n.n.pos !== null || pend)) { const r = seg(n.n.pos ?? 0.5); p = r[0]; dir = r[1]; }
        let q = add(P(p), [n.n.dx, n.n.dy]);
        if (kind === 'coordinate') { if (name) this.pts.set(name.trim(), q); return; }
        const pt = n.fs * n.n.sc * (s.tscale < 0 ? Math.hypot(s.m[0], s.m[1]) : 1), sz = textSize(tex, pt);
        const hw = Math.max(sz[0] / 2 + n.n.pad * PT, n.n.minw / 2, n.n.tw / 2), hh = Math.max(sz[1] / 2 + n.n.pad * PT, n.n.minh / 2);
        let rot = n.n.rot, { ax, ay } = n.n;
        if (n.n.sloped) { const v = sub(P(add(p, dir)), P(p)); let a = Math.atan2(v[1], v[0]) * 180 / Math.PI; if (a > 90.01) a -= 180; else if (a <= -90.01) a += 180; rot += a; const k = (ay - 0.5) * 2 * hh, r = a * Math.PI / 180; q = [q[0] - Math.sin(r) * k, q[1] + Math.cos(r) * k]; ax = 0.5; ay = 0.5; }
        if (name) { const c: Pt = [q[0] + (0.5 - ax) * 2 * hw, q[1] + (ay - 0.5) * 2 * hh]; this.pts.set(name.trim(), c); this.box.set(name.trim(), [hw, hh]); }
        if (!tex.trim() && !n.n.box && !n.fill) return;
        const bx = n.n.box || !!n.fill;
        this.prims.push({ ln, it: this.it, clip: s.clip, text: { p: q, tex: tex.replace(/\\(tiny|scriptsize|footnotesize|small|normalsize|centering)\b\s*/g, ''), ax, ay, pt, c: n.txt ?? n.c, rot: rot || undefined, pad: n.n.pad, bs: n.n.box ? n.draw ?? n.c : undefined, bf: n.fill ?? undefined, round: n.n.shape !== 'rectangle' || undefined, w: bx ? Math.max(n.n.minw, n.n.tw) || undefined : n.n.tw || undefined, op: n.fo < 1 ? n.fo : undefined } });
      };
      const pend = op !== '';
      if (pend && !at) wait.push(put); else put();
    };
    const plot = (): void => {
      const q: St = { ...s, n: { ...s.n } };
      const o = take('[', ']'); if (o) this.opts(q, o);
      ws();
      let pts: Pt[] = [];
      if (word('coordinates')) { i += 11; const g = take('{', '}') ?? ''; for (let j = 0; ;) { const a = g.indexOf('(', j); if (a < 0) break; const r = group(g, a, '(', ')'); if (!r) break; pts.push(this.coord(q, r[0])); j = r[1]; } }
      else {
        // thân đồ thị lấy từ mã chưa thay biến vẽ (biến \x có thể trùng tên biến \foreach)
        const g = take('(', ')'); if (g === null) throw new Bad('Lệnh plot thiếu toạ độ.');
        const a = this.num(q.domain[0]), b = this.num(q.domain[1]), n = q.samples, body = this.sub(g, q.vr);
        const pp = splitTop(body).length > 1 ? splitTop(body) : null;
        let gap = true;
        for (let k = 0; k < n; k++) { const v = a + ((b - a) * k) / (n - 1); try { const p = pp ? this.xyz(q, pp, { [q.vr]: v }) : this.coord(q, body, { [q.vr]: v }); if (Math.hypot(...p) < 1e4) { pts.push(p); gap = false; } } catch (e) { if (gap && k === n - 1) throw e; } }
      }
      if (!pts.length) return;
      const keep = s.m; s.m = q.m;
      const go = op === '--' && open;
      op = '';
      if (q.smooth && pts.length > 2 && pts.length < 60) { const sg = smoothSegs(pts, q.tension, q.cyc); sg.forEach((x, k) => { if (k === 0) { if (go) d.push(['L', P(pts[0])]); else { d.push(['M', P(pts[0])]); first = pts[0]; } } else if (x[0] === 'C') d.push(['C', P(x[1]), P(x[2]), P(x[3])]); else d.push(x); }); }
      else { pts.forEach((p, k) => { d.push([k === 0 && !go ? 'M' : 'L', P(p)] as Seg); }); if (!go) first = pts[0]; }
      open = true; cur = pts[pts.length - 1];
      const z = pts; seg = (u) => { const k = Math.min(z.length - 2, Math.max(0, Math.floor(u * (z.length - 1)))); return z.length < 2 ? [z[0], [1, 0]] : [add(z[k], sub(z[k + 1], z[k]), u * (z.length - 1) - k), sub(z[k + 1], z[k])]; };
      s.m = keep;
      flush();
    };
    const walk = (): void => {
      for (ws(); i < t.length; ws()) {
        const c = t[i];
        if (c === '[') { this.opts(s, take('[', ']')!, false); if (s.isect) { this.isect(s); s.isect = undefined; } continue; }
        if (c === '(' || (c === '+' && /^\+\+?\s*\(/.test(t.slice(i)))) {
          const r = c === '(' ? 0 : t[i + 1] === '+' ? 2 : 1; i += r;
          const g = take('(', ')'); if (g === null) throw new Bad('Thiếu dấu ).');
          let p = this.coord(s, g);
          const base = rel ?? cur;
          if (r) p = add(base, p);
          const cont = op !== '';
          if (r === 1) { rel = base; reach(p); if (cont) rel = base; } else { rel = null; reach(p); }
          continue;
        }
        if (t.startsWith('--', i)) { op = '--'; i += 2; ws(); if (word('cycle')) continue; if (word('plot')) { i += 4; plot(); } continue; }
        if (t.startsWith('|-', i) || t.startsWith('-|', i)) { op = t.slice(i, i + 2); i += 2; continue; }
        if (t.startsWith('..', i)) {
          i += 2; ws();
          if (word('controls')) { i += 8; const cs: Pt[] = []; for (;;) { ws(); const pl = /^\+\+?/.exec(t.slice(i)); if (pl) i += pl[0].length; const g = take('(', ')'); if (g === null) throw new Bad('Thiếu điểm điều khiển.'); const v = this.coord(s, g); cs.push(v); (cs as (Pt & { r?: boolean })[])[cs.length - 1].r = !!pl; ws(); if (word('and')) { i += 3; continue; } break; } ws(); if (t.startsWith('..', i)) i += 2; ws();
            // điểm điều khiển thứ hai có thể tương đối so với điểm đích
            const pl2 = /^\+\+?/.exec(t.slice(i)); let p: Pt; if (word('cycle')) { i += 5; p = first; } else { if (pl2) i += pl2[0].length; const g = take('(', ')'); if (g === null) throw new Bad('Thiếu điểm cuối của đường cong.'); p = this.coord(s, g); if (pl2) p = add(cur, p); }
            const R = cs as (Pt & { r?: boolean })[]; const c1 = R[0].r ? add(cur, R[0]) : R[0], c2 = R[1] ? (R[1].r ? add(p, R[1]) : R[1]) : c1;
            const cy = p === first && open; op = '..'; ctl = [c1, c2]; reach(p); if (cy) { d.push(['Z']); open = false; } }
          continue;
        }
        if (word('cycle')) { i += 5; if (op === '--' || op === 'to') { const f = first; if (op === 'to') reach(f); else line(f); d.pop(); d.push(['Z']); op = ''; open = false; cur = f; flush(); } else if (open) { d.push(['Z']); open = false; } continue; }
        if (word('rectangle')) { op = 'rectangle'; i += 9; continue; }
        if (word('grid')) { op = 'grid'; i += 4; const o = take('[', ']'); if (o) { const q = key(o, 'step'), x = key(o, 'xstep'), y = key(o, 'ystep'); const v = q ? this.num(q) : 1; gridStep = [x ? this.num(x) : v, y ? this.num(y) : v]; } gridStep = [gridStep[0] * (s.ux[0] || 1), gridStep[1] * (s.uy[1] || 1)]; continue; }
        if (word('parabola')) { op = 'parabola'; i += 8; const o = take('[', ']'); ws(); if (word('bend')) { i += 4; const pl = /^\s*\+\+?/.exec(t.slice(i)); if (pl) i += pl[0].length; const g = take('(', ')')!; bend = this.coord(s, g); if (pl) bend = add(cur, bend); } else if (o && /bend at end/.test(o)) bend = null; continue; }
        if (word('circle') || word('ellipse')) {
          i += t[i] === 'c' ? 6 : 7; ws();
          const save = s.m; let ra: [Pt, Pt];
          if (t[i] === '[') { const o = take('[', ']')!, r = key(o, 'radius'), x = key(o, 'x radius') ?? r, y = key(o, 'y radius') ?? r, ro = key(o, 'rotate'); ra = radii(`${x ?? '1'} and ${y ?? '1'}`); if (ro) { const m = rotM(this.num(ro)); ra = [ap(m, ra[0]), ap(m, ra[1])]; } } else ra = radii(take('(', ')') ?? '1');
          d.push(['M', P(add(cur, ra[0]))]);
          for (const q of arcSegs(cur, ra[0], ra[1], 0, 360)) if (q[0] === 'C') d.push(['C', P(q[1]), P(q[2]), P(q[3])]);
          d.push(['Z']); open = false; first = cur; s.m = save; continue;
        }
        if (word('arc')) {
          i += 3; ws(); let a: number, b: number, ra: [Pt, Pt];
          if (t[i] === '[') { const o = take('[', ']')!, r = key(o, 'radius'), x = key(o, 'x radius') ?? r, y = key(o, 'y radius') ?? r, ro = key(o, 'rotate'); a = this.num(key(o, 'start angle') ?? '0'); const e = key(o, 'end angle'); b = e ? this.num(e) : a + this.num(key(o, 'delta angle') ?? '90'); ra = radii(`${x ?? '1'} and ${y ?? '1'}`); if (ro) { const m = rotM(this.num(ro)); ra = [ap(m, ra[0]), ap(m, ra[1])]; } }
          else { const g = splitTop(take('(', ')') ?? '', ':'); if (g.length < 3) throw new Bad('Cung cần (góc đầu:góc cuối:bán kính).'); a = this.num(g[0]); b = this.num(g[1]); ra = radii(g[2]); }
          const r = Math.PI / 180, ce = sub(cur, add([ra[0][0] * Math.cos(a * r), ra[0][1] * Math.cos(a * r)], ra[1], Math.sin(a * r)));
          begin(); const A = a, B = b, R = ra; op = '';
          for (const q of arcSegs(ce, ra[0], ra[1], a, b)) if (q[0] === 'C') { d.push(['C', P(q[1]), P(q[2]), P(q[3])]); cur = q[3]; }
          seg = (u) => { const w = (A + (B - A) * u) * r, sg = Math.sign(B - A) || 1; return [add(add(ce, R[0], Math.cos(w)), R[1], Math.sin(w)), add([-R[0][0] * Math.sin(w) * sg, -R[0][1] * Math.sin(w) * sg], R[1], Math.cos(w) * sg)]; };
          flush(); continue;
        }
        if (word('plot')) { i += 4; plot(); continue; }
        if (word('to') || word('edge')) { const ed = word('edge'); i += ed ? 4 : 2; to = { o: take('[', ']') ?? '' }; op = 'to'; continue; }
        if (word('sin') || word('cos')) { const sn = word('sin'); i += 3; const g = take('(', ')')!; const p = this.coord(s, g), a = cur, dx = p[0] - a[0], dy = p[1] - a[1]; if (sn) curve(add(a, [0.3260 * dx, 0.5123 * dy]), add(a, [0.6386 * dx, dy]), p); else curve(add(a, [0.3614 * dx, 0]), add(a, [0.6740 * dx, 0.4877 * dy]), p); flush(); continue; }
        if (word('node')) { i += 4; node('node'); continue; }
        if (word('coordinate')) { i += 10; node('coordinate'); continue; }
        if (word('pic')) { i += 3; node('pic'); continue; }
        if (word('let')) {
          i += 3; const e = /\sin\s*(?=[(+\[]|coordinate|node)/.exec(t.slice(i)); if (!e) throw new Bad('Lệnh let thiếu in.');
          for (const x of splitTop(t.slice(i, i + e.index))) { const q = /^\s*\\([pn])(\w)\s*=\s*([\s\S]+)$/.exec(x); if (!q) { const u = /^\s*\\([pn])\{?(\w+)\}?\s*=\s*([\s\S]+)$/.exec(x); if (!u) continue; } const mm = q!; const val = this.letSub(mm[3].trim()); if (mm[1] === 'p') { const p = this.any(s, val); this.lets.set(mm[2], p); } else this.letn.set(mm[2], this.num(val)); }
          t = this.letSub(t.slice(i + e.index + e[0].length)); i = 0; continue;
        }
        if (t.startsWith('\\foreach', i) || word('foreach')) {
          i += t[i] === '\\' ? 8 : 7;
          const T0 = t; let after = 0;
          after = this.each(i, t.length, s, (b) => { t = this.sub(b); i = 0; walk(); }, T0);
          t = T0; i = after; continue;
        }
        if (c === ',' || c === ';' || c === '}') { i++; continue; }
        const w = /^\\?[a-zA-Z]+|^./.exec(t.slice(i))![0];
        throw new Bad(`Khung xem chưa hiểu “${w}” trong lệnh \\${cmd}.`);
      }
    };
    let bad: unknown = null;
    try { walk(); } catch (e) { bad = e; }
    if (s.npath) this.named.set(s.npath, d);
    if (cmd === 'clip') { s0.clip = [...(s0.clip ?? []), d]; if (bad) throw bad; return; }
    if (s.rc > 0) { const q = roundCorners(d, s.rc); d.length = 0; d.push(...q); }
    const nodes = this.prims.splice(start);
    const drawn = d.some((x) => x[0] !== 'M');
    if (drawn && (s.sh0 || s.sh1)) shorten(d, s.sh0, s.sh1);
    if (drawn && (s.fill || s.pat || ((cmd === 'shade' || cmd === 'shadedraw') && s.grad))) this.prims.push({ ln, it: this.it, path: d, fill: s.pat && !(cmd === 'filldraw') ? undefined : s.fill ?? undefined, pat: s.pat ? `${s.pat}|${s.patc ?? s.c}` : undefined, grad: s.grad, fo: s.fo < 1 ? s.fo : undefined, eo: s.eo || undefined, clip: s.clip });
    if (drawn && s.draw) {
      const tip = (x: string, end: boolean) => { const y = x.replace(/[{}]/g, '').replace(/\[.*/, ''); if (!y) return undefined; if (y === '|' || y === 'Bar') return '|'; if (y === '<' || y === '>') { if ((y === '<') === end) return undefined; return s.tip.replace(/[{}']/g, '').replace(/\[.*/, '') || '>'; } return y.replace("'", ''); };
      this.prims.push({ ln, it: this.it, path: d, stroke: s.draw, sw: s.lw, dash: dashOf(s.dash, s.lw), so: s.so < 1 ? s.so : undefined, a0: tip(s.a0, false), a1: tip(s.a1, true), clip: s.clip });
    }
    this.prims.push(...nodes);
    if (bad) throw bad;
  }
  private lets = new Map<string, Pt>(); private letn = new Map<string, number>();
  private letSub(x: string): string {
    return x.replace(/\\([pxyn])\{?(\w)\}?/g, (m, k: string, n: string) => { if (k === 'n') { const v = this.letn.get(n); return v === undefined ? m : `${v}cm`; } const p = this.lets.get(n); return !p ? m : k === 'p' ? `${p[0]}cm,${p[1]}cm` : k === 'x' ? `(${p[0]}cm)` : `(${p[1]}cm)`; });
  }
  private isect(s: St): void {
    const m = /of\s*=\s*\{?([^,{}]+?)\s+and\s+([^,{}]+)\}?\s*(?:,|$)/.exec(s.isect!), by = /by\s*=\s*(\{[^}]*\}|[^,]+)/.exec(s.isect!);
    if (!m) return;
    const A = this.named.get(m[1].trim()), B = this.named.get(m[2].trim()); if (!A || !B) return;
    const names = by ? splitTop(unbrace(by[1])).map((x) => x.replace(/\[.*?\]/, '').trim()) : [], out: Pt[] = [];
    for (const a of flatten(A)) for (let i = 1; i < a.length; i++) for (const b of flatten(B)) for (let j = 1; j < b.length; j++) { const r = crossSeg(a[i - 1], a[i], b[j - 1], b[j]); if (r && r[1] >= 0 && r[1] <= 1 && r[2] >= 0 && r[2] <= 1 && !out.some((q) => len(sub(q, r[0])) < 1e-3)) out.push(r[0]); }
    out.forEach((p, k) => { this.pts.set(`intersection-${k + 1}`, p); if (names[k]) this.pts.set(names[k], p); });
  }
  private pic(g: string, n: St, at: Pt, s: St, ln: number): void {
    const m = /^\s*(right angle|angle)\s*=\s*(.+?)\s*--\s*(.+?)\s*--\s*(.+?)\s*$/.exec(g);
    if (!m) {
      const nm = g.trim().split('=')[0].trim(), body = this.styles.get(`pic:${nm}`);
      if (body === undefined) throw new Bad(`Khung xem chưa vẽ pic “${nm}”.`);
      // thân pic chạy như một đoạn mã con đặt tại điểm hiện tại
      const sub1 = new Reader(this.sub(body).replace(/#1/g, g.includes('=') ? g.slice(g.indexOf('=') + 1).trim() : '')); sub1.macros = new Map(this.macros); sub1.colors = this.colors; sub1.styles = this.styles; sub1.fns = this.fns;
      const k = n.n.sc, st: St = { ...s, n: { ...s.n }, m: mul(mul([1, 0, 0, 1, at[0], at[1]], [n.m[0], n.m[1], n.m[2], n.m[3], 0, 0]), mul(rotM(n.n.rot), [k, 0, 0, k, 0, 0])) };
      sub1.exec(0, sub1.src.length, st);
      this.prims.push(...sub1.prims.map((p) => ({ ...p, ln, it: this.it }))); this.errs.push(...sub1.errs.map((e) => ({ ...e, ln }))); return;
    }
    const [A, B, C] = [m[2], m[3], m[4]].map((x) => { const p = this.pts.get(x.trim()); if (!p) throw new Bad(`Chưa có điểm “${x.trim()}”.`); return p; });
    const r = n.n.rad, a = Math.atan2(A[1] - B[1], A[0] - B[0]) * 180 / Math.PI; let b = Math.atan2(C[1] - B[1], C[0] - B[0]) * 180 / Math.PI;
    const dir = (x: number, k: number): Pt => [k * Math.cos(x * Math.PI / 180), k * Math.sin(x * Math.PI / 180)];
    let out: Seg[], fl: Seg[], mid: Pt;
    if (m[1] === 'right angle') { const p = add(B, dir(a, r)), q = add(B, dir(b, r)), z = add(p, dir(b, r)); out = [['M', p], ['L', z], ['L', q]]; fl = [['M', B], ['L', p], ['L', z], ['L', q], ['Z']]; mid = add(B, sub(z, B), n.n.ecc); }
    else { if (b < a) b += 360; const arc = arcSegs(B, [r, 0], [0, r], a, b); out = [['M', add(B, dir(a, r))], ...arc]; fl = [['M', B], ['L', add(B, dir(a, r))], ...arc, ['Z']]; mid = add(B, dir((a + b) / 2, r * n.n.ecc)); }
    if (n.fill) this.prims.push({ ln, it: this.it, path: fl, fill: n.fill, fo: n.fo < 1 ? n.fo : undefined });
    if (n.draw) this.prims.push({ ln, it: this.it, path: out, stroke: n.draw, sw: n.lw, dash: dashOf(n.dash, n.lw) });
    if (n.n.quote) this.prims.push({ ln, it: this.it, text: { p: mid, tex: n.n.quote, ax: 0.5, ay: 0.5, pt: n.fs, c: n.txt ?? n.c, pad: 0 } });
  }
}

function dashOf(k: string | undefined, lw: number): number[] | undefined {
  if (!k) return undefined;
  const p = k.match(/(?:on|off)\s*([\d.]+)\s*(pt|mm|cm)?/g);
  if (p) return p.map((x) => { const q = /([\d.]+)\s*(pt|mm|cm)?/.exec(x)!; return Number(q[1]) * (q[2] === 'mm' ? 2.845 : q[2] === 'cm' ? 28.45 : 1); });
  const T: Record<string, number[]> = { dashed: [3, 3], 'densely dashed': [3, 2], 'loosely dashed': [3, 6], dotted: [lw, 2], 'densely dotted': [lw, 1], 'loosely dotted': [lw, 4], 'dash dot': [3, 2, lw, 2], 'densely dash dot': [3, 1, lw, 1], 'dash dot dot': [3, 2, lw, 2, lw, 2] };
  return T[k];
}
/** shorten < / > (số âm = kéo dài) cho đoạn đầu và đoạn cuối */
function shorten(d: Seg[], a: number, b: number): void {
  const p = (s: Seg): Pt | null => (s[0] === 'M' || s[0] === 'L' ? s[1] : null);
  if (d.length < 2) return;
  const p0 = p(d[0]), p1 = p(d[1]);
  if (a && p0 && p1) { const v = sub(p1, p0), l = len(v) || 1; d[0] = ['M', add(p0, v, a / l)]; }
  const q1 = p(d[d.length - 1]), q0 = p(d[d.length - 2]);
  if (b && q0 && q1) { const v = sub(q1, q0), l = len(v) || 1; d[d.length - 1] = ['L', add(q1, v, -b / l)]; }
}

/** bo các góc giữa hai đoạn thẳng liền nhau */
function roundCorners(d: Seg[], r: number): Seg[] {
  const out: Seg[] = [];
  let sub1: { p: Pt[]; z: boolean } | null = null;
  const done = () => {
    if (!sub1) return; const { p, z } = sub1, n = p.length; sub1 = null;
    if (n < 3) { p.forEach((q, i) => out.push([i ? 'L' : 'M', q] as Seg)); if (z) out.push(['Z']); return; }
    const cut = (a: Pt, b: Pt): Pt => { const v = sub(b, a), l = len(v) || 1; return add(a, v, Math.min(r, l / 2) / l); };
    if (!z) out.push(['M', p[0]]);
    for (let i = z ? 0 : 1; i < (z ? n : n - 1); i++) { const c = p[i], u = cut(c, p[(i + n - 1) % n]), v = cut(c, p[(i + 1) % n]), k = 0.5523; out.push([out.length && out[out.length - 1][0] !== 'Z' && (i > 0 || !z) ? 'L' : 'M', u], ['C', add(u, sub(c, u), k), add(v, sub(c, v), k), v]); }
    if (z) out.push(['Z']); else out.push(['L', p[n - 1]]);
  };
  for (const s of d) {
    if (s[0] === 'M') { done(); sub1 = { p: [s[1]], z: false }; }
    else if (s[0] === 'L' && sub1) (sub1 as { p: Pt[] }).p.push(s[1]);
    else if (s[0] === 'Z' && sub1) { (sub1 as { z: boolean }).z = true; done(); }
    else { done(); out.push(s); }
  }
  done();
  return out;
}

export function readTikz(src: string): ReadOut { return new Reader(src).run(); }

/** khung bao của hình (cm) */
export function boundsOf(prims: readonly Prim[]): [number, number, number, number] | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const hit = (p: Pt) => { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; };
  for (const p of prims) {
    const src = p.clip?.length ? p.clip[p.clip.length - 1] : p.path; // phần bị cắt không tính vào khung
    if (p.path && src) for (const f of flatten(src, 6)) f.forEach(hit);
    if (p.text) { const [w, h] = textSize(p.text.tex, p.text.pt), k = p.text.pad * PT, W = Math.max(w, p.text.w ?? 0) + 2 * k, H = h + 2 * k, a = p.text.p; hit([a[0] - p.text.ax * W, a[1] + p.text.ay * H]); hit([a[0] + (1 - p.text.ax) * W, a[1] - (1 - p.text.ay) * H]); }
  }
  return x0 <= x1 ? [x0, y0, x1, y1] : null;
}
