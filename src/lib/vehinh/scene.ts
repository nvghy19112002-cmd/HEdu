// Mô hình hình vẽ động: điểm tự do + điểm phụ thuộc (kéo đỉnh thì trung điểm, chân đường cao… chạy theo) + các nét dựng trên điểm.
// Mọi điểm đều có ba toạ độ; trang phẳng dùng z = 0. Đối tượng sau chỉ được dựa vào đối tượng đứng trước nó trong danh sách.
import { crossSeg, type Pt } from './read';
import { fnOf, r3 } from './expr';

export type V3 = [number, number, number];
export type FigId = 'phang' | 'oxy' | 'kg' | 'oxyz';
export interface Style { /** màu */ c?: string; /** độ đậm */ w?: string; /** kiểu nét */ d?: string; /** tô: màu, kiểu, độ đục */ f?: string; fp?: string; fo?: number; /** tuỳ chọn TikZ khác giữ nguyên văn */ x?: string }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Vals = Record<string, any>;
export interface Obj { id: string; /** loại; điểm là 'pt' (cách dựng ở v.d) */ k: string; r: string[]; v: Vals; st: Style }
export interface Axes { on: boolean; x: [number, number]; y: [number, number]; z: [number, number]; ux: number; uy: number; step: number; tick: '1' | 'pi/4' | 'pi/2' | 'pi'; nums: boolean; grid: boolean; names: [string, string, string]; c: string; tip: string }
export interface Fig { kind: FigId; objs: Obj[]; view: { a: number; b: number; sgk: boolean }; ax: Axes; scale: number; calc: boolean; hid: boolean; nid: number; /** tuỳ chọn thêm của tikzpicture do người dùng gõ */ hx?: string }

export const is3d = (f: Fig) => f.kind === 'kg' || f.kind === 'oxyz';
export function newFig(kind: FigId): Fig {
  const d3 = kind === 'kg' || kind === 'oxyz';
  return { kind, objs: [], view: { a: 20, b: 18, sgk: false }, scale: 1, calc: true, hid: true, nid: 1,
    ax: { on: kind === 'oxy' || kind === 'oxyz', x: d3 ? [0, 4] : [-4, 5], y: d3 ? [0, 5] : [-3, 4], z: [0, 4], ux: 1, uy: 1, step: 1, tick: '1', nums: !d3, grid: false, names: ['x', 'y', 'z'], c: 'black', tip: 'stealth' } };
}

// ---- véc-tơ ----
export const vadd = (a: V3, b: V3, k = 1): V3 => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
export const vsub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const vmul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const vlen = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: V3): V3 => { const l = vlen(a); return l < 1e-12 ? [0, 0, 1] : vmul(a, 1 / l); };
export const lerp = (a: V3, b: V3, k: number): V3 => vadd(a, vsub(b, a), k);
const rz = (v: V3, deg: number): V3 => { const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]]; };
/** tỉ số k để A + k(B−A) là chân đường vuông góc hạ từ P */
export const footK = (p: V3, a: V3, b: V3) => { const d = vsub(b, a); return dot(vsub(p, a), d) / (dot(d, d) || 1); };
export const normal = (a: V3, b: V3, c: V3): V3 => cross(vsub(b, a), vsub(c, a));

export interface Geo {
  f: Fig; o: Map<string, Obj>; p: Map<string, V3>;
  /** chiếu lên giấy (cm) */ proj(v: V3): Pt; ux: Pt; uy: Pt; uz: Pt; /** hướng về phía mắt nhìn */ eye: V3;
  P(id: string): V3; N(id: string): string;
}

export function vectors(f: Fig): [Pt, Pt, Pt] {
  if (!is3d(f)) return [[f.ax.ux, 0], [0, f.ax.uy], [0, 0]];
  if (f.view.sgk) return [[-0.5, -0.42], [1, 0], [0, 1]];
  const a = f.view.a * Math.PI / 180, b = f.view.b * Math.PI / 180, r = (x: number) => Number(x.toFixed(3));
  return [[r(-Math.sin(a)), r(-Math.cos(a) * Math.sin(b))], [r(Math.cos(a)), r(-Math.sin(a) * Math.sin(b))], [0, r(Math.cos(b))]];
}

// ---- cách dựng điểm ----
interface Def {
  /** tên hiện cho người dùng */ n: string;
  ev(p: V3[], v: Vals, g: Geo, o: Obj): V3 | null;
  /** cách viết bằng lệnh calc (không kèm ngoặc ngoài); null = viết toạ độ số */
  tex?(n: string[], v: Vals, p: V3[], d3: boolean, iso: boolean): string | null;
  /** kéo điểm: trả các giá trị mới */
  drag?(t: V3, p: V3[], v: Vals, g: Geo, o: Obj): Vals;
}
const k3 = (x: number) => r3(x, 3);
const bary = (n: string[], w: number[]) => { const m = Math.max(...w.map(Math.abs)) || 1; return `barycentric cs:${n.map((x, i) => `${x}=${k3(w[i] / m)}`).join(',')}`; };
const wsum = (p: V3[], w: number[]): V3 | null => { const s = w.reduce((a, b) => a + b, 0); return Math.abs(s) < 1e-12 ? null : p.reduce<V3>((o, q, i) => vadd(o, q, w[i] / s), [0, 0, 0]); };
/** trọng số của trực tâm / tâm ngoại tiếp / tâm nội tiếp */
function triW(p: V3[], kind: 'H' | 'O' | 'I'): number[] {
  const a = vlen(vsub(p[1], p[2])), b = vlen(vsub(p[2], p[0])), c = vlen(vsub(p[0], p[1]));
  if (kind === 'I') return [a, b, c];
  const A = b * b + c * c - a * a, B = c * c + a * a - b * b, C = a * a + b * b - c * c;
  return kind === 'O' ? [a * a * A, b * b * B, c * c * C] : [B * C, C * A, A * B];
}
const tri = (n: string, k: 'H' | 'O' | 'I'): Def => ({ n, ev: (p) => wsum(p, triW(p, k)), tex: (x, _v, p) => bary(x, triW(p, k)) });
function lineLine(a: V3, b: V3, c: V3, d: V3, d3: boolean): V3 | null {
  if (!d3) { const r = crossSeg([a[0], a[1]], [b[0], b[1]], [c[0], c[1]], [d[0], d[1]]); return r ? [r[0][0], r[0][1], 0] : null; }
  const u = vsub(b, a), v = vsub(d, c), w = cross(u, v), q = dot(w, w);
  return q < 1e-12 ? null : vadd(a, u, dot(cross(vsub(c, a), v), w) / q);
}
export function linePlane(p: V3, u: V3, a: V3, n: V3): V3 | null { const q = dot(u, n); return Math.abs(q) < 1e-9 ? null : vadd(p, u, dot(vsub(a, p), n) / q); }

export const DEF: Record<string, Def> = {
  td: { n: 'Điểm tự do', ev: (_p, v) => [v.x, v.y, v.z ?? 0], drag: (t) => ({ x: t[0], y: t[1], z: t[2] }) },
  chia: { n: 'Điểm chia đoạn', ev: (p, v) => lerp(p[0], p[1], v.k), tex: (n, v) => `$(${n[0]})!${k3(v.k)}!(${n[1]})$`, drag: (t, p, v) => (v.lock ? v : { k: footK(t, p[0], p[1]) }) },
  bary: { n: 'Điểm trong mặt', ev: (p, v) => vadd(vadd(p[0], vsub(p[1], p[0]), v.u), vsub(p[2], p[0]), v.w), tex: (n, v) => bary(n, [1 - v.u - v.w, v.u, v.w]),
    drag: (t, p) => { const a = vsub(p[1], p[0]), b = vsub(p[2], p[0]), d = vsub(t, p[0]), aa = dot(a, a), bb = dot(b, b), ab = dot(a, b), D = aa * bb - ab * ab || 1; return { u: (dot(d, a) * bb - dot(d, b) * ab) / D, w: (dot(d, b) * aa - dot(d, a) * ab) / D }; } },
  trongtam: { n: 'Trọng tâm', ev: (p) => wsum(p, p.map(() => 1)), tex: (n) => bary(n, n.map(() => 1)) },
  tructam: tri('Trực tâm', 'H'), ngoaitiep: tri('Tâm đường tròn ngoại tiếp', 'O'), noitiep: tri('Tâm đường tròn nội tiếp', 'I'),
  chan: { n: 'Chân đường vuông góc', ev: (p) => lerp(p[1], p[2], footK(p[0], p[1], p[2])), tex: (n, _v, p, d3, iso) => (d3 || !iso ? `$(${n[1]})!${k3(footK(p[0], p[1], p[2]))}!(${n[2]})$` : `$(${n[1]})!(${n[0]})!(${n[2]})$`) },
  phangiac: { n: 'Chân đường phân giác', ev: (p) => lerp(p[0], p[2], vlen(vsub(p[1], p[0])) / (vlen(vsub(p[1], p[0])) + vlen(vsub(p[1], p[2])) || 1)), tex: (n, _v, p) => `$(${n[0]})!${k3(vlen(vsub(p[1], p[0])) / (vlen(vsub(p[1], p[0])) + vlen(vsub(p[1], p[2])) || 1))}!(${n[2]})$` },
  dxtruc: { n: 'Ảnh qua đối xứng trục', ev: (p) => vsub(vmul(lerp(p[1], p[2], footK(p[0], p[1], p[2])), 2), p[0]), tex: (n, _v, _p, d3, iso) => (d3 || !iso ? null : `$(${n[0]})!2!($(${n[1]})!(${n[0]})!(${n[2]})$)$`) },
  dxtam: { n: 'Ảnh qua đối xứng tâm', ev: (p) => vsub(vmul(p[1], 2), p[0]), tex: (n) => `$(${n[1]})!-1!(${n[0]})$` },
  tinhtien: { n: 'Ảnh qua phép tịnh tiến', ev: (p) => vadd(p[0], vsub(p[2], p[1])), tex: (n) => `$(${n[0]})+(${n[2]})-(${n[1]})$` },
  quay: { n: 'Ảnh qua phép quay', ev: (p, v) => vadd(p[1], rz(vsub(p[0], p[1]), v.a)), tex: (n, v, _p, d3, iso) => (d3 || !iso ? null : `$(${n[1]})!1!${k3(v.a)}:(${n[0]})$`),
    drag: (t, p, v) => { if (v.lock) return v; const a = vsub(p[0], p[1]), b = vsub(t, p[1]); return { a: Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]) * 180 / Math.PI }; } },
  vitu: { n: 'Ảnh qua phép vị tự', ev: (p, v) => lerp(p[1], p[0], v.k), tex: (n, v) => `$(${n[1]})!${k3(v.k)}!(${n[0]})$` },
  ss: { n: 'Điểm trên đường song song', ev: (p, v) => vadd(p[0], vsub(p[2], p[1]), v.k), tex: (n, v) => (v.k === 1 ? `$(${n[0]})+(${n[2]})-(${n[1]})$` : `$(${n[0]})+${k3(v.k)}*(${n[2]})-${k3(v.k)}*(${n[1]})$`), drag: (t, p, v) => { if (v.lock) return v; const d = vsub(p[2], p[1]); return { k: dot(vsub(t, p[0]), d) / (dot(d, d) || 1) }; } },
  vuong: { n: 'Điểm trên đường vuông góc', ev: (p, v) => vadd(p[0], rz(vsub(p[2], p[1]), 90), v.k), drag: (t, p, v) => { if (v.lock) return v; const d = rz(vsub(p[2], p[1]), 90); return { k: dot(vsub(t, p[0]), d) / (dot(d, d) || 1) }; },
    tex: (n, v, _p, d3, iso) => (d3 || !iso ? null : n[0] === n[1] ? `$(${n[0]})!${k3(v.k)}!90:(${n[2]})$` : n[0] === n[2] ? `$(${n[0]})!${k3(v.k)}!-90:(${n[1]})$` : null) },
  truc: { n: 'Điểm dựng từ trung điểm', ev: (p, v) => { const m = lerp(p[0], p[1], 0.5); return vadd(m, rz(vsub(p[1], m), v.a), v.k); }, tex: (n, v, _p, d3, iso) => (d3 || !iso ? null : `$($(${n[0]})!0.5!(${n[1]})$)!${k3(v.k)}!${k3(v.a)}:(${n[1]})$`),
    drag: (t, p, v) => { const m = lerp(p[0], p[1], 0.5), a = vsub(p[1], m), b = vsub(t, m); return v.f === 'k' ? { k: dot(b, rz(a, v.a)) / (dot(a, a) || 1) } : { a: Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]) * 180 / Math.PI }; } },
  gtl: { n: 'Giao điểm', ev: (p, _v, g) => lineLine(p[0], p[1], p[2], p[3], is3d(g.f)), 
    tex: (n, _v, p, d3) => { if (!d3) return `intersection of ${n[0]}--${n[1]} and ${n[2]}--${n[3]}`; const h = lineLine(p[0], p[1], p[2], p[3], true); return h ? `$(${n[0]})!${k3(footK(h, p[0], p[1]))}!(${n[1]})$` : null; } }, // trong không gian hai đường có thể trùng nhau khi nhìn ngang
  gt: { n: 'Giao điểm', ev: (_p, v, g, o) => { const l = meets(g, o.r[0], o.r[1]); return l[v.i] ?? null; } },
  tiep: { n: 'Tiếp điểm', ev: (p, v, g, o) => { const c = circleOf(g, o.r[1]); if (!c) return null; const d = vsub(p[0], c.o), l = vlen(d); if (l < c.r - 1e-9) return null; return vadd(c.o, rz(vmul(d, c.r / l), (v.i ? -1 : 1) * Math.acos(Math.min(1, c.r / l)) * 180 / Math.PI)); } },
  tiepchung: { n: 'Tiếp điểm chung', ev: (_p, v, g, o) => {
    const a = circleOf(g, o.r[0]), b = circleOf(g, o.r[1]); if (!a || !b) return null;
    const s = v.i < 2 ? 1 : -1, d = vsub(b.o, a.o), l = vlen(d), c = (a.r - s * b.r) / l; if (Math.abs(c) > 1) return null; // i 0,1 = ngoài; 2,3 = trong
    const u = rz(vmul(d, 1 / l), (v.i % 2 ? -1 : 1) * Math.acos(c) * 180 / Math.PI); return v.e ? vadd(b.o, u, s * b.r) : vadd(a.o, u, a.r);
  } },
  tren: { n: 'Điểm trên đường', ev: (_p, v, g, o) => { const c = circleOf(g, o.r[0]); if (c) return vadd(vadd(c.o, c.u, c.r * Math.cos(v.t)), c.w, c.r * Math.sin(v.t)); const l = curveOf(g, o.r[0]).flat(); if (!l.length) return null; const x = Math.min(0.999999, Math.max(0, v.t)) * (l.length - 1), i = Math.floor(x); return lerp(l[i], l[i + 1] ?? l[i], x - i); },
    drag: (t, _p, _v, g, o) => { const c = circleOf(g, o.r[0]); if (c) { const d = vsub(t, c.o); return { t: Math.atan2(dot(d, c.w), dot(d, c.u)) }; } const l = curveOf(g, o.r[0]).flat(); let b = 0, bd = Infinity; for (let i = 1; i < l.length; i++) { const k = Math.min(1, Math.max(0, footK(t, l[i - 1], l[i]))), q = vlen(vsub(t, lerp(l[i - 1], l[i], k))); if (q < bd) { bd = q; b = (i - 1 + k) / (l.length - 1); } } return { t: b }; } },
  dothi: { n: 'Điểm trên đồ thị', ev: (_p, v, g, o) => { const h = g.o.get(o.r[0]); if (!h) return null; try { return [v.x, fnOf(h.v.f)(v.x), 0]; } catch { return null; } }, drag: (t) => ({ x: t[0] }) },
  dich: { n: 'Điểm dựng theo độ dời', ev: (p, v) => vadd(p[0], [v.x ?? 0, v.y ?? 0, v.z ?? 0]), tex: (n, v, _p, d3) => `$(${n[0]})+(${[v.x ?? 0, v.y ?? 0, ...(d3 ? [v.z ?? 0] : [])].map(k3).join(',')})$`, drag: (t, p, v) => (v.x || v.y ? { x: t[0] - p[0][0], y: t[1] - p[0][1], z: t[2] - p[0][2] } : { z: t[2] - p[0][2] || v.z }) },
  chanmat: { n: 'Hình chiếu lên mặt phẳng', ev: (p) => linePlane(p[0], normal(p[1], p[2], p[3]), p[1], normal(p[1], p[2], p[3])) },
  dxmat: { n: 'Ảnh đối xứng qua mặt phẳng', ev: (p) => { const h = linePlane(p[0], normal(p[1], p[2], p[3]), p[1], normal(p[1], p[2], p[3])); return h && vsub(vmul(h, 2), p[0]); } },
  gtmat: { n: 'Giao của đường và mặt', ev: (p) => linePlane(p[0], vsub(p[1], p[0]), p[2], normal(p[2], p[3], p[4])), tex: (n, _v, p) => { const h = linePlane(p[0], vsub(p[1], p[0]), p[2], normal(p[2], p[3], p[4])); return h ? `$(${n[0]})!${k3(footK(h, p[0], p[1]))}!(${n[1]})$` : null; } },
  cssmat: { n: 'Hình chiếu song song lên mặt', ev: (p) => linePlane(p[0], vsub(p[2], p[1]), p[3], normal(p[3], p[4], p[5])) },
  css: { n: 'Hình chiếu song song', ev: (p) => lineLine(p[0], vadd(p[0], vsub(p[2], p[1])), p[3], p[4], false) },
  gtuyen: { n: 'Điểm trên giao tuyến', ev: (p, v) => { const n1 = normal(p[0], p[1], p[2]), n2 = normal(p[3], p[4], p[5]), u = cross(n1, n2), q = dot(u, u); if (q < 1e-12) return null; const c = vmul(vadd(vadd(p[0], p[1]), vadd(p[2], vadd(p[3], vadd(p[4], p[5])))), 1 / 6); const a = vadd(vmul(cross(n2, u), dot(n1, p[0]) / q), cross(u, n1), dot(n2, p[3]) / q); const e = unit(u); return vadd(vadd(a, e, dot(vsub(c, a), e)), e, v.i ? 2 : -2); } },
  vgchung: { n: 'Chân đường vuông góc chung', ev: (p, v) => { const u = vsub(p[1], p[0]), w = vsub(p[3], p[2]), n = cross(u, w), q = dot(n, n); if (q < 1e-12) return null; const d = vsub(p[2], p[0]); return v.i ? vadd(p[2], w, dot(cross(d, u), n) / q) : vadd(p[0], u, dot(cross(d, w), n) / q); },
    tex: (n, v, p) => { const h = DEF.vgchung.ev(p, v, null as never, null as never); return h ? (v.i ? `$(${n[2]})!${k3(footK(h, p[2], p[3]))}!(${n[3]})$` : `$(${n[0]})!${k3(footK(h, p[0], p[1]))}!(${n[1]})$`) : null; } },
  cao: { n: 'Điểm dựng thẳng đứng', ev: (p, v) => vadd(p[0], [0, 0, vlen(vsub(p[2], p[1])) * v.k]), tex: (n, v, p) => `$(${n[0]})+(0,0,${k3(vlen(vsub(p[2], p[1])) * v.k)})$` },
  vgm: { n: 'Điểm trong mặt vuông góc', ev: (p, v) => { const d = unit(vsub(p[2], p[1])); let u = cross([0, 0, 1], d); u = vlen(u) < 1e-6 ? [1, 0, 0] : unit(u); return vadd(p[0], v.i ? cross(d, u) : u, v.k); } },
  ma: { n: 'Điểm gõ trong mã', ev: (_p, v) => [v.x, v.y, v.z ?? 0], tex: (_n, v) => v.s },
};

export function evalFig(f: Fig): Geo {
  const [ux, uy, uz] = vectors(f), o = new Map(f.objs.map((x) => [x.id, x])), p = new Map<string, V3>();
  const e = cross([ux[0], uy[0], uz[0]], [ux[1], uy[1], uz[1]]);
  const g: Geo = { f, o, p, ux, uy, uz, eye: unit(e), proj: (v) => [v[0] * ux[0] + v[1] * uy[0] + v[2] * uz[0], v[0] * ux[1] + v[1] * uy[1] + v[2] * uz[1]],
    P: (id) => p.get(id) ?? [NaN, NaN, NaN], N: (id) => String(o.get(id)?.v.n ?? id) };
  for (const x of f.objs) {
    if (x.k !== 'pt') continue;
    const d = DEF[x.v.d]; let q: V3 | null = null;
    try { q = d ? d.ev(x.r.map((i) => g.P(i)), x.v, g, x) : null; } catch { q = null; }
    if (q && q.every(Number.isFinite)) p.set(x.id, q);
  }
  return g;
}

// ---- đường tròn, đường cong ----
export interface Circ { o: V3; r: number; /** hai véc-tơ đơn vị vuông góc trong mặt chứa đường tròn */ u: V3; w: V3 }
/** đường tròn / cung / quạt / nửa đường tròn (kể cả mặt cầu: đường tròn nằm ngang qua tâm) */
export function circleOf(g: Geo, id: string): Circ | null {
  const x = g.o.get(id);
  if (!x || !['circ', 'cung', 'quat', 'cau'].includes(x.k)) return null;
  const c = g.P(x.r[0]), a = x.r[1] ? g.P(x.r[1]) : null, rr = x.v.dt ? vlen(vsub(g.P(x.v.dt[0]), g.P(x.v.dt[1]))) : a ? vlen(vsub(a, c)) : Number(x.v.r);
  if (!Number.isFinite(rr) || rr <= 0 || !Number.isFinite(c[0])) return null;
  let n: V3 = [0, 0, 1];
  const pl: string[] | undefined = x.v.mp;
  if (is3d(g.f)) { if (pl) n = unit(normal(g.P(pl[0]), g.P(pl[1]), g.P(pl[2]))); else if (a && x.k !== 'cau') { const d = vsub(a, c), h = cross(d, [0, 0, 1]); if (Math.abs(d[2]) > 1e-9 && vlen(h) > 1e-9) n = unit(cross(h, d)); else if (vlen(h) <= 1e-9) n = [1, 0, 0]; } }
  if (n[2] < -1e-9) n = vmul(n, -1);
  let u = cross([0, 0, 1], n); u = vlen(u) < 1e-6 ? [1, 0, 0] : unit(u);
  return { o: c, r: rr, u, w: cross(n, u) };
}
export const angOn = (c: Circ, p: V3) => { const d = vsub(p, c.o); return Math.atan2(dot(d, c.w), dot(d, c.u)) * 180 / Math.PI; };
/** cung của 'cung'/'quat': từ góc nào tới góc nào (độ, tăng dần) */
export function arcRange(g: Geo, x: Obj, c: Circ): [number, number] {
  let a = angOn(c, g.P(x.r[1])), b = angOn(c, g.P(x.r[2]));
  if (x.v.qua) { const m = angOn(c, g.P(x.v.qua)); while (b < a) b += 360; let q = m; while (q < a) q += 360; if (q > b) { const t = a; a = b; b = t + 360; } return [a, b]; }
  if (x.v.nho) { while (b < a) b += 360; if (b - a > 180) { const t = a; a = b; b = t + 360; } return [a, b]; }
  while (b <= a + 1e-9) b += 360;
  return [a, b];
}

/** các dãy điểm bám theo một nét (toạ độ mô hình) — dùng để tìm giao điểm, bắt điểm chạy trên đường */
export function curveOf(g: Geo, id: string): V3[][] {
  const x = g.o.get(id); if (!x) return [];
  const pts = x.r.map((i) => g.P(i)), N = 360;
  const c = circleOf(g, id);
  if (c && x.k !== 'cau') { const [a, b] = x.k === 'circ' ? [0, 360] : arcRange(g, x, c); return [Array.from({ length: N + 1 }, (_, i) => { const t = (a + ((b - a) * i) / N) * Math.PI / 180; return vadd(vadd(c.o, c.u, c.r * Math.cos(t)), c.w, c.r * Math.sin(t)); })]; }
  const at = (l: Pt[]): V3[] => { const r = Number(x.v.q ?? 0), o = pts[0]; return l.map((p) => vadd(o, rz([p[0], p[1], 0], r))); };
  switch (x.k) {
    case 'seg': { const [a, b] = pts, l = vlen(vsub(b, a)) || 1; return [[lerp(a, b, -(x.v.e0 ?? 0) / l), lerp(a, b, 1 + (x.v.e1 ?? 0) / l)]]; }
    case 'poly': return [[...pts, pts[0]]];
    case 'gap': return [pts];
    case 'elip': return [at(Array.from({ length: N + 1 }, (_, i) => [x.v.a * Math.cos(2 * Math.PI * i / N), x.v.b * Math.sin(2 * Math.PI * i / N)]))];
    case 'hyp': return [1, -1].map((s) => at(Array.from({ length: 121 }, (_, i) => { const t = (i / 60 - 1) * (x.v.t ?? 1.5); return [s * x.v.a * Math.cosh(t), x.v.b * Math.sinh(t)]; })));
    case 'parab': return [at(Array.from({ length: 161 }, (_, i) => { const t = (i / 80 - 1) * x.v.w; return [t, x.v.k * t * t]; }))];
    case 'cong': return x.r.length ? [smoothPts(pts, !!x.v.kin)] : [(x.v.p as Pt[]).map((p) => [p[0] + (x.v.x ?? 0), p[1] + (x.v.y ?? 0), 0])];
    case 'ham': { try { const v = /^\s*x\s*=\s*(.+)$/.exec(x.v.f); if (v) return [[[Number(v[1]), g.f.ax.y[0], 0], [Number(v[1]), g.f.ax.y[1], 0]]]; const h = fnOf(x.v.f); return spans(h, x.v.a ?? g.f.ax.x[0], x.v.b ?? g.f.ax.x[1], g.f.ax.y[0], g.f.ax.y[1]).map(([a, b]) => Array.from({ length: 401 }, (_, i) => { const t = a + ((b - a) * i) / 400; return [t, h(t), 0] as V3; })); } catch { return []; } }
  }
  return [];
}
/** nét cong trơn qua các điểm, cùng công thức với `plot[smooth]` của TikZ (tension 0.55) */
function smoothPts(p: V3[], cyc: boolean): V3[] {
  const n = p.length; if (n < 3) return p;
  const at = (i: number) => (cyc ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]), out: V3[] = [];
  const h = (i: number) => (cyc || (i > 0 && i < n - 1) ? vmul(vsub(at(i + 1), at(i - 1)), 0.2761 * 0.55) : ([0, 0, 0] as V3));
  for (let i = 0; i < (cyc ? n : n - 1); i++) { const a = at(i), d = at(i + 1), b = vadd(a, h(i)), c = vadd(d, h((i + 1) % n), -1); for (let k = 0; k < 20; k++) { const t = k / 20, m = 1 - t; out.push(vadd(vadd(vmul(a, m * m * m), b, 3 * m * m * t), vadd(vmul(c, 3 * m * t * t), d, t * t * t))); } }
  out.push(at(cyc ? 0 : n - 1)); return out;
}
/** các giao điểm của hai nét, xếp theo chiều đi của nét thứ nhất */
export function meets(g: Geo, a: string, b: string): V3[] {
  const out: V3[] = [];
  const A = curveOf(g, a), B = curveOf(g, b);
  for (const p of A) for (let i = 1; i < p.length; i++) {
    const x0 = Math.min(p[i - 1][0], p[i][0]) - 1e-9, x1 = Math.max(p[i - 1][0], p[i][0]) + 1e-9;
    for (const q of B) for (let j = 1; j < q.length; j++) {
      if (Math.max(q[j - 1][0], q[j][0]) < x0 || Math.min(q[j - 1][0], q[j][0]) > x1) continue;
      const r = crossSeg([p[i - 1][0], p[i - 1][1]], [p[i][0], p[i][1]], [q[j - 1][0], q[j - 1][1]], [q[j][0], q[j][1]]);
      const e = 1e-7;
      if (r && r[1] >= -e && r[1] <= 1 + e && r[2] >= -e && r[2] <= 1 + e) { const v = lerp(p[i - 1], p[i], r[1]); if (!out.some((w) => vlen(vsub(w, v)) < 1e-3)) out.push(v); }
    }
  }
  return out;
}

/** các khoảng mà đồ thị nằm trong khung [y0; y1], đầu mút tìm bằng chia đôi */
export function spans(f: (x: number) => number, a: number, b: number, y0: number, y1: number): [number, number][] {
  const ok = (x: number) => { const y = f(x); return Number.isFinite(y) && y >= y0 - 1e-9 && y <= y1 + 1e-9; };
  const N = 1200, out: [number, number][] = [];
  const edge = (i: number, o: number) => { for (let k = 0; k < 46; k++) { const m = (i + o) / 2; if (ok(m)) i = m; else o = m; } return i; };
  let from: number | null = null, px = a, pk = ok(a);
  if (pk) from = a;
  for (let i = 1; i <= N; i++) {
    const x = a + ((b - a) * i) / N, k = ok(x);
    if (k && !pk) from = edge(x, px);
    if (!k && pk && from !== null) { out.push([from, edge(px, x)]); from = null; }
    px = x; pk = k;
  }
  if (from !== null) out.push([from, b]);
  return out.filter(([p, q]) => q - p > 1e-6);
}
const tidy = (x: number) => { const r = Math.round(x * 1000) / 1000; return Math.abs(r - x) < 2e-4 ? r : x; };
export interface Asym { v: number[]; /** y = m x + b */ o: [number, number][] }
export function asymptotes(f: (x: number) => number, a: number, b: number): Asym {
  const out: Asym = { v: [], o: [] }, N = 1500, addV = (x: number) => { x = tidy(x); if (!out.v.some((y) => Math.abs(y - x) < 1e-2)) out.v.push(x); };
  const h = (x: number) => { const y = f(x); return Number.isFinite(y) ? 1 / Math.abs(y || 1e-12) : Number.isNaN(y) ? NaN : 0; }, st = (b - a) / N;
  for (let i = 0; i <= N; i++) {
    const x = a + st * i, l = h(x - st), m = h(x), r = h(x + st);
    if (Number.isNaN(m) !== Number.isNaN(l)) { // biên của tập xác định
      let i0 = Number.isNaN(m) ? x - st : x, o0 = Number.isNaN(m) ? x : x - st; for (let k = 0; k < 50; k++) { const c = (i0 + o0) / 2; if (Number.isNaN(h(c))) o0 = c; else i0 = c; }
      const s = Math.sign(i0 - o0) || Math.sign(st) * (Number.isNaN(m) ? -1 : 1), n1 = Math.abs(f(o0 + s * 1e-9)), n2 = Math.abs(f(o0 + s * 1e-3));
      if (n1 > 9 && n1 > 1.8 * n2) addV(o0);
    } else if ((m <= l && m <= r) || m === 0) { let p = x - st, q = x + st; for (let k = 0; k < 90; k++) { const c = p + (q - p) * 0.382, d = p + (q - p) * 0.618; if (h(c) < h(d)) q = d; else p = c; } if (h((p + q) / 2) < 1e-6) addV((p + q) / 2); }
  }
  for (const s of [1, -1]) {
    const X = [1e4, 2e4, 5e4, 1e5].map((x) => s * x), y = X.map(f); if (!y.every(Number.isFinite)) continue;
    const m = (y[1] - y[0]) / (X[1] - X[0]), c = y[1] - m * X[1];
    if (Math.abs(y[2] - m * X[2] - c) > 2e-3 || Math.abs(y[3] - m * X[3] - c) > 2e-3) continue;
    if ([0.37, 1.93, -2.41].every((x) => { const v = f(x); return !Number.isFinite(v) || Math.abs(v - m * x - c) < 1e-6; })) continue; // chính là đường thẳng
    const t: [number, number] = [tidy(Math.abs(m) < 1e-6 ? 0 : m), Math.round(c * 100) / 100]; if (!out.o.some((q) => Math.abs(q[0] - t[0]) < 1e-3 && Math.abs(q[1] - t[1]) < 1e-2)) out.o.push(t);
  }
  return out;
}

// ---- che khuất (hình không gian) ----
type Hit = (p: V3, d: V3) => boolean;
const EPS = 1e-4;
function polyHit(poly: V3[]): Hit {
  let n = normal(poly[0], poly[1], poly[2]); for (let i = 3; vlen(n) < 1e-9 && i < poly.length; i++) n = normal(poly[0], poly[1], poly[i]);
  n = unit(n);
  const ax = Math.abs(n[0]) > Math.abs(n[1]) ? (Math.abs(n[0]) > Math.abs(n[2]) ? 0 : 2) : Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2, i1 = (ax + 1) % 3, i2 = (ax + 2) % 3;
  return (p, d) => {
    const q = dot(d, n); if (Math.abs(q) < 1e-5) return false;
    const t = dot(vsub(poly[0], p), n) / q; if (t < EPS / Math.max(0.05, Math.abs(q))) return false;
    const h = vadd(p, d, t); let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if (a[i2] > h[i2] !== b[i2] > h[i2] && h[i1] < ((b[i1] - a[i1]) * (h[i2] - a[i2])) / (b[i2] - a[i2]) + a[i1]) c = !c; }
    return c;
  };
}
const sphereHit = (o: V3, r: number): Hit => (p, d) => { const m = vsub(p, o), b = dot(m, d), c = dot(m, m) - r * r, D = b * b - c; return D > 1e-6 * r * r && -b + Math.sqrt(D) > 0.02 * r && (c < -1e-6 || -b - Math.sqrt(D) > 0 || b < -0.01 * r); };
/** khối tròn xoay trục o1–o2, bán kính hai đáy r1, r2 */
function frustumHit(o1: V3, o2: V3, r1: number, r2: number): Hit {
  const H = vlen(vsub(o2, o1)), w = unit(vsub(o2, o1)), k = (r2 - r1) / H, tol = 0.01 * Math.max(r1, r2, H);
  return (p, d) => {
    const m = vsub(p, o1), mz = dot(m, w), dz = dot(d, w), mp = vadd(m, w, -mz), dp = vadd(d, w, -dz), R = r1 + k * mz;
    const A = dot(dp, dp) - k * k * dz * dz, B = dot(mp, dp) - R * k * dz, C = dot(mp, mp) - R * R, D = B * B - A * C, hits: number[] = [];
    if (D > 1e-9 && Math.abs(A) > 1e-9) for (const s of [-1, 1]) { const t = (-B + s * Math.sqrt(D)) / A, z = mz + t * dz; if (z >= -1e-6 && z <= H + 1e-6 && r1 + k * z >= -1e-6) hits.push(t); }
    if (Math.abs(dz) > 1e-6) for (const [z, r] of [[0, r1], [H, r2]]) { const t = (z - mz) / dz, q = vadd(mp, dp, t); if (vlen(q) <= r - 1e-6) hits.push(t); }
    return hits.some((t) => t > tol);
  };
}
export function solidOf(g: Geo, x: Obj): { o1: V3; o2: V3; r1: number; r2: number } | null {
  if (x.k !== 'tron') return null;
  const o1 = g.P(x.r[0]), o2 = g.P(x.r[1]); if (!Number.isFinite(o1[0] + o2[0])) return null;
  return { o1, o2, r1: x.r[2] ? vlen(vsub(g.P(x.r[2]), o1)) : Number(x.v.r1), r2: Number(x.v.r2 ?? 0) };
}
/** Khối cong: `c` = đường đáy, `t` = các cung phía trên (hai véc-tơ liên hợp, không cần vuông góc), `e` = cạnh thẳng, `v` = đường viền nhìn thấy. */
export interface Khoi3 { c: { c: Circ; a: [number, number] }[]; e: [V3, V3][]; v: [V3, V3][]; arc?: { c: Circ; a: [number, number] }; hit: Hit }
export function khoiCong(g: Geo, x: Obj): Khoi3 | null {
  const o = g.P(x.r[0]), r = Number(x.v.r), X: V3 = [1, 0, 0], Y: V3 = [0, 1, 0]; if (x.k !== 'kh' || !(r > 0) || !Number.isFinite(o[0])) return null;
  const at = (c: V3, u: V3, w: V3, t: number): V3 => vadd(vadd(c, u, r * Math.cos(t * Math.PI / 180)), w, r * Math.sin(t * Math.PI / 180));
  if (x.v.t === 'chom') { // chỏm cầu: mặt cầu bán kính r, chiều cao h
    const h = Math.min(Number(x.v.h), 2 * r), C = vadd(o, [0, 0, h - r]), rho = Math.sqrt(Math.max(0, r * r - (h - r) ** 2)), e = g.eye, u = unit(cross([0, 0, 1], e)), w = cross(e, u), s = (r - h) / (r * w[2] || 1);
    const a = Math.abs(s) < 1 ? Math.asin(s) * 180 / Math.PI : s >= 1 ? null : -90, sp = sphereHit(C, r);
    return { c: [{ c: { o, r: rho, u: X, w: Y }, a: [0, 360] }], e: [], v: [], arc: a === null ? undefined : { c: { o: C, r, u, w }, a: a === -90 ? [0, 360] : [a, 180 - a] },
      hit: (p, d) => { const m = vsub(p, C), b = dot(m, d), D = b * b - dot(m, m) + r * r; if (D <= 1e-6 || !sp(p, d)) return false; const t = -b + Math.sqrt(D); return p[2] + t * d[2] > o[2] + 1e-6 || (p[2] < o[2] - 1e-6 && dot(m, m) > r * r); } };
  }
  const H = g.P(x.r[1])[2] - o[2], T = vadd(o, [0, 0, H]); if (!(Math.abs(H) > 1e-9)) return null;
  const k = x.v.t === 'trucut' ? (0.28 * H) / r : H / r * (x.v.t === 'nem' ? 1 : 0.62);
  const [c0, u1, w1]: [V3, V3, V3] = x.v.t === 'trucut' ? [vadd(T, [0, 0, -0.28 * H]), X, [0, 1, k]] : x.v.t === 'nem' ? [o, [1, 0, k], Y] : [T, [1, 0, -k], Y]; // mặt cắt nghiêng
  const full = x.v.t !== 'nem', lo = full ? 0 : -90, hi = full ? 360 : 90, top = (t: number): V3 => (x.v.t === 'phantru' && Math.cos(t * Math.PI / 180) < 0 ? at(T, X, Y, t) : at(c0, u1, w1, t)), bot = (t: number) => at(o, X, Y, t);
  const N = 48, F: Hit[] = [], ts = Array.from({ length: N + 1 }, (_, i) => lo + ((hi - lo) * i) / N);
  for (let i = 0; i < N; i++) { const q = [bot(ts[i]), bot(ts[i + 1]), top(ts[i + 1]), top(ts[i])]; if (vlen(vsub(q[2], q[1])) + vlen(vsub(q[3], q[0])) > 1e-6) F.push(polyHit(vlen(vsub(q[3], q[0])) < 1e-9 ? q.slice(0, 3) : q)); }
  F.push(polyHit(ts.slice(0, full ? N : N + 1).map(bot)));
  if (x.v.t === 'phantru') { F.push(polyHit(ts.filter((t) => t >= 90 && t <= 270).map(top)), polyHit([...ts.filter((t) => t >= 270 && t < 360), ...ts.filter((t) => t <= 90)].map(top))); } else F.push(polyHit(ts.slice(0, full ? N : N + 1).map(top)));
  const f0 = Math.atan2(g.eye[1], g.eye[0]) * 180 / Math.PI, sil = [f0 + 90, f0 - 90].map((t) => (full ? t : ((t + 180) % 360 + 360) % 360 - 180)).filter((t) => full || (t > lo + 1 && t < hi - 1));
  const slant = { c: { o: c0, r, u: u1, w: w1 }, a: (x.v.t === 'trucut' ? [0, 360] : [-90, 90]) as [number, number] };
  return { c: [{ c: { o, r, u: X, w: Y }, a: [lo, hi] }, slant, ...(x.v.t === 'phantru' ? [{ c: { o: T, r, u: X, w: Y }, a: [90, 270] as [number, number] }] : [])], e: x.v.t === 'trucut' ? [] : x.v.t === 'nem' ? [[bot(-90), bot(90)]] : [[top(-90.0001), top(90.0001)]], v: sil.map((t) => [bot(t), top(t)]), hit: (p, d) => F.some((h) => h(p, d)) };
}
/** bốn góc của mặt phẳng vẽ quanh ba điểm; góc đầu là góc thấp nhất trên giấy (chỗ ghi tên) */
export function planeCorners(o: Obj, g: Geo): V3[] | null {
  const [A, B, C] = o.r.map((i) => g.P(i)); if (![A, B, C].every((p) => p && Number.isFinite(p[0]))) return null;
  let n = normal(A, B, C); if (vlen(n) < 1e-9) return null; n = unit(n); if (n[2] < 0) n = vmul(n, -1);
  const G = vmul(vadd(vadd(A, B), C), 1 / 3); let u = cross([0, 0, 1], n); u = vlen(u) < 1e-3 ? [0, 1, 0] : unit(u); const w = cross(n, u);
  const S = [A, B, C].map((p) => [dot(vsub(p, G), u), dot(vsub(p, G), w)]), k = (o.v.s ?? 1) * 1.15, U = Math.max(0.6, ...S.map((s) => Math.abs(s[0]))) * k, W = Math.max(0.6, ...S.map((s) => Math.abs(s[1]))) * k;
  return lowFirst(g, ([[1, -1], [1, 1], [-1, 1], [-1, -1]] as const).map(([i, j]) => vadd(vadd(G, u, i * U), w, j * W)));
}
export const lowFirst = (g: Geo, q: V3[]): V3[] => { const low = q.reduce((m, p, i) => (g.proj(p)[1] < g.proj(q[m])[1] - 1e-9 ? i : m), 0); return [...q.slice(low), ...q.slice(0, low)]; };
/** kiểm tra một điểm có bị mặt nào che không; `skip` = đối tượng không tính */
export function occluder(g: Geo): (p: V3, skip?: string) => boolean {
  const hs: { id: string; h: Hit }[] = [];
  if (is3d(g.f) && g.f.hid) for (const x of g.f.objs) {
    if (x.v.mo || x.v.giau) continue; // khối trong suốt, khối đang ẩn
    if (x.k === 'khoi') for (const F of x.v.F as number[][]) { const q = F.map((i) => g.P(x.r[i])); if (q.every((p) => Number.isFinite(p[0]))) hs.push({ id: x.id, h: polyHit(q) }); }
    if (x.k === 'poly' && x.v.che) { const q = x.r.map((i) => g.P(i)); if (q.length > 2 && q.every((p) => Number.isFinite(p[0]))) hs.push({ id: x.id, h: polyHit(q) }); }
    if (x.k === 'mp' && x.v.che) { const q = planeCorners(x, g); if (q) hs.push({ id: x.id, h: polyHit(q) }); }
    if (x.k === 'kh') { const q = khoiCong(g, x); if (q) hs.push({ id: x.id, h: q.hit }); }
    if (x.k === 'cau') { const c = circleOf(g, x.id); if (c) hs.push({ id: x.id, h: sphereHit(c.o, c.r) }); }
    const s = solidOf(g, x); if (s && s.r1 + s.r2 > 0) hs.push({ id: x.id, h: frustumHit(s.o1, s.o2, s.r1, s.r2) });
  }
  return (p, skip) => hs.some((o) => o.id !== skip && o.h(p, g.eye));
}
/** chia [0;1] thành các đoạn thấy / khuất */
export function visParts(at: (t: number) => V3, hidden: (p: V3) => boolean, n = 60): { a: number; b: number; hid: boolean }[] {
  const T = (i: number) => (i + 0.5) / n, S = Array.from({ length: n }, (_, i) => hidden(at(T(i))));
  const out: { a: number; b: number; hid: boolean }[] = [{ a: 0, b: 1, hid: S[0] }];
  for (let i = 1; i < n; i++) if (S[i] !== S[i - 1]) { let a = T(i - 1), b = T(i); for (let k = 0; k < 20; k++) { const m = (a + b) / 2; if (hidden(at(m)) === S[i - 1]) a = m; else b = m; } out[out.length - 1].b = a; out.push({ a, b: 1, hid: S[i] }); }
  // mẩu quá ngắn là sai số: gộp vào bên cạnh
  for (let i = 0; i < out.length && out.length > 1; i++) if (out[i].b - out[i].a < 0.045) { const j = i ? i - 1 : 1; out[j].a = Math.min(out[j].a, out[i].a); out[j].b = Math.max(out[j].b, out[i].b); out.splice(i, 1); i = -1; }
  for (let i = 1; i < out.length; i++) if (out[i].hid === out[i - 1].hid) { out[i - 1].b = out[i].b; out.splice(i--, 1); }
  return out;
}

// ---- sửa mô hình ----
const LET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export function freeName(f: Fig, want?: string): string {
  const used = new Set(f.objs.filter((o) => o.k === 'pt').map((o) => o.v.n as string));
  if (want) { if (!used.has(want)) return want; for (let i = 1; ; i++) { const n = `${want.replace(/_?\d+$/, '')}_${i}`; if (!used.has(n)) return n; } }
  for (const c of LET) if (c !== 'O' && !used.has(c)) return c;
  for (let i = 1; ; i++) for (const c of LET) if (!used.has(`${c}_${i}`)) return `${c}_${i}`;
}
/** tên dùng được làm tên điểm trong TikZ */
export const safeName = (s: string) => s.replace(/[$(){}[\],.:;=!\\%#&~^/|"\s-]/g, '');

/** Thêm đối tượng ngay trên `f` (bản đang dựng). */
export class Builder {
  constructor(public f: Fig) {}
  private id(p: string) { return `${p}${this.f.nid++}`; }
  add(k: string, r: string[], v: Vals = {}, st: Style = {}): string { const id = this.id('o'); this.f.objs.push({ id, k, r, v, st }); return id; }
  /** điểm dựng theo cách `d`; `hide` = điểm phụ, không chấm và không ghi tên */
  pt(d: string, r: string[], v: Vals = {}, name?: string, hide = false): string {
    const id = this.id('p');
    this.f.objs.push({ id, k: 'pt', r, v: { d, ...v, n: hide ? freeName(this.f, name ?? 'P_0') : freeName(this.f, name), ...(hide ? { ch: 0, te: 0 } : {}) }, st: {} });
    return id;
  }
  free(x: number, y: number, z = 0, name?: string, hide = false) { return this.pt('td', [], { x, y, z }, name, hide); }
  get(id: string): Obj | undefined { return this.f.objs.find((o) => o.id === id); }
}

export const clone = (f: Fig): Fig => structuredClone(f);
/** xếp lại để đối tượng nào cũng đứng sau những thứ nó dựa vào, còn lại giữ thứ tự cũ */
export function sapXep(objs: Obj[]): Obj[] {
  const seen = new Set<string>(), out: Obj[] = [], by = new Map(objs.map((o) => [o.id, o])), go = (o: Obj) => { if (seen.has(o.id)) return; seen.add(o.id); o.r.forEach((r) => { const x = by.get(r); if (x) go(x); }); out.push(o); };
  objs.forEach(go); return out;
}

/** các điểm tự do mà đối tượng dựa vào (kéo cả hình thì dời các điểm này) */
export function roots(f: Fig, id: string): string[] {
  const m = new Map(f.objs.map((o) => [o.id, o])), out = new Set<string>(), seen = new Set<string>();
  const go = (i: string) => { if (seen.has(i)) return; seen.add(i); const o = m.get(i); if (!o) return; if (o.k === 'pt' && ['td', 'ma'].includes(o.v.d)) { out.add(i); return; } o.r.forEach(go); };
  go(id); return [...out];
}
/** xoá đối tượng cùng mọi thứ dựng từ nó; điểm phụ (ẩn) không còn ai dùng cũng bỏ */
export function removeObjs(f: Fig, ids: readonly string[]): Fig {
  const dead = new Set(ids);
  for (const o of f.objs) if (!dead.has(o.id) && (o.r.some((r) => dead.has(r)) || (o.v.mp as string[] | undefined)?.some((r) => dead.has(r)) || (o.v.dt as string[] | undefined)?.some((r) => dead.has(r)))) dead.add(o.id);
  let objs = f.objs.filter((o) => !dead.has(o.id));
  for (let n = -1; n !== objs.length;) { n = objs.length; const used = new Set(objs.flatMap((o) => [...o.r, ...(o.v.mp ?? []), ...(o.v.dt ?? []), ...(o.v.qua ? [o.v.qua] : [])])); objs = objs.filter((o) => o.k !== 'pt' || o.v.ch !== 0 || o.v.te !== 0 || used.has(o.id)); }
  return { ...f, objs };
}
