// Mô hình hình vẽ → mã TikZ. Mỗi dòng mã nhớ nó thuộc đối tượng nào để bấm dòng thì chọn hình, bấm hình thì sáng dòng.
import { fnOf, linear, num, parse, pretty, r3, texOf, toPgf } from './expr';
import type { Pt } from './read';
import { arcRange, asymptotes, circleOf, DEF, evalFig, is3d, khoiCong, lerp, lowFirst, normal, planeCorners, cross, dot, occluder, solidOf, spans, unit, vadd, vectors, visParts, vlen, vmul, vsub, type Circ, type Fig, type Geo, type Obj, type Style, type V3 } from './scene';
import { vatCode } from './dovat';

/** `it` = đối tượng theo từng lượt \foreach của dòng */
export interface Line { s: string; ids: string[]; it?: string[] }
export const AXES_ID = '#truc';

export const PATTERN: Record<string, string> = { cheo: 'north east lines', nguoc: 'north west lines', caro: 'crosshatch', cham: 'crosshatch dots' };
const n3 = (x: number) => r3(x, 3), n2 = (x: number) => r3(x, 2);
const cm = (x: number) => `${n3(x)}cm`;
const vi = (x: number, d = 2) => r3(x, d).replace('.', '{,}');

/** tên màu dùng trong mã; màu tự chọn (#rrggbb) thành mauRRGGBB, khai báo ở đầu hình */
export const colorName = (c: string) => (c[0] === '#' ? `mau${c.slice(1).toUpperCase()}` : c);
const LABEL_SIDES = ['right', 'above right', 'above', 'above left', 'left', 'below left', 'below', 'below right'];
const side = (d: Pt) => LABEL_SIDES[((Math.round(Math.atan2(d[1], d[0]) / (Math.PI / 4)) % 8) + 8) % 8];
const VI_SIDE: Record<string, string> = { tren: 'above', duoi: 'below', trai: 'left', phai: 'right', doc: 'above, sloped' };
const SIGN: Record<string, string> = { α: '\\alpha', β: '\\beta', γ: '\\gamma', δ: '\\delta', θ: '\\theta', φ: '\\varphi', ω: '\\omega', λ: '\\lambda', μ: '\\mu', π: '\\pi', Δ: '\\Delta', '°': '^\\circ', '∞': '\\infty', '≤': '\\le', '≥': '\\ge', '≠': '\\ne', '±': '\\pm', '×': '\\times', '⊥': '\\perp', '∥': '\\parallel', '²': '^2', '³': '^3' };
/** chữ người dùng gõ → chữ trong mã: công thức ngắn tự đặt trong $…$, kí hiệu gõ thẳng đổi sang lệnh LaTeX */
export const asTex = (s: string): string => {
  const t = s.trim(), cv = (x: string, m: boolean) => x.replace(/√\s*\(([^()]*)\)|√\s*([\w]+)/g, (_z, a, b) => (m ? `\\sqrt{${a ?? b}}` : `$\\sqrt{${a ?? b}}$`)).replace(/[αβγδθφωλμπΔ°∞≤≥≠±×⊥∥²³]/g, (c) => (m ? `${SIGN[c]} ` : `$${SIGN[c]}$`)).replace(/ (?=[$^_)},]|$)/g, '');
  if (t.includes('$')) return t.split('$').map((x, i) => cv(x, i % 2 === 1)).join('$');
  if (/[\\^_=<>+*/√αβγδθφωλμπΔ°∞≤≥≠±×⊥∥²³]/.test(t) || /^[A-Za-z0-9'(),.;\-|]{1,4}$/.test(t) || /^[-\d.,(); ]+$/.test(t)) return /[À-ỹ]{2}|[a-zà-ỹ]{2,} [a-zà-ỹ]{2,}/i.test(t.replace(/\\[a-z]+/gi, '')) ? cv(t, false) : `$${cv(t, true).replace(/(\d),(\d)/g, '$1{,}$2')}$`;
  return t;
};

function sty(st: Style, o: { base?: string[]; fill?: boolean } = {}): string[] {
  const out = [...(o.base ?? [])];
  if (st.c && st.c !== 'black') out.push(colorName(st.c));
  if (st.w) out.push(st.w); if (st.d) out.push(st.d);
  if (o.fill !== false) out.push(...fillOf(st));
  if (st.x) out.push(st.x);
  return out;
}
function fillOf(st: Style): string[] {
  if (!st.f) return [];
  const c = colorName(st.f), op = st.fo !== undefined && st.fo < 1 ? [`fill opacity=${n2(st.fo)}`] : [];
  if (st.fp && PATTERN[st.fp]) return [`pattern=${PATTERN[st.fp]}`, `pattern color=${c}`];
  return [`fill=${c === 'white' || /!\d+$/.test(c) ? c : `${c}!${c === 'black' ? 10 : 15}`}`, ...op];
}
const br = (a: string[]) => (a.length ? `[${a.join(', ')}]` : '');

/** nối các đoạn thành ít nét vẽ nhất: (A)--(B)--(C)--cycle */
export function chain(es: [string, string][]): string {
  const left = es.slice(), out: string[] = [];
  const deg = new Map<string, number>(); es.forEach((e) => e.forEach((x) => deg.set(x, (deg.get(x) ?? 0) + 1)));
  while (left.length) {
    let i = left.findIndex(([a, b]) => deg.get(a)! % 2 === 1 || deg.get(b)! % 2 === 1); if (i < 0) i = 0;
    let [a, b] = left.splice(i, 1)[0]; if (deg.get(a)! % 2 === 0 && deg.get(b)! % 2 === 1) [a, b] = [b, a];
    const p = [a, b]; [a, b].forEach((x) => deg.set(x, deg.get(x)! - 1));
    for (;;) { const e = p[p.length - 1], j = left.findIndex(([x, y]) => x === e || y === e); if (j < 0) break; const [x, y] = left.splice(j, 1)[0], q = x === e ? y : x; p.push(q); [x, y].forEach((z) => deg.set(z, deg.get(z)! - 1)); if (q === p[0]) break; }
    out.push(p.length > 3 && p[0] === p[p.length - 1] ? `${p.slice(0, -1).join('--')}--cycle` : p.join('--'));
  }
  return out.join(' ');
}

interface E { a: V3; b: V3; na: string; nb: string }
class Out {
  lines: Line[] = []; hid: (p: V3, skip?: string) => boolean; d3: boolean;
  constructor(public g: Geo) { this.hid = occluder(g); this.d3 = is3d(g.f); }
  put(s: string, ...ids: string[]) { this.lines.push({ s, ids }); }
  /** toạ độ số của một điểm */
  at(p: V3) { return this.d3 ? `(${n3(p[0])},${n3(p[1])},${n3(p[2])})` : `(${n3(p[0])},${n3(p[1])})`; }
  N(id: string) { return `(${this.g.N(id)})`; }
  E(a: string, b: string): E { return { a: this.g.P(a), b: this.g.P(b), na: this.g.N(a), nb: this.g.N(b) }; }
  /** các cạnh trong không gian: phần khuất nét đứt, phần thấy nét liền */
  edges(es: E[], o: Obj, extra: string[] = [], tail = '', skip?: string): void {
    const vis: [string, string][] = [], hi: [string, string][] = [];
    for (const e of es) {
      if (!Number.isFinite(e.a[0] + e.b[0])) continue;
      const parts = this.d3 && !o.st.d ? visParts((t) => lerp(e.a, e.b, t), (p) => this.hid(p, skip)) : [{ a: 0, b: 1, hid: false }];
      const pt = (t: number) => (t <= 0 ? `(${e.na})` : t >= 1 ? `(${e.nb})` : `($(${e.na})!${n3(t)}!(${e.nb})$)`);
      for (const q of parts) (q.hid ? hi : vis).push([pt(q.a), pt(q.b)]);
    }
    const st = sty(o.st, { fill: false });
    if (hi.length) this.put(`\\draw${br(['dashed', ...st, ...(vis.length ? [] : extra)])} ${chain(hi)}${vis.length ? '' : tail};`, o.id);
    if (vis.length) this.put(`\\draw${br([...st, ...extra])} ${chain(vis)}${tail};`, o.id);
  }
  /** đường tròn (cung) trong không gian: chiếu thành elip */
  ring(c: Circ, name: string, o: Obj, st: string[], range: [number, number] = [0, 360], skip?: string): void {
    const e = this.ell(c); if (!e) return;
    const full = range[1] - range[0] >= 359.99, [r0, r1] = range;
    const at = (t: number): V3 => { const q = (r0 + (r1 - r0) * t) * Math.PI / 180; return vadd(vadd(c.o, c.u, c.r * Math.cos(q)), c.w, c.r * Math.sin(q)); };
    let ps = o.st.d ? [{ a: 0, b: 1, hid: false }] : visParts(at, (p) => this.hid(p, skip), 90);
    if (full && ps.length > 1 && ps[0].hid === ps[ps.length - 1].hid) { const l = ps.pop()!; ps[0].a = l.a - 1; }
    const rot = Math.abs(e.th) > 0.05 ? [`rotate around={${n2(e.th)}:(${name})}`] : [], R = `${cm(e.a)} and ${cm(e.b)}`;
    if (ps.length === 1 && full) { this.put(`\\draw${br([...(ps[0].hid ? ['dashed'] : []), ...st, ...rot])} (${name}) ${Math.abs(e.a - e.b) < 1e-3 ? `circle (${cm(e.a)})` : `ellipse (${R})`};`, o.id); return; }
    for (const h of [true, false]) {
      const s = ps.filter((p) => p.hid === h).map((p) => { const a = e.ang(r0 + (r1 - r0) * p.a), b = e.ang(r0 + (r1 - r0) * p.b); return `($(${name})+(${n2(a)}:${R})$) arc (${n2(a)}:${n2(b)}:${R})`; });
      if (s.length) this.put(`\\draw${br([...(h ? ['dashed'] : []), ...st, ...rot])} ${s.join(' ')};`, o.id);
    }
  }
  /** hai bán trục, góc nghiêng của elip ảnh; `ang` đổi góc trên đường tròn sang góc trên elip */
  ell(c: Circ): { a: number; b: number; th: number; ang(t: number): number } | null {
    const P = this.g.proj(vmul(c.u, c.r)), Q = this.g.proj(vmul(c.w, c.r));
    const f = 0.5 * Math.atan2(2 * (P[0] * Q[0] + P[1] * Q[1]), P[0] ** 2 + P[1] ** 2 - Q[0] ** 2 - Q[1] ** 2);
    const A: Pt = [P[0] * Math.cos(f) + Q[0] * Math.sin(f), P[1] * Math.cos(f) + Q[1] * Math.sin(f)], B: Pt = [-P[0] * Math.sin(f) + Q[0] * Math.cos(f), -P[1] * Math.sin(f) + Q[1] * Math.cos(f)];
    const a = Math.hypot(...A), b = Math.max(1e-3, Math.hypot(...B)); if (a < 1e-6) return null;
    const s = A[0] * B[1] - A[1] * B[0] < 0 ? -1 : 1; let th = Math.atan2(A[1], A[0]) * 180 / Math.PI, off = 0;
    if (Math.abs(a - b) < 1e-4) { off = th; th = 0; } else if (th > 90.0001) { th -= 180; off = 180; } else if (th <= -89.9999) { th += 180; off = 180; }
    return { a, b, th, ang: (t) => s * (t - f * 180 / Math.PI) + off };
  }
}

/** đa giác lồi cắt bởi nửa mặt phẳng ax + by + c ≥ 0 */
export function clipPoly(p: Pt[], a: number, b: number, c: number): Pt[] {
  const v = (q: Pt) => a * q[0] + b * q[1] + c, out: Pt[] = [];
  p.forEach((q, i) => { const r = p[(i + 1) % p.length], x = v(q), y = v(r); if (x >= -1e-9) out.push(q); if ((x > 1e-9 && y < -1e-9) || (x < -1e-9 && y > 1e-9)) { const t = x / (x - y); out.push([q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t]); } });
  return out;
}
const boxOf = (f: Fig): Pt[] => { const [a, b] = f.ax.x, [c, d] = f.ax.y; return [[a, c], [b, c], [b, d], [a, d]]; };
const pp = (l: Pt[]) => l.map((p) => `(${n3(p[0])},${n3(p[1])})`).join('--');
/** đoạn của đường ax + by + c = 0 nằm trong khung */
function lineIn(f: Fig, a: number, b: number, c: number): Pt[] {
  const box = boxOf(f), out: Pt[] = [];
  box.forEach((p, i) => { const q = box[(i + 1) % 4], u = a * p[0] + b * p[1] + c, v = a * q[0] + b * q[1] + c; if (u * v <= 0 && u !== v) { const t = u / (u - v), r: Pt = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; if (!out.some((z) => Math.hypot(z[0] - r[0], z[1] - r[1]) < 1e-6)) out.push(r); } });
  return out.slice(0, 2);
}
export function zeros(f: (x: number) => number, a: number, b: number): number[] {
  const out: number[] = [], N = 2000; let px = a, py = f(a); if (Math.abs(py) < 1e-10) out.push(a);
  for (let i = 1; i <= N; i++) { const x = a + ((b - a) * i) / N, y = f(x); if (py * y < 0 && Math.abs(y - py) < 1e3) { let l = px, r = x; for (let k = 0; k < 60; k++) { const m = (l + r) / 2; if (f(m) * py > 0) l = m; else r = m; } const z = (l + r) / 2; if (Math.abs(f(z)) < 1e-6) out.push(z); } else if (Math.abs(y) < 1e-10) out.push(x); px = x; py = y; }
  return out.filter((x, i) => i === 0 || x - out[i - 1] > 1e-6).map((x) => (Math.abs(x - Math.round(x * 1e4) / 1e4) < 1e-8 ? Math.round(x * 1e4) / 1e4 : x));
}
const pgf = (s: string, v = '\\x') => toPgf(parse(s), v);
const plot = (f: string, a: number, b: number, smp = 100) => `plot[domain=${n3(a)}:${n3(b)}, samples=${smp}, smooth] (\\x,{${pgf(f)}})`;
/** cung nối hai điểm của một đường tròn trên giấy, viết cho hình phẳng */
const inScope = (o: Obj, lines: string[], out: Out) => { const a = [`shift={(${n3(o.v.x ?? 0)},${n3(o.v.y ?? 0)})}`, ...(o.v.s && o.v.s !== 1 ? [`scale=${n3(o.v.s)}`] : []), ...(o.v.lat ? ['xscale=-1'] : []), ...(o.v.q ? [`rotate=${n2(o.v.q)}`] : [])]; out.put(`\\begin{scope}[${a.join(', ')}]`, o.id); lines.forEach((l) => out.put(`  ${l}`, o.id)); out.put('\\end{scope}', o.id); };

type Fn = (o: Obj, x: Out, g: Geo) => void;
const labelSide = (g: Geo, a: V3, b: V3): Pt => {
  const A = g.proj(a), B = g.proj(b), m: Pt = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]; let n: Pt = [-(B[1] - A[1]), B[0] - A[0]];
  let cx = 0, cy = 0, k = 0; for (const o of g.f.objs) if (o.k === 'pt' && o.v.te !== 0 && g.p.has(o.id)) { const q = g.proj(g.P(o.id)); cx += q[0]; cy += q[1]; k++; }
  const s = k ? n[0] * (cx / k - m[0]) + n[1] * (cy / k - m[1]) : -1;
  if (s > 1e-9 || (Math.abs(s) <= 1e-9 && n[1] < 0)) n = [-n[0], -n[1]];
  return n;
};
const place = (o: Obj, g: Geo, a: V3, b: V3) => (o.v.lp && VI_SIDE[o.v.lp] ? VI_SIDE[o.v.lp] : side(labelSide(g, a, b)));
export const lengthTex = (d: number): string => `$${pretty(Math.round(d * 1e7) / 1e7)}$`;

export const KIND: Record<string, Fn> = {
  seg(o, x, g) {
    const a = g.P(o.r[0]), b = g.P(o.r[1]); if (!Number.isFinite(a[0] + b[0])) return;
    const ex = [...(o.v.a ? [o.v.a as string] : []), ...(o.v.e0 ? [`shorten <=${cm(-o.v.e0)}`] : []), ...(o.v.e1 ? [`shorten >=${cm(-o.v.e1)}`] : [])];
    const lb = o.v.do ? lengthTex(vlen(vsub(a, b))) : o.v.lb ? asTex(o.v.lb) : '';
    const tail = [...(lb ? [`node[midway, ${place(o, g, a, b)}]{${lb}}`] : []), ...(o.v.tk ? [`node[midway, sloped, scale=0.8]{$${'|'.repeat(o.v.tk)}$}`] : [])].map((t) => ` ${t}`).join('');
    if (x.d3) { // phần khuất có thể tách nét nên nhãn đặt riêng
      x.edges([x.E(o.r[0], o.r[1])], o, ex); if (tail) x.put(`\\path ${x.N(o.r[0])}--${x.N(o.r[1])}${tail};`, o.id);
    } else x.put(`\\draw${br([...ex, ...sty(o.st, { fill: false })])} ${x.N(o.r[0])}--${x.N(o.r[1])}${tail};`, o.id);
  },
  poly(o, x, g) {
    if (!o.r.every((i) => g.p.has(i))) return;
    const p = `${o.r.map((i) => x.N(i)).join('--')}--cycle`;
    if (o.v.an) { if (o.st.f) x.put(`\\fill${br([...fillOf(o.st)])} ${p};`, o.id); return; }
    if (x.d3) { if (o.st.f) x.put(`\\fill${br(fillOf(o.st))} ${p};`, o.id); x.edges(o.r.map((r, i) => x.E(r, o.r[(i + 1) % o.r.length])), o); if (o.v.ten) planeTag(x, g, o, o.r.map((i) => g.P(i))); }
    else x.put(`\\draw${br(sty(o.st))} ${p};`, o.id);
  },
  gap(o, x) { if (x.d3) x.edges(o.r.slice(1).map((r, i) => x.E(o.r[i], r)), o); else x.put(`\\draw${br(sty(o.st))} ${o.r.map((i) => x.N(i)).join('--')};`, o.id); },
  khoi(o, x) {
    const seen = new Set<string>(), es: E[] = [];
    for (const F of o.v.F as number[][]) F.forEach((a, i) => { const b = F[(i + 1) % F.length], k = a < b ? `${a}-${b}` : `${b}-${a}`; if (!seen.has(k)) { seen.add(k); es.push(x.E(o.r[a], o.r[b])); } });
    if (o.st.f) for (const F of o.v.F as number[][]) x.put(`\\fill${br(fillOf({ fo: 0.5, ...o.st }))} ${F.map((i) => x.N(o.r[i])).join('--')}--cycle;`, o.id);
    x.edges(es, o);
  },
  circ(o, x, g) {
    const c = circleOf(g, o.id); if (!c) return;
    if (x.d3) { if (o.st.f) { const e = x.ell(c); if (e) x.put(`\\fill${br([...fillOf(o.st), ...(Math.abs(e.th) > 0.05 ? [`rotate around={${n2(e.th)}:${x.N(o.r[0])}}`] : [])])} ${x.N(o.r[0])} ellipse (${cm(e.a)} and ${cm(e.b)});`, o.id); } x.ring(c, g.N(o.r[0]), o, sty(o.st, { fill: false })); return; }
    x.put(`\\draw${br(sty(o.st))} ${radius(o, x, g, c, (r) => `${x.N(o.r[0])} circle (${r})`)};`, o.id);
  },
  cung(o, x, g) { arc(o, x, g, false); }, quat(o, x, g) { arc(o, x, g, true); },
  elip(o, x) { x.put(`\\draw${br([...sty(o.st), ...(o.v.q ? [`rotate around={${n2(o.v.q)}:${x.N(o.r[0])}}`] : [])])} ${x.N(o.r[0])} ellipse (${n3(o.v.a)} and ${n3(o.v.b)});`, o.id); },
  hyp(o, x) { const t = n3(o.v.t ?? 1.5); x.put(`\\draw${br([`shift={${x.N(o.r[0])}}`, ...(o.v.q ? [`rotate=${n2(o.v.q)}`] : []), ...sty(o.st)])} ${['', '-'].map((s) => `plot[domain=-${t}:${t}, samples=60, smooth] ({${s}${n3(o.v.a)}*cosh(\\x)},{${n3(o.v.b)}*sinh(\\x)})`).join(' ')};`, o.id); if (o.v.tc) { const w = o.v.a * Math.cosh(o.v.t ?? 1.5), h = (o.v.b / o.v.a) * w; x.put(`\\draw${br([`shift={${x.N(o.r[0])}}`, ...(o.v.q ? [`rotate=${n2(o.v.q)}`] : []), 'thin', 'dashed'])} (${n3(-w)},${n3(-h)})--(${n3(w)},${n3(h)}) (${n3(-w)},${n3(h)})--(${n3(w)},${n3(-h)});`, o.id); } },
  parab(o, x) { x.put(`\\draw${br([`shift={${x.N(o.r[0])}}`, ...(o.v.q ? [`rotate=${n2(o.v.q)}`] : []), ...sty(o.st)])} plot[domain=${n3(-o.v.w)}:${n3(o.v.w)}, samples=60, smooth] (\\x,{${n3(o.v.k)}*(\\x)^2});`, o.id); },
  vanh(o, x) { x.put(`\\draw${br(['even odd rule', ...sty(o.st)])} ${x.N(o.r[0])} circle (${n3(o.v.r1)}) ${x.N(o.r[0])} circle (${n3(o.v.r2)});`, o.id); },
  cong(o, x) { x.put(`\\draw${br([...sty(o.st)])} plot[smooth${o.v.kin ? ' cycle' : ''}] coordinates {${o.r.length ? o.r.map((i) => x.N(i)).join(' ') : (o.v.p as Pt[]).map((p) => `(${n2(p[0] + (o.v.x ?? 0))},${n2(p[1] + (o.v.y ?? 0))})`).join(' ')}};`, o.id); },
  gv(o, x, g) { if (o.r.every((i) => g.p.has(i))) x.put(`\\draw${br(sty(o.st, { fill: false }))} pic[draw, angle radius=${n2(o.v.s ?? 2)}mm]{right angle=${o.r.map((i) => g.N(i)).join('--')}};`, o.id); },
  goc(o, x, g) {
    if (!o.r.every((i) => g.p.has(i))) return;
    let [a, b, c] = o.r; const u = g.proj(vsub(g.P(a), g.P(b))), w = g.proj(vsub(g.P(c), g.P(b)));
    if ((u[0] * w[1] - u[1] * w[0] < 0) !== !!o.v.lon) [a, c] = [c, a];
    const A = vsub(g.P(o.r[0]), g.P(b)), C = vsub(g.P(o.r[2]), g.P(b)); let deg = Math.acos(Math.max(-1, Math.min(1, dot(A, C) / (vlen(A) * vlen(C) || 1)))) * 180 / Math.PI; if (o.v.lon) deg = 360 - deg;
    const lb = o.v.do ? `$${vi(deg, 1)}^\\circ$` : o.v.lb ? asTex(o.v.lb) : '', n = o.v.sc ?? 1, s = o.v.s ?? 4;
    const ps = Array.from({ length: n }, (_, i) => `pic[draw, ${i === 0 ? fillOf(o.st).map((z) => `${z}, `).join('') : ''}angle radius=${n2(s + i * 0.7)}mm${lb && i === n - 1 ? `, "${lb}", angle eccentricity=${n2(o.v.ec ?? 1.6 + (o.v.do ? 0.3 : 0))}` : ''}]{angle=${g.N(a)}--${g.N(b)}--${g.N(c)}}`);
    x.put(`\\draw${br(sty(o.st, { fill: false }))} ${ps.reverse().join(' ')};`, o.id);
  },
  dodai(o, x, g) { const a = g.P(o.r[0]), b = g.P(o.r[1]); if (!Number.isFinite(a[0] + b[0])) return; const t = o.v.lb ? asTex(o.v.lb) : lengthTex(vlen(vsub(a, b))); x.put(`\\path ${x.N(o.r[0])}--${x.N(o.r[1])} node[midway, ${[place(o, g, a, b), ...(o.st.c && o.st.c !== 'black' ? [colorName(o.st.c)] : [])].join(', ')}]{${t}};`, o.id); },
  bang(o, x) { x.put(`\\path ${x.N(o.r[0])}--${x.N(o.r[1])} node[midway, sloped, scale=0.8${o.st.c && o.st.c !== 'black' ? `, ${colorName(o.st.c)}` : ''}]{$${'|'.repeat(o.v.n ?? 1)}$};`, o.id); },
  chu(o, x, g) { const a = o.r[0] ? x.N(o.r[0]) : x.at([o.v.x, o.v.y, o.v.z ?? 0]); if (o.r[0] && !g.p.has(o.r[0])) return; x.put(`\\node${br([...(o.v.lp && VI_SIDE[o.v.lp] ? [VI_SIDE[o.v.lp]] : []), ...(o.v.s && o.v.s !== 1 ? [`scale=${n2(o.v.s)}`] : []), ...(o.v.q ? [`rotate=${n2(o.v.q)}`] : []), ...sty({ c: o.st.c, x: o.st.x })])} at ${a} {${asTex(o.v.t || '?')}};`, o.id); },
  mp(o, x, g) { const q = planeCorners(o, g); if (!q) return; const s = q.map((p) => x.at(p)).join('--'); x.put(`\\draw${br(sty(o.st))} ${s}--cycle;`, o.id); if (o.v.n) planeTag(x, g, o, q); },
  kh(o, x, g) {
    const K = khoiCong(g, o); if (!K) return; const st = sty(o.st, { fill: false }), nm = (p: V3) => x.at(p).slice(1, -1);
    if (o.st.f) for (const q of [...K.c, ...(K.arc ? [K.arc] : [])]) { const e = x.ell(q.c); if (e && q.a[1] - q.a[0] >= 359.99) x.put(`\\fill${br([...fillOf(o.st), ...(Math.abs(e.th) > 0.05 ? [`rotate around={${n2(e.th)}:(${nm(q.c.o)})}`] : [])])} (${nm(q.c.o)}) ellipse (${cm(e.a)} and ${cm(e.b)});`, o.id); }
    K.c.forEach((q, i) => x.ring(q.c, i ? nm(q.c.o) : g.N(o.r[0]), o, st, q.a));
    if (K.arc) x.ring(K.arc.c, nm(K.arc.c.o), o, st, K.arc.a, o.id);
    const E = (l: [V3, V3][]) => l.map(([a, b]) => ({ a, b, na: nm(a), nb: nm(b) }));
    if (K.e.length) x.edges(E(K.e), o); if (K.v.length) x.edges(E(K.v), o, [], '', o.id);
  },
  cau(o, x, g) {
    const c = circleOf(g, o.id); if (!c) return; const R = c.r;
    x.put(`\\draw${br(sty(o.st))} ${x.N(o.r[0])} circle (${cm(R)});`, o.id);
    if (o.v.xd !== 0) x.ring({ ...c, u: [1, 0, 0], w: [0, 1, 0] }, g.N(o.r[0]), o, sty({ c: o.st.c }, { fill: false }));
  },
  tron(o, x, g) {
    const s = solidOf(g, o); if (!s) return;
    const w = unit(vsub(s.o2, s.o1)), H = vlen(vsub(s.o2, s.o1)); let u = cross([0, 0, 1], w); u = vlen(u) < 1e-6 ? [1, 0, 0] : unit(u); const v = cross(w, u);
    const c1: Circ = { o: s.o1, r: s.r1, u, w: v }, c2: Circ = { o: s.o2, r: s.r2, u, w: v };
    const e = g.eye, U = dot(u, e), V = dot(v, e), L = Math.hypot(U, V), k = -((s.r1 - s.r2) / H) * dot(w, e), st = sty(o.st, { fill: false });
    const f = Math.abs(k) < L ? [1, -1].map((z) => (Math.atan2(V, U) + z * Math.acos(k / L)) * 180 / Math.PI) : [];
    const on = (c: Circ, t: number): V3 => vadd(vadd(c.o, u, c.r * Math.cos(t * Math.PI / 180)), v, c.r * Math.sin(t * Math.PI / 180));
    if (o.st.f && f.length) {
      const arcS = (c: Circ, a: number, b: number) => { const q = x.ell(c); if (!q || Math.abs(q.th) > 0.05) return Array.from({ length: 25 }, (_, i) => x.at(on(c, a + ((b - a) * i) / 24))).join('--'); return `${x.at(on(c, a))} arc (${n2(q.ang(a))}:${n2(q.ang(b))}:${cm(q.a)} and ${cm(q.b)})`; };
      const far = (c: Circ, z: Circ, a: number, b: number): [number, number] => { let q = b; while (q < a) q += 360; const m = g.proj(vsub(on(c, (a + q) / 2), c.o)), d = g.proj(vsub(c.o, z.o)); return m[0] * d[0] + m[1] * d[1] > 0 ? [a, q] : [a, q - 360]; };
      const b = far(c1, c2, f[0], f[1]), t = c2.r > 1e-9 ? far(c2, c1, f[1], f[0]) : null;
      x.put(`\\fill${br(fillOf(o.st))} ${arcS(c1, b[0], b[1])}--${t ? arcS(c2, t[0], t[1]) : x.N(o.r[1])}--cycle;`, o.id);
    }
    if (c1.r > 1e-9) x.ring(c1, g.N(o.r[0]), o, st);
    if (c2.r > 1e-9) x.ring(c2, g.N(o.r[1]), o, st);
    // đường sinh viền: chỉ khuất khi có khối khác che
    if (f.length) x.edges(f.map((t) => { const a = on(c1, t), b = on(c2, t); return { a, b, na: c1.r > 1e-9 ? x.at(a).slice(1, -1) : g.N(o.r[0]), nb: c2.r > 1e-9 ? x.at(b).slice(1, -1) : g.N(o.r[1]) }; }), o);
  },
  gcau(o, x, g) { const c = g.o.get(o.r[0]) && circleOf(g, o.r[0]); if (!c) return; const n = unit(normal(g.P(o.r[2]), g.P(o.r[3]), g.P(o.r[4]))), d = dot(vsub(g.P(o.r[1]), c.o), n); if (Math.abs(d) >= c.r) return; let u = cross([0, 0, 1], n); u = vlen(u) < 1e-6 ? [1, 0, 0] : unit(u); const z: Circ = { o: g.P(o.r[1]), r: Math.sqrt(c.r * c.r - d * d), u, w: cross(n, u) }; if (o.st.f) { const e = x.ell(z); if (e) x.put(`\\fill${br([...fillOf(o.st), ...(Math.abs(e.th) > 0.05 ? [`rotate around={${n2(e.th)}:${x.N(o.r[1])}}`] : [])])} ${x.N(o.r[1])} ellipse (${cm(e.a)} and ${cm(e.b)});`, o.id); } x.ring(z, g.N(o.r[1]), o, sty(o.st, { fill: false })); },
  day(o, x, g) { // dây quấn n vòng quanh trụ / nón
    const s = g.o.get(o.r[0]) && solidOf(g, g.o.get(o.r[0])!); if (!s) return; const n = o.v.n, w = unit(vsub(s.o2, s.o1)); let u = cross([0, 0, 1], w); u = vlen(u) < 1e-6 ? [1, 0, 0] : unit(u); const v = cross(w, u), t0 = (o.v.t ?? 0) * Math.PI / 180;
    // trên nón: đường ngắn nhất là đoạn thẳng khi trải phẳng
    const sl = Math.hypot(vlen(vsub(s.o2, s.o1)), s.r1 - s.r2), cone = s.r2 < 1e-9, th = 2 * Math.PI * n, al = cone ? (th * s.r1) / sl : 0;
    const at = (t: number): V3 => { let h = t; if (cone) { const e = o.v.d ?? 0.2, b = al * t, q = (1 * e * Math.sin(al)) / (Math.sin(al - b) * 1 + e * Math.sin(b)); h = al < Math.PI ? 1 - q : t * (1 - e); } const r = s.r1 + (s.r2 - s.r1) * h, a = t0 + th * t; return vadd(vadd(lerp(s.o1, s.o2, h), u, r * Math.cos(a)), v, r * Math.sin(a)); };
    const M = Math.max(48, Math.round(n * 48)), ps = visParts(at, (p) => x.hid(p), Math.max(60, Math.round(n * 60)));
    for (const h of [true, false]) { const q = ps.filter((p) => p.hid === h).map((p) => { const m = Math.max(2, Math.round((p.b - p.a) * M / 3)); return `plot[smooth] coordinates {${Array.from({ length: m + 1 }, (_, i) => x.at(at(p.a + ((p.b - p.a) * i) / m))).join(' ')}}`; }); if (q.length) x.put(`\\draw${br([...(h ? ['dashed'] : []), ...sty(o.st, { fill: false })])} ${q.join(' ')};`, o.id); }
  },
  ham(o, x, g) {
    const { x: X, y: Y } = g.f.ax, st = sty(o.st, { fill: false }), m = /^\s*x\s*=\s*(.+)$/.exec(o.v.f);
    if (m) { const v = num(m[1]); x.put(`\\draw${br(st)} (${n3(v)},${n3(Y[0])})--(${n3(v)},${n3(Y[1])})${o.v.ten ? ` node[right]{$x=${texOf(m[1], [])}$}` : ''};`, o.id); return; }
    const f = fnOf(o.v.f), sp = spans(f, o.v.a ?? X[0], o.v.b ?? X[1], Y[0], Y[1]);
    if (o.v.tc !== 0) { const s = asymptotes(f, X[0], X[1]); const l = [...s.v.filter((v) => v > X[0] && v < X[1] && Math.abs(v) > 1e-6).map((v) => `(${n3(v)},${n3(Y[0])})--(${n3(v)},${n3(Y[1])})`), ...s.o.filter((q) => Math.abs(q[0]) + Math.abs(q[1]) > 1e-6).map(([a, b]) => lineIn(g.f, a, -1, b)).filter((q) => q.length === 2).map(pp)]; if (l.length) x.put(`\\draw[thin, dashed] ${l.join(' ')};`, o.id); }
    if (!sp.length) return;
    // hàm dao động nhiều cần nhiều điểm hơn
    const smp = Math.min(200, Math.max(100, Math.round((X[1] - X[0]) * 12)));
    sp.forEach(([a, b], i) => x.put(`\\draw${br(st)} ${plot(o.v.f, a, b, smp)}${o.v.ten && i === sp.length - 1 ? ` node[${f(b) > (Y[0] + Y[1]) / 2 ? 'left' : 'right'}]{$${o.v.tn || `y=${texOf(o.v.f)}`}$}` : ''};`, o.id));
  },
  nmp(o, x, g) { const a = g.P(o.r[0]), b = g.P(o.r[1]), c = g.P(o.r[2]); let A = -(b[1] - a[1]), B = b[0] - a[0], C = -(A * a[0] + B * a[1]); if (A * c[0] + B * c[1] + C < 0) { A = -A; B = -B; C = -C; } const box: Pt[] = g.f.ax.on ? boxOf(g.f) : (() => { const l = 1.2 * Math.hypot(b[0] - a[0], b[1] - a[1]) + 1, m = lerp(a, b, 0.5); return [[m[0] - l, m[1] - l], [m[0] + l, m[1] - l], [m[0] + l, m[1] + l], [m[0] - l, m[1] + l]] as Pt[]; })(); const q = clipPoly(box, A, B, C); if (q.length > 2) x.put(`\\fill${br(fillOf({ f: 'blue', ...o.st }))} ${pp(q)}--cycle;`, o.id); },
  bpt(o, x, g) {
    const L = bptList(o.v.l), box = boxOf(g.f); let sol = box; const pat = ['north east lines', 'north west lines', 'horizontal lines', 'vertical lines', 'crosshatch'];
    for (const q of L) { const s = q.op.startsWith('>') ? 1 : -1; sol = clipPoly(sol, s * q.a, s * q.b, s * q.d); }
    if (o.v.m === 'gach') L.forEach((q, i) => { const s = q.op.startsWith('>') ? -1 : 1, r = clipPoly(box, s * q.a, s * q.b, s * q.d); if (r.length > 2) x.put(`\\fill[pattern=${pat[i % 5]}, pattern color=${colorName(o.st.f && o.st.f !== 'blue' ? o.st.f : 'gray')}] ${pp(r)}--cycle;`, o.id); });
    else if (sol.length > 2) x.put(`\\fill${br(fillOf({ f: 'blue', ...o.st }))} ${pp(sol)}--cycle;`, o.id);
    L.forEach((q) => { const l = lineIn(g.f, q.a, q.b, q.d); if (l.length < 2) return; const e = l[0][1] > l[1][1] ? l : [l[1], l[0]]; x.put(`\\draw${br([...(q.op.length === 1 ? ['dashed'] : []), ...sty({ ...o.st, f: undefined })])} ${pp([e[1], e[0]])}${o.v.pt ? ` node[above, fill=white, inner sep=1pt]{$${q.t}$}` : ''};`, o.id); });
    const dinh = sol.filter((p) => L.filter((q) => Math.abs(q.a * p[0] + q.b * p[1] + q.d) < 1e-6).length > 1), tam = dinh.reduce((m, p) => [m[0] + p[0] / dinh.length, m[1] + p[1] / dinh.length], [0, 0]);
    // nhãn đỉnh đặt phía ngoài miền; đỉnh nằm trên trục thì tránh bên có số chia của trục
    if (o.v.dinh) for (const p of dinh) x.put(`\\fill (${n3(p[0])},${n3(p[1])}) circle (1.2pt) node[${Math.abs(p[1]) < 1e-6 || p[1] >= tam[1] ? 'above' : 'below'} ${Math.abs(p[0]) < 1e-6 || p[0] >= tam[0] ? 'right' : 'left'}, fill=white, inner sep=1pt]{$\\left(${pretty(p[0]).replace('\\frac', '\\tfrac')};${pretty(p[1]).replace('\\frac', '\\tfrac')}\\right)$};`, o.id);
  },
  dtich(o, x, g) {
    const f = fnOf(o.v.f), h = fnOf(o.v.g || '0'), [a, b] = bounds(o, g.f, f, h), G = o.v.g || '0', X = g.f.ax.x, Y = g.f.ax.y;
    x.put(`\\fill${br(fillOf({ f: 'blue', ...o.st }))} ${plot(o.v.f, a, b)} -- ${/^\s*-?[\d.]+\s*$/.test(G) ? `(${n3(b)},${n3(h(b))})--(${n3(a)},${n3(h(a))})` : plot(G, b, a)} -- cycle;`, o.id);
    for (const s of [o.v.f, G] as string[]) if (!/^\s*0\s*$/.test(s)) spans(fnOf(s), X[0], X[1], Y[0], Y[1]).forEach(([p, q]) => x.put(`\\draw${br(sty({ w: 'thick', ...o.st, f: undefined }))} ${plot(s, p, q)};`, o.id));
    const co = (t: number) => { const A = g.f.ax, k = t / A.step; return A.on && (Math.abs(t) < 1e-9 || (A.nums && Math.abs(k - Math.round(k)) < 1e-6 && t > X[0] && t < X[1])); }; // trục đã ghi số này
    if (o.v.can !== 0) for (const t of [a, b]) { if (Math.abs(f(t) - h(t)) > 1e-4) x.put(`\\draw[dashed] (${n3(t)},${n3(Math.min(0, f(t), h(t)))})--(${n3(t)},${n3(Math.max(0, f(t), h(t)))});`, o.id); else if (Math.abs(f(t)) > 1e-4) x.put(`\\draw[dashed] (${n3(t)},0)--(${n3(t)},${n3(f(t))});`, o.id); if (!co(t)) x.put(`\\node[${f(t) + h(t) < -1e-6 ? 'above' : 'below'}, fill=white, inner sep=1pt, yshift=${f(t) + h(t) < -1e-6 ? '' : '-'}1mm] at (${n3(t)},0) {$${pretty(t).replace('\\frac', '\\tfrac')}$};`, o.id); }
    if (o.v.S) { const m = (a + b) / 2; x.put(`\\node[fill=white, inner sep=1pt] at (${n3(m)},${n3((f(m) + h(m)) / 2)}) {$${o.v.S}$};`, o.id); }
  },
  khoitx(o, x, g) {
    const oy = o.v.t === 'Oy', f = fnOf(o.v.f, 'x'), G = o.v.g ? fnOf(o.v.g, 'x') : null, a = num(String(o.v.a)), b = num(String(o.v.b)), fl = br(fillOf({ f: 'blue', ...o.st })), st = sty({ ...o.st, f: undefined }), k = 0.28;
    if (!(b > a)) return;
    const P = (t: number, y: number) => (oy ? `(${n3(y)},${n3(t)})` : `(${n3(t)},${n3(y)})`), cur = (s: string, sg: string, p: number, q: number) => `plot[domain=${n3(p)}:${n3(q)}, samples=80, smooth] ${oy ? `({${sg}(${pgf(s)})},\\x)` : `(\\x,{${sg}(${pgf(s)})})`}`;
    const el = (r: number) => (oy ? `${n3(Math.abs(r))} and ${n3(Math.abs(r) * k)}` : `${n3(Math.abs(r) * k)} and ${n3(Math.abs(r))}`);
    x.put(`\\fill${fl} ${cur(o.v.f, '', a, b)} -- ${cur(o.v.f, '-', b, a)} -- cycle;`, o.id);
    x.put(`\\draw${br(st)} ${cur(o.v.f, '', a, b)} ${cur(o.v.f, '-', a, b)};`, o.id);
    const hide = (r: number, t: number, near: boolean) => { if (Math.abs(r) < 1e-4) return; if (near) x.put(`\\draw${br(st)} ${P(t, 0)} ellipse (${el(r)});`, o.id); else { const R = el(r), q = oy ? [180, 360, 0, 180] : [90, 270, -90, 90]; x.put(`\\draw${br(st)} ${oy ? P(t, -Math.abs(r)) : P(t, Math.abs(r))} arc (${q[0]}:${q[1]}:${R});`, o.id); x.put(`\\draw${br(['dashed', ...st])} ${oy ? P(t, Math.abs(r)) : P(t, -Math.abs(r))} arc (${q[2]}:${q[3]}:${R});`, o.id); } };
    hide(f(a), a, false); hide(f(b), b, true);
    if (G) { x.put(`\\draw${br(['dashed', ...st])} ${cur(o.v.g, '', a, b)} ${cur(o.v.g, '-', a, b)};`, o.id); if (Math.abs(G(b)) > 1e-4) x.put(`\\draw[fill=white] ${P(b, 0)} ellipse (${el(G(b))});`, o.id); if (Math.abs(G(a)) > 1e-4) x.put(`\\draw[dashed] ${P(a, 0)} ellipse (${el(G(a))});`, o.id); }
    if (o.v.td !== undefined && o.v.td !== '') { const t = num(String(o.v.td)), r = f(t); if (Number.isFinite(r)) { x.put(`\\draw[thin, fill=gray!30, fill opacity=0.6] ${P(t, 0)} ellipse (${el(r)});`, o.id); x.put(`\\draw[thin, ->] ${P(t, 0)}--${P(t, Math.abs(r))} node[midway, ${oy ? 'above' : 'right'}]{$r$};`, o.id); } }
  },
  dtlg(o, x) { inScope(o, trigCircle(o), x); },
  ddong(o, x) { inScope(o, wave(o), x); },
  vat(o, x) { inScope(o, vatCode(o.v.key, o.st.c && o.st.c !== 'black' ? colorName(o.st.c) : undefined, o.v.net), x); },
  raw(o, x) { (o.v.s as string).split('\n').forEach((l) => x.put(l, o.id)); },
};

/** tên mặt phẳng ghi ở góc thấp nhất, phía trong */
function planeTag(x: Out, g: Geo, o: Obj, q: V3[]): void { const [p, a, , b] = lowFirst(g, q), u = unit(vsub(a, p)), w = unit(vsub(b ?? a, p)); x.put(`\\node at ${x.at(vadd(vadd(p, u, 0.45), w, 0.45))} {$(${o.v.ten ?? o.v.n})$};`, o.id); }
const radius = (o: Obj, x: Out, g: Geo, c: Circ, s: (r: string) => string): string => {
  const d: string[] | undefined = o.v.dt ?? (o.r[1] ? [o.r[0], o.r[1]] : undefined), iso = Math.abs(g.f.ax.ux - g.f.ax.uy) < 1e-9;
  return d && g.f.calc && iso ? `let \\p1=($${x.N(d[1])}-${x.N(d[0])}$) in ${s('{veclen(\\x1,\\y1)}')}` : s(n3(c.r));
};
function arc(o: Obj, x: Out, g: Geo, pie: boolean): void {
  const c = circleOf(g, o.id); if (!c || !g.p.has(o.r[2])) return;
  const [a, b] = arcRange(g, o, c);
  if (x.d3) { x.ring(c, g.N(o.r[0]), o, sty(o.st, { fill: false }), [a, b]); if (pie) x.edges([x.E(o.r[0], o.r[1]), x.E(o.r[0], o.r[2])], o); else if (o.v.kin) x.edges([x.E(o.r[1], o.r[2])], o); return; }
  const on = (t: number): V3 => vadd(vadd(c.o, c.u, c.r * Math.cos(t * Math.PI / 180)), c.w, c.r * Math.sin(t * Math.PI / 180));
  const start = Math.hypot(...vsub(on(a), g.P(o.r[1])).slice(0, 2) as [number, number]) < 1e-6 ? x.N(o.r[1]) : Math.hypot(...vsub(on(a), g.P(o.r[2])).slice(0, 2) as [number, number]) < 1e-6 ? x.N(o.r[2]) : x.at(on(a));
  x.put(`\\draw${br(sty(o.st))} ${pie ? `${x.N(o.r[0])}--` : ''}${start} arc (${n2(a)}:${n2(b)}:${n3(c.r)})${pie || o.v.kin ? '--cycle' : ''};`, o.id);
}
export interface Bpt { a: number; b: number; d: number; op: string; t: string }
/** hệ bất phương trình bậc nhất hai ẩn, mỗi dòng (hoặc ;) một điều kiện */
export function bptList(s: string): Bpt[] {
  return s.split(/[\n;]+/).map((l) => l.trim()).filter(Boolean).flatMap((l) => { const q = linear(l); return q && q.op !== '=' && (q.a || q.b) ? [{ a: q.a, b: q.b, d: q.d, op: q.op, t: lineTex(l) }] : []; });
}
const lineTex = (l: string) => l.replace(/<=|>=|<|>|≤|≥|\\leq?|\\geq?/, '=').split('=').map((s) => texOf(s, ['x', 'y'])).join('=');
function bounds(o: Obj, F: Fig, f: (x: number) => number, h: (x: number) => number): [number, number] {
  const blank = (v: unknown) => v === undefined || v === null || String(v).trim() === '';
  const z = blank(o.v.a) || blank(o.v.b) ? zeros((t) => f(t) - h(t), F.ax.x[0], F.ax.x[1]) : [];
  const a = blank(o.v.a) ? z[0] ?? F.ax.x[0] : num(String(o.v.a)), b = blank(o.v.b) ? z.filter((t) => t > a + 1e-6).pop() ?? F.ax.x[1] : num(String(o.v.b));
  return a <= b ? [a, b] : [b, a];
}

function trigCircle(o: Obj): string[] {
  const v = o.v, R = v.r ?? 2, t = angDeg(String(v.g)), L: string[] = [], e = R + 0.7, P = (d: number, k = R) => `(${n3(k * Math.cos(d * Math.PI / 180))},${n3(k * Math.sin(d * Math.PI / 180))})`;
  const cs = colorName(v.cs ?? 'red'), cc = colorName(v.cc ?? 'blue');
  L.push(`\\draw[->] (${n3(-e)},0)--(${n3(e)},0) node[below]{$x$};`, `\\draw[->] (0,${n3(v.nua ? -0.4 : -e)})--(0,${n3(e)}) node[left]{$y$};`, '\\node[below left] at (0,0) {$O$};', v.nua ? `\\draw (${n3(R)},0) arc (0:180:${n3(R)});` : `\\draw (0,0) circle (${n3(R)});`);
  if (v.db) for (const d of [30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330].filter((d) => !v.nua || d <= 180)) { const q = pretty((d / 180) * Math.PI).replace('\\frac', '\\tfrac'); L.push(`\\fill ${P(d)} circle (1pt) ${d % 90 ? `node[${side([Math.cos(d * Math.PI / 180), Math.sin(d * Math.PI / 180)])}]` : `node[${d === 90 ? 'above right' : d === 180 ? 'above left' : 'below right'}]`}{$${q}$};`); }
  if (v.tan) { L.push(`\\draw[thin] (${n3(R)},${n3(-e)})--(${n3(R)},${n3(e)}) node[right]{$\\tan$};`); const y = R * Math.tan(t * Math.PI / 180); if (Math.abs(y) <= e + 0.6) L.push(`\\draw[dashed] (0,0)--(${n3(R)},${n3(y)});`, `\\fill (${n3(R)},${n3(y)}) circle (1.2pt) node[right]{$T$};`); }
  if (v.cot) { L.push(`\\draw[thin] (${n3(-e)},${n3(R)})--(${n3(e)},${n3(R)}) node[above]{$\\cot$};`); const z = R / Math.tan(t * Math.PI / 180); if (Math.abs(z) <= e + 0.6) L.push(`\\draw[dashed] (0,0)--(${n3(z)},${n3(R)});`, `\\fill (${n3(z)},${n3(R)}) circle (1.2pt) node[above]{$S$};`); }
  const [mx, my] = [R * Math.cos(t * Math.PI / 180), R * Math.sin(t * Math.PI / 180)];
  if (v.cos) L.push(`\\draw[dashed] ${P(t)}--(${n3(mx)},0);`, `\\draw[very thick, ${cc}] (0,0)--(${n3(mx)},0) node[midway, ${my >= 0 ? 'below' : 'above'}]{$\\cos ${v.al ? '\\alpha' : ''}$};`);
  if (v.sin) L.push(`\\draw[dashed] ${P(t)}--(0,${n3(my)});`, `\\draw[very thick, ${cs}] (0,0)--(0,${n3(my)}) node[midway, ${mx >= 0 ? 'left' : 'right'}]{$\\sin ${v.al ? '\\alpha' : ''}$};`);
  const tt = v.al ? '\\alpha' : /pi|π/.test(String(v.g)) ? texOf(String(v.g), []) : `${vi(t, 1)}^\\circ`;
  L.push(`\\draw[thick] (0,0)--${P(t)};`, `\\draw[->] (0.5,0) arc (0:${n2(t)}:0.5);`, `\\node at ${P(t / 2, 0.85)} {$${tt}$};`, `\\fill ${P(t)} circle (1.2pt) node[${side([mx, my])}]{$M$};`, `\\fill (${n3(R)},0) circle (1.2pt) node[below right]{$A$};`);
  return L;
}
/** góc gõ 120 (độ) hoặc 2pi/3 (radian) → độ */
export const angDeg = (s: string): number => { const v = num(s.replace(/°/g, '')); return /pi|π/i.test(s) ? v * 180 / Math.PI : v; };

function wave(o: Obj): string[] {
  const v = o.v, A = 1.5, w = 4, n = v.n ?? 2, L: string[] = [], ph = angDeg(/pi|π/.test(String(v.p)) ? String(v.p) : `${v.p ?? 0}`), W = w * n;
  const sh: Record<string, [number, string, string]> = { x: [0, 'x', 'A'], v: [90, 'v', '\\omega A'], a: [180, 'a', '\\omega^2A'] };
  const [d, nm, am] = sh[v.dl ?? 'x'], T = v.T && v.T !== 'T' ? num(String(v.T)) : null, amp = v.A && v.A !== 'A' && (v.dl ?? 'x') === 'x' ? texOf(String(v.A), []) : am;
  const damp = v.td ? '*exp(-0.09*\\x)' : '';
  L.push(`\\draw[->] (-0.4,0)--(${n3(W + 0.6)},0) node[below]{$t$};`, `\\draw[->] (0,${n3(-A - 0.6)})--(0,${n3(A + 0.7)}) node[left]{$${nm}$};`, '\\node[below left] at (0,0) {$O$};');
  L.push(`\\draw[dashed, thin] (0,${A})--(${n3(W)},${A}) (0,${-A})--(${n3(W)},${-A});`, `\\node[left] at (0,${A}) {$${amp}$};`, `\\node[left] at (0,${-A}) {$-${amp}$};`);
  for (let i = 1; i <= n * 2; i++) { const t = T !== null ? `$${pretty((T * i) / 2).replace('\\frac', '\\tfrac')}$` : `$${i % 2 ? `\\tfrac{${i === 1 ? '' : i}T}{2}` : `${i === 2 ? '' : i / 2}T`}$`; L.push(`\\draw (${n3((w * i) / 2)},2pt)--(${n3((w * i) / 2)},-2pt) node[below]{${t}};`); }
  L.push(`\\draw[thick, blue] plot[domain=0:${n3(W)}, samples=${Math.min(200, 50 * n)}, smooth] (\\x,{${A}*cos(${n3(360 / w)}*\\x+${n2(ph + d)})${damp}});`);
  if (v.td) L.push(`\\draw[thin, dashed] plot[domain=0:${n3(W)}, samples=40, smooth] (\\x,{${A}*exp(-0.09*\\x)}) plot[domain=0:${n3(W)}, samples=40, smooth] (\\x,{-${A}*exp(-0.09*\\x)});`);
  if (v.tr) { const a = (ph + d) * Math.PI / 180, cx = -A - 1.5, y = A * Math.cos(a), q = A * Math.sin(a); // chuyển động tròn đều: hình chiếu lên trục đứng là li độ
    L.push(`\\draw (${n3(cx)},0) circle (${A});`, `\\draw[thin] (${n3(cx - A - 0.3)},0)--(${n3(cx + A + 0.3)},0) (${n3(cx)},${n3(-A - 0.3)})--(${n3(cx)},${n3(A + 0.3)});`, `\\draw[->, thick] (${n3(cx)},0)--(${n3(cx - q)},${n3(y)});`, `\\fill[red] (${n3(cx - q)},${n3(y)}) circle (1.5pt) node[above, black]{$M$};`, `\\draw[dashed, thin] (${n3(cx - q)},${n3(y)})--(0,${n3(y)});`); }
  return L;
}

// ---- hệ trục ----
const TICK = { '1': 1, 'pi/4': Math.PI / 4, 'pi/2': Math.PI / 2, pi: Math.PI };
/** nới trục cho vừa miền nghiệm / hình phẳng `id` vừa vẽ (đỉnh cách đầu trục ít nhất 1 đơn vị) */
export function widenAxes(f: Fig, id: string): void {
  const o = f.objs.find((x) => x.id === id), P: Pt[] = []; if (!o || !f.ax.on) return;
  if (o.k === 'bpt') { const L = bptList(o.v.l); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const D = L[i].a * L[j].b - L[j].a * L[i].b; if (Math.abs(D) < 1e-9) continue; const p: Pt = [(L[i].b * L[j].d - L[j].b * L[i].d) / D, (L[j].a * L[i].d - L[i].a * L[j].d) / D]; if (L.every((q) => { const v = q.a * p[0] + q.b * p[1] + q.d; return Math.abs(v) < 1e-6 || v > 0 === q.op.startsWith('>'); })) P.push(p); } }
  if (o.k === 'dtich') { const u = fnOf(o.v.f), w = fnOf(o.v.g || '0'), [a, b] = bounds(o, f, u, w); for (let i = 0; i <= 40; i++) { const t = a + ((b - a) * i) / 40; P.push([t, u(t)], [t, w(t)]); } }
  for (const p of P) (['x', 'y'] as const).forEach((k, i) => { if (Number.isFinite(p[i]) && Math.abs(p[i]) <= 12) f.ax[k] = [Math.min(f.ax[k][0], Math.floor(p[i]) - 1), Math.max(f.ax[k][1], Math.ceil(p[i]) + 1)]; });
}
function axes2(f: Fig): { back: string[]; front: string[] } {
  const a = f.ax, [x0, x1] = a.x, [y0, y1] = a.y, back: string[] = [], front: string[] = [], c = a.c && a.c !== 'black' ? [colorName(a.c)] : [], tip = a.tip === 'Latex' ? ['>=latex'] : [];
  const st = a.tick === '1' ? a.step || 1 : TICK[a.tick];
  if (a.grid) back.push(`\\draw[gray!40, very thin] (${n3(x0)},${n3(y0)}) grid (${n3(x1)},${n3(y1)});`);
  front.push(`\\draw${br(['->', ...c, ...tip])} (${n3(x0)},0)--(${n3(x1)},0) node[below]{$${a.names[0]}$};`, `\\draw${br(['->', ...c, ...tip])} (0,${n3(y0)})--(0,${n3(y1)}) node[left]{$${a.names[1]}$};`, '\\node[below left] at (0,0) {$O$};');
  if (a.nums) {
    const L = (s: number, p: number, q: number) => { const o: number[] = []; for (let i = Math.ceil(p / s + 1e-9); i * s < q - 0.35 / 1; i++) if (i) o.push(i); return o; };
    const xs = L(st, x0 + 1e-6, x1), ys = L(a.step || 1, y0 + 1e-6, y1), plain = (l: number[], s: number) => l.map((i) => n3(i * s)).join(',');
    if (xs.length) front.push(a.tick === '1' ? `\\foreach \\x in {${plain(xs, st)}} \\draw${br(c)} (\\x,2pt)--(\\x,-2pt) node[below]{$\\x$};` : `\\foreach \\x/\\t in {${xs.map((i) => `${n3(i * st)}/{${pretty(i * st).replace('\\frac', '\\tfrac')}}`).join(',')}} \\draw${br(c)} (\\x,2pt)--(\\x,-2pt) node[below]{$\\t$};`);
    if (ys.length) front.push(`\\foreach \\y in {${plain(ys, a.step || 1)}} \\draw${br(c)} (2pt,\\y)--(-2pt,\\y) node[left]{$\\y$};`);
  }
  return { back, front };
}

export interface Emitted { head: string; defs: string[]; lines: Line[] }
export function headOf(f: Fig): string {
  const o = [`scale=${n3(f.scale)}`, 'font=\\footnotesize', 'line join=round', 'line cap=round', '>=stealth'];
  if (is3d(f)) { const v = vectors(f); ['x', 'y', 'z'].forEach((k, i) => o.push(`${k}={(${n3(v[i][0])}cm,${n3(v[i][1])}cm)}`)); }
  else if (f.kind === 'oxy' && (f.ax.ux !== 1 || f.ax.uy !== 1)) o.push(`x=${cm(f.ax.ux)}`, `y=${cm(f.ax.uy)}`);
  if (f.hx) o.push(f.hx);
  return `\\begin{tikzpicture}[${o.join(', ')}]`;
}
const COLORS = /mau([0-9A-F]{6})/g;
export const isFill = (o: Obj) => ['nmp', 'dtich'].includes(o.k) || (o.k === 'poly' && !!o.v.an);

export function emit(f: Fig, g: Geo = evalFig(f)): Emitted {
  const x = new Out(g), iso = Math.abs(f.ax.ux - f.ax.uy) < 1e-9, d3 = x.d3;
  if (f.kind === 'oxy' && f.ax.on && f.ax.grid) axes2(f).back.forEach((s) => x.put(s, AXES_ID));
  // toạ độ các điểm được dùng
  const pts = f.objs.filter((o) => o.k === 'pt' && g.p.has(o.id));
  for (const o of pts) {
    const p = g.P(o.id), D = DEF[o.v.d]; let t: string | null = null;
    if (D.tex && o.r.every((i) => g.p.has(i)) && (f.calc || o.v.d === 'ma')) t = D.tex(o.r.map((i) => g.N(i)), o.v, o.r.map((i) => g.P(i)), d3, iso);
    x.put(`\\coordinate (${g.N(o.id)}) at ${t ? `(${t})` : x.at(p)};`, o.id);
  }
  if (f.kind === 'oxyz' && f.ax.on) axes3(x);
  const run = (o: Obj) => { const n = x.lines.length; try { KIND[o.k]?.(o, x, g); } catch { x.lines.length = n; } }; // công thức đang gõ dở: tạm không vẽ, khung thuộc tính báo lỗi
  f.objs.filter((o) => isFill(o) && !o.v.giau).forEach(run);
  if (f.kind === 'oxy' && f.ax.on) axes2(f).front.forEach((s) => x.put(s, AXES_ID));
  const n0 = x.lines.length; f.objs.filter((o) => o.k !== 'pt' && !isFill(o) && !o.v.giau).forEach(run);
  // không gian: mọi mảng tô nằm dưới mọi nét, để màu tô không làm nhạt cạnh
  if (d3) { const l = x.lines.splice(n0), up = (q: Line) => /^\\fill/.test(q.s) && g.o.get(q.ids[0])?.k !== 'raw'; x.lines.push(...l.filter(up), ...l.filter((q) => !up(q))); }
  labels(x, pts, g);
  // khai báo màu tự chọn
  const own = new Set<string>(); x.lines.forEach((l) => { for (const m of l.s.matchAll(COLORS)) own.add(m[1]); });
  return { head: headOf(f), defs: [...own].map((c) => `\\definecolor{mau${c}}{HTML}{${c}}`), lines: x.lines };
}
function axes3(x: Out): void {
  const a = x.g.f.ax, ends: [V3, V3, string, string][] = [[[Math.min(0, a.x[0]), 0, 0], [a.x[1], 0, 0], a.names[0], 'below left'], [[0, Math.min(0, a.y[0]), 0], [0, a.y[1], 0], a.names[1], 'below right'], [[0, 0, Math.min(0, a.z[0])], [0, 0, a.z[1]], a.names[2], 'left']];
  const o = { id: AXES_ID, k: 'seg', r: [], v: {}, st: { c: a.c } } as Obj;
  if (a.grid) for (let i = 0; i < 2; i++) { const w = i ? a.y : a.x, h = i ? a.x : a.y, s: string[] = []; for (let k = Math.ceil(w[0]); k <= w[1] - 0.2; k++) { const p: V3 = i ? [h[0], k, 0] : [k, h[0], 0], q: V3 = i ? [h[1], k, 0] : [k, h[1], 0]; s.push(`${x.at(p)}--${x.at(q)}`); } if (s.length) x.put(`\\draw[gray!40, very thin] ${s.join(' ')};`, AXES_ID); }
  for (const [p, q, n, s] of ends) x.edges([{ a: p, b: q, na: x.at(p).slice(1, -1), nb: x.at(q).slice(1, -1) }], o, ['->', ...(a.tip === 'Latex' ? ['>=latex'] : [])], ` node[${s}]{$${n}$}`);
  if (!x.g.f.objs.some((p) => p.k === 'pt' && p.v.te !== 0 && !p.v.giau && vlen(x.g.P(p.id)) < 1e-6)) x.put(`\\node[above left] at (0,0,0) {$O$};`, AXES_ID);
  if (a.nums) (['x', 'y', 'z'] as const).forEach((k, i) => { const l: number[] = []; for (let t = a.step || 1; t < a[k][1] - 0.35; t += a.step || 1) l.push(t); if (l.length) x.put(`\\foreach \\t in {${l.map(n3).join(',')}} \\fill ${[`(\\t,0,0)`, `(0,\\t,0)`, `(0,0,\\t)`][i]} circle (0.7pt) node[${['above left', 'below', 'left'][i]}]{$\\t$};`, AXES_ID); });
}

/** góc đặt tên điểm: phía ngược với các nét đi ra từ nó */
export function autoAngle(g: Geo, id: string): number {
  const at = g.proj(g.P(id)), ds: Pt[] = [];
  const to = (q: V3) => { if (!Number.isFinite(q[0])) return; const v = g.proj(q), d: Pt = [v[0] - at[0], v[1] - at[1]], l = Math.hypot(...d); if (l > 1e-6) ds.push([d[0] / l, d[1] / l]); };
  for (const o of g.f.objs) {
    if (o.v.giau) continue;
    if (o.k === 'khoi') { const i = o.r.indexOf(id); if (i >= 0) for (const F of o.v.F as number[][]) { const j = F.indexOf(i); if (j >= 0) { to(g.P(o.r[F[(j + 1) % F.length]])); to(g.P(o.r[F[(j + F.length - 1) % F.length]])); } } }
    else if (o.k === 'poly' || o.k === 'gap') { const i = o.r.indexOf(id), n = o.r.length; if (i >= 0) { if (o.k === 'poly' || i > 0) to(g.P(o.r[(i + n - 1) % n])); if (o.k === 'poly' || i < n - 1) to(g.P(o.r[(i + 1) % n])); } }
    else if (o.k === 'seg') { const i = o.r.indexOf(id); if (i >= 0) { const q = g.P(o.r[1 - i]); to(q); if (i ? o.v.e1 : o.v.e0) to(vsub(vmul(g.P(id), 2), q)); } else { // điểm nằm giữa đoạn: nét chạy hai phía
      const a = g.P(o.r[0]), b = g.P(o.r[1]), k = dot(vsub(g.P(id), a), vsub(b, a)) / (dot(vsub(b, a), vsub(b, a)) || 1); if (k > 0 && k < 1 && vlen(vsub(lerp(a, b, k), g.P(id))) < 1e-4) { to(a); to(b); } } }
    else if ((o.k === 'circ' || o.k === 'cung' || o.k === 'quat') && !is3d(g.f)) { const c = circleOf(g, o.id); if (c && Math.abs(vlen(vsub(g.P(id), c.o)) - c.r) < 1e-4) to(c.o); else if (o.r[0] === id && (o.k === 'quat' || o.v.kin)) { to(g.P(o.r[1])); to(g.P(o.r[2])); const [a, b] = arcRange(g, o, c!), m = ((a + b) / 2) * Math.PI / 180; ds.push([Math.cos(m), Math.sin(m)]); } }
    else if (o.k === 'parab' && o.r[0] === id) { const t = (Number(o.v.q ?? 0) + (o.v.k > 0 ? 90 : -90)) * Math.PI / 180; for (const e of [-0.6, 0, 0.6]) ds.push([Math.cos(t + e), Math.sin(t + e)]); }
    else if (o.k === 'tron' && o.r.includes(id)) to(g.P(o.r[0] === id ? o.r[1] : o.r[0]));
  }
  if (g.f.kind === 'oxy' && g.f.ax.on) { const p = g.P(id); if (Math.abs(p[1]) < 1e-6) { ds.push([1, 0], [-1, 0]); } if (Math.abs(p[0]) < 1e-6) ds.push([0, 1], [0, -1]); }
  if (!ds.length) return 90;
  // chọn hướng xa mọi nét nhất trong 24 hướng
  let best = 90, bs = -Infinity;
  for (let k = 0; k < 24; k++) { const a = 90 - k * 15, u: Pt = [Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)]; const near = Math.min(...ds.map((d) => Math.acos(Math.max(-1, Math.min(1, d[0] * u[0] + d[1] * u[1]))))); const s = Math.min(near, 2.2) - 0.0004 * k; if (s > bs + 1e-9) { bs = s; best = a; } }
  // hai phía bằng nhau thì lấy đúng đường phân giác ngoài
  const sx = ds.reduce((a, d) => a + d[0], 0), sy = ds.reduce((a, d) => a + d[1], 0);
  if (Math.hypot(sx, sy) > 0.35) { const a = Math.atan2(-sy, -sx), u: Pt = [Math.cos(a), Math.sin(a)]; if (Math.min(...ds.map((d) => Math.acos(Math.max(-1, Math.min(1, d[0] * u[0] + d[1] * u[1]))))) > bs - 0.35) best = a * 180 / Math.PI; }
  best = ((Math.round(best / 5) * 5 + 180) % 360 + 360) % 360 - 180; return best === -180 ? 180 : best;
}
function labels(x: Out, pts: Obj[], g: Geo): void {
  const grp = new Map<string, { ids: string[]; it: string[] }>(), solo: Obj[] = [];
  for (const o of pts) {
    const dotOn = o.v.ch !== 0, name = o.v.te !== 0;
    if ((!dotOn && !name) || o.v.giau) continue;
    if (name && o.v.lb) { solo.push(o); continue; }
    const c = o.st.c && o.st.c !== 'black' ? colorName(o.st.c) : '', k = `${dotOn ? 1 : 0}${name ? 1 : 0}|${c}|${name ? o.v.xa ?? 3 : 0}`;
    const e = grp.get(k) ?? { ids: [], it: [] }; grp.set(k, e); e.ids.push(o.id); e.it.push(name ? `${g.N(o.id)}/${n2(o.v.g ?? autoAngle(g, o.id))}` : g.N(o.id));
  }
  for (const [k, e] of grp) {
    const [f, c, d] = k.split('|'), cl = c ? `[${c}]` : '';
    x.lines.push({ ids: e.ids, it: e.ids, s: f === '10' ? `\\foreach \\p in {${e.it.join(',')}} \\fill${cl} (\\p) circle (1pt);` : `\\foreach \\p/\\g in {${e.it.join(',')}} ${f[0] === '1' ? `\\fill${cl} (\\p) circle (1pt)` : `\\path${cl} (\\p)`} +(\\g:${d}mm) node{$\\p$};` });
  }
  for (const o of solo) { const a = (o.v.g ?? autoAngle(g, o.id)) * Math.PI / 180, c = o.st.c && o.st.c !== 'black' ? `[${colorName(o.st.c)}]` : ''; x.put(`${o.v.ch !== 0 ? `\\fill${c} (${g.N(o.id)}) circle (1pt)` : `\\path${c} (${g.N(o.id)})`} node[${side([Math.cos(a), Math.sin(a)])}]{${asTex(o.v.lb)}};`, o.id); }
}

export interface Code { text: string; /** từng dòng của `text` thuộc đối tượng nào */ tags: Line[] }
export function codeOf(f: Fig, g?: Geo): Code {
  const e = emit(f, g), none = (s: string): Line => ({ s, ids: [] });
  const tags = [none(e.head), ...e.defs.map((d) => none(`  ${d}`)), ...e.lines.map((l) => ({ ...l, s: `  ${l.s}` })), none('\\end{tikzpicture}')];
  return { text: tags.map((t) => t.s).join('\n'), tags };
}
/** các thư viện TikZ/gói mà mã cần (để ghi đầu tài liệu) */
export function needs(code: string): { libs: string[]; pkgs: string[] } {
  const libs: string[] = [], t = (r: RegExp, l: string) => { if (r.test(code)) libs.push(l); };
  t(/\(\$|\blet\s*\\p/, 'calc'); t(/\{(right )?angle\s*=/, 'angles'); t(/pic\s*\[[^\]]*"/, 'quotes'); t(/pattern\s*=/, 'patterns'); t(/name (path|intersections)/, 'intersections'); t(/arrows\.meta|\{(Latex|Stealth)/, 'arrows.meta'); t(/decorat/, 'decorations.pathmorphing'); t(/(above|below|left|right)\s*=[^,\]]*\bof\b/, 'positioning');
  return { libs, pkgs: /\\tkzTab/.test(code) ? ['tkz-tab'] : [] };
}
export function fullDoc(code: string): string {
  const n = needs(code);
  return ['\\documentclass[border=3pt]{standalone}', '\\usepackage[utf8]{vietnam}', '\\usepackage{amsmath,amssymb}', '\\usepackage{tikz}', ...n.pkgs.map((p) => `\\usepackage{${p}}`), ...(n.libs.length ? [`\\usetikzlibrary{${n.libs.join(',')}}`] : []), '\\begin{document}', code, '\\end{document}', ''].join('\n');
}
