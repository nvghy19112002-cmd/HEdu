// Thao tác trên khung vẽ, không dính giao diện: bấm trúng gì, bắt điểm vào đâu, đi từng bước của công cụ, kéo điểm / hình / tên điểm.
// Toạ độ "giấy" = cm trên hình in ra (đã nhân tỉ lệ hình), trục y hướng lên.
import type { Line } from './emit';
import { flatten, type Prim, type Pt, type Seg } from './read';
import type { Net } from './stroke';
import { chepRa, danVao } from './sua';
import { circleOf, clone, DEF, dot, evalFig, footK, is3d, lerp, meets, planeCorners, roots, solidOf, vlen, vsub, type Builder, type Fig, type Geo, type Obj, type V3, type Vals } from './scene';
import { steps, type Tool } from './tools';

export interface View { prims: readonly Prim[]; of(p: Prim): string | undefined }
/** nét nào thuộc đối tượng nào */
export function viewOf(prims: readonly Prim[], tags: readonly Line[]): View {
  const flat: Line[] = []; for (const t of tags) t.s.split('\n').forEach(() => flat.push(t));
  return { prims, of: (p) => { const g = flat[p.ln]; return g && (p.it !== undefined && g.it ? g.it[p.it] : g.ids[0]); } };
}
const memo = new WeakMap<readonly Seg[], Pt[][]>();
const poly = (s: readonly Seg[]): Pt[][] => { let l = memo.get(s); if (!l) memo.set(s, (l = flatten(s, 14))); return l; };
const dSeg = (q: Pt, a: Pt, b: Pt) => { const x = b[0] - a[0], y = b[1] - a[1], k = Math.max(0, Math.min(1, ((q[0] - a[0]) * x + (q[1] - a[1]) * y) / (x * x + y * y || 1))); return Math.hypot(a[0] + k * x - q[0], a[1] + k * y - q[1]); };
export function insidePoly(q: Pt, l: readonly Pt[]): boolean { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i][1] > q[1] !== l[j][1] > q[1] && q[0] < ((l[j][0] - l[i][0]) * (q[1] - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c; }
const inPath = (q: Pt, s: readonly Seg[]) => poly(s).reduce((c, l) => (insidePoly(q, l) ? !c : c), false);
const area = (l: readonly Pt[]) => Math.abs(l.reduce((s, p, i) => { const n = l[(i + 1) % l.length]; return s + p[0] * n[1] - n[0] * p[1]; }, 0)) / 2;
export interface Hit { id: string; k: 'net' | 'mien' | 'chu'; d: number }
/** các đối tượng dưới con trỏ: chữ và nét gần nhất trước, miền tô (nhỏ trước) sau */
export function hitsAt(v: View, q: Pt, tol: number): Hit[] {
  const out: Hit[] = [];
  for (const p of v.prims) {
    const id = v.of(p); if (!id || (p.clip && !p.clip.every((c) => inPath(q, c)))) continue;
    if (p.text) { const t = p.text, w = Math.max(0.35, t.tex.replace(/\\[a-zA-Z]+|[{}$^_]/g, '').length * 0.17) * (t.pt / 9), h = 0.34 * (t.pt / 9), x = t.p[0] - t.ax * w, y = t.p[1] + t.ay * h; if (q[0] >= x - tol / 3 && q[0] <= x + w + tol / 3 && q[1] <= y + tol / 3 && q[1] >= y - h - tol / 3) out.push({ id, k: 'chu', d: 0 }); continue; }
    if (!p.path) continue;
    if (p.stroke) { let m = Infinity; for (const l of poly(p.path)) for (let i = 1; i < l.length; i++) m = Math.min(m, dSeg(q, l[i - 1], l[i])); if (m <= tol) out.push({ id, k: 'net', d: m }); }
    else if (inPath(q, p.path)) out.push({ id, k: 'mien', d: 10 + poly(p.path).reduce((s, l) => s + area(l), 0) });
  }
  const seen = new Set<string>(); return out.sort((a, b) => a.d - b.d).filter((h) => !seen.has(h.id + h.k) && seen.add(h.id + h.k));
}

export const paper = (g: Geo, p: V3): Pt => { const q = g.proj(p); return [q[0] * g.f.scale, q[1] * g.f.scale]; };
/** giấy → toạ độ mô hình; trong không gian lấy trên mặt phẳng nằm ngang cao `z` (nhìn ngang thì lấy trên mặt đứng) */
export function model(g: Geo, q: Pt, z = 0): V3 {
  const s = g.f.scale, x = q[0] / s, y = q[1] / s; if (!is3d(g.f)) return [x / g.f.ax.ux, y / g.f.ax.uy, 0];
  const sol = (a: Pt, b: Pt, u: number, w: number): Pt | null => { const D = a[0] * b[1] - a[1] * b[0]; return Math.abs(D) < 0.06 ? null : [(u * b[1] - w * b[0]) / D, (a[0] * w - a[1] * u) / D]; };
  const r = sol(g.ux, g.uy, x - z * g.uz[0], y - z * g.uz[1]); if (r) return [r[0], r[1], z];
  const byY = Math.abs(g.uy[0]) >= Math.abs(g.ux[0]), t = sol(byY ? g.uy : g.ux, g.uz, x, y) ?? [0, 0]; return byY ? [0, t[0], t[1]] : [t[0], 0, t[1]];
}
const rd = (x: number, k: number) => { const r = Math.round(x * k) / k; return r === 0 ? 0 : r; };
/** điểm đang hiện dùng để gióng; `skip` = điểm đang kéo, bỏ nó và mọi điểm chạy theo nó */
const moc = (g: Geo, skip?: string) => g.f.objs.filter((o) => o.k === 'pt' && !o.v.giau && o.v.ch !== 0 && Number.isFinite(g.P(o.id)[0]) && !(skip && (o.id === skip || roots(g.f, o.id).includes(skip) || phu(g, o.id, skip)))).map((o) => g.P(o.id));
const phu = (g: Geo, id: string, tu: string): boolean => (g.o.get(id)?.r ?? []).some((r) => r === tu || phu(g, r, tu));
/** đường gióng ngang và dọc từ `at` tới điểm gần nhất cùng hàng, cùng cột (trang phẳng) */
export function giong(g: Geo, at: V3, skip?: string): [Pt, Pt][] {
  if (is3d(g.f)) return []; const out: [Pt, Pt][] = [], l = moc(g, skip);
  for (const i of [0, 1] as const) { const c = l.filter((p) => Math.abs(p[i] - at[i]) < 1e-6 && Math.abs(p[1 - i] - at[1 - i]) > 1e-6).sort((a, b) => Math.abs(a[1 - i] - at[1 - i]) - Math.abs(b[1 - i] - at[1 - i]))[0]; if (c) out.push([paper(g, c), paper(g, at)]); }
  return out;
}
/** giữ Shift: khoá hướng theo bội 15° tính từ điểm vừa đặt, độ dài chẵn nửa cm khi đang bắt điểm */
export function khoaHuong(from: Pt, q: Pt, snap: boolean): Pt { const a = Math.round(Math.atan2(q[1] - from[1], q[0] - from[0]) * 12 / Math.PI) * Math.PI / 12, l = Math.hypot(q[0] - from[0], q[1] - from[1]), L = snap ? Math.max(0.5, Math.round(l * 2) / 2) : l; return [from[0] + L * Math.cos(a), from[1] + L * Math.sin(a)]; }
/** làm tròn: gần nút lưới thì vào nút lưới, gần thẳng hàng với điểm khác thì gióng theo điểm đó */
function lattice(g: Geo, m: V3, tol: number, snap: boolean, skip?: string): V3 {
  if (!snap) return m.map((x) => rd(x, 100)) as V3;
  const st = g.f.kind === 'oxy' ? g.f.ax.step / 2 : 0.5, at = m.map((x) => rd(Math.round(x / st) * st, 1000)) as V3, a = paper(g, at), b = paper(g, m);
  const nut = Math.hypot(a[0] - b[0], a[1] - b[1]) < tol * 1.3, r = nut ? at.slice() as V3 : m.map((x) => rd(x, 10)) as V3;
  if (!is3d(g.f)) for (const i of [0, 1] as const) { const u = (i ? g.f.ax.uy : g.f.ax.ux) * g.f.scale, c = moc(g, skip).map((p) => p[i]).sort((x, y) => Math.abs(x - m[i]) - Math.abs(y - m[i]))[0]; if (c !== undefined && Math.abs(c - m[i]) * u < tol * 0.7 && (!nut || Math.abs(c - m[i]) < Math.abs(at[i] - m[i]))) r[i] = c; }
  return r;
}

export type Edge = { a: string; b: string; id: string; k0: number; k1: number };
export function edgesOf(g: Geo): Edge[] {
  const out: Edge[] = [], ok = (i: string) => Number.isFinite(g.P(i)[0]), add = (a: string, b: string, id: string, k0 = 0, k1 = 1) => { if (a !== b && ok(a) && ok(b)) out.push({ a, b, id, k0, k1 }); };
  for (const o of g.f.objs) {
    if (o.v.giau) continue;
    if (o.k === 'seg') { const l = vlen(vsub(g.P(o.r[1]), g.P(o.r[0]))) || 1; add(o.r[0], o.r[1], o.id, -(o.v.e0 ?? 0) / l, 1 + (o.v.e1 ?? 0) / l); }
    else if (o.k === 'poly') o.r.forEach((a, i) => add(a, o.r[(i + 1) % o.r.length], o.id)); else if (o.k === 'gap') o.r.slice(1).forEach((b, i) => add(o.r[i], b, o.id));
    else if (o.k === 'khoi') { const s = new Set<string>(); for (const F of o.v.F as number[][]) F.forEach((i, j) => { const n = F[(j + 1) % F.length], key = i < n ? `${i}-${n}` : `${n}-${i}`; if (!s.has(key)) { s.add(key); add(o.r[i], o.r[n], o.id); } }); }
  }
  return out;
}
export type Face = { r: string[]; id: string; d: number };
/** các mặt phẳng chứa điểm bấm, gần mắt nhất trước */
export function facesAt(g: Geo, q: Pt): Face[] {
  const out: (Face & { ar: number })[] = [], d3 = is3d(g.f);
  const add = (r: string[], id: string, c?: V3[] | null) => {
    const P = c ?? r.map((i) => g.P(i)); if (P.length < 3 || P.some((p) => !Number.isFinite(p[0]))) return; const l = P.map((p) => paper(g, p)); if (!insidePoly(q, l)) return;
    let d = 0; if (d3) { const [a, b, e] = l, D = (b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0]); if (Math.abs(D) < 1e-6) return; const u = ((q[0] - a[0]) * (e[1] - a[1]) - (q[1] - a[1]) * (e[0] - a[0])) / D, w = ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / D; d = dot(lerp(lerp(P[0], P[1], u), vsub(P[2], vsub(P[0], lerp(P[0], P[1], u))), w), g.eye); }
    out.push({ r, id, d, ar: area(l) });
  };
  for (const o of g.f.objs) if (o.v.giau) continue; else if (o.k === 'poly') add(o.r, o.id); else if (o.k === 'khoi') for (const F of o.v.F as number[][]) add(F.map((i) => o.r[i]), o.id); else if (o.k === 'mp') add(o.r, o.id, planeCorners(o, g));
  return out.sort((a, b) => (d3 ? b.d - a.d : 0) || a.ar - b.ar);
}

export interface Opt { /** cm trên giấy */ tol: number; snap: boolean }
export type Spot = { id: string } | { d: string; r: string[]; v: Vals; at: V3; n: string };
export const posOf = (g: Geo, s: Spot): V3 => ('id' in s ? g.P(s.id) : s.at);
const far = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function pointAt(g: Geo, q: Pt, tol: number): string | null {
  let best: string | null = null, m = tol; for (const o of g.f.objs) if (o.k === 'pt' && !o.v.giau) { const p = g.P(o.id); if (!Number.isFinite(p[0])) continue; const d = far(paper(g, p), q) * (o.v.ch === 0 && o.v.te === 0 ? 1.6 : 1); if (d < m) { m = d; best = o.id; } } return best;
}
const CURVE = new Set(['circ', 'cung', 'quat', 'elip', 'hyp', 'parab', 'cong', 'ham']);
/** điểm sẽ được đặt khi bấm ở `q`: điểm có sẵn, giao điểm, điểm trên nét, trên mặt khối, hoặc điểm tự do */
export function spotAt(g: Geo, v: View, q: Pt, o: Opt): Spot {
  const id = pointAt(g, q, o.tol * 1.2); if (id) return { id };
  const d3 = is3d(g.f), P = (i: string) => paper(g, g.P(i));
  if (o.snap) {
    const E = edgesOf(g).map((e) => { const a = P(e.a), b = P(e.b), x = b[0] - a[0], y = b[1] - a[1], k = ((q[0] - a[0]) * x + (q[1] - a[1]) * y) / (x * x + y * y || 1); return { e, k, d: k < e.k0 || k > e.k1 ? Infinity : far([a[0] + k * x, a[1] + k * y], q) }; }).filter((x) => x.d <= o.tol).sort((a, b) => a.d - b.d);
    const C = hitsAt(v, q, o.tol).filter((h) => h.k === 'net' && CURVE.has(g.o.get(h.id)?.k ?? ''));
    for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) {
      const a = E[i].e, b = E[j].e; if ([a.a, a.b].some((x) => x === b.a || x === b.b)) continue; const r = [a.a, a.b, b.a, b.b], w = DEF.gtl.ev(r.map((x) => g.P(x)), {}, g, null as never);
      if (!w || far(paper(g, w), q) > o.tol * 1.2 || (d3 && vlen(vsub(w, lerp(g.P(b.a), g.P(b.b), footK(w, g.P(b.a), g.P(b.b))))) > 1e-6)) continue; return { d: 'gtl', r, v: {}, at: w, n: 'Giao điểm' };
    }
    if (!d3) { const ids = [...new Set([...C.map((h) => h.id), ...E.map((x) => x.e.id)])]; for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (CURVE.has(g.o.get(ids[i])!.k) || CURVE.has(g.o.get(ids[j])!.k)) { const l = meets(g, ids[i], ids[j]), k = l.findIndex((w) => far(paper(g, w), q) < o.tol * 1.2); if (k >= 0) return { d: 'gt', r: [ids[i], ids[j]], v: { i: k }, at: l[k], n: 'Giao điểm' }; } }
    if (E.length && (!C.length || E[0].d <= C[0].d)) { const { e, k } = E[0], L = far(P(e.a), P(e.b)), mid = Math.abs(k - 0.5) * L < o.tol * 0.8, kk = mid ? 0.5 : rd(k, 1000); return { d: 'chia', r: [e.a, e.b], v: { k: kk }, at: lerp(g.P(e.a), g.P(e.b), kk), n: mid ? 'Trung điểm' : 'Trên đoạn thẳng' }; }
    if (C.length) {
      const c = g.o.get(C[0].id)!, m = model(g, q);
      if (c.k === 'ham' && !/^\s*x\s*=/.test(c.v.f)) { const x = rd(m[0], 10), w = DEF.dothi.ev([], { x }, g, { r: [c.id] } as Obj); if (w && Number.isFinite(w[1])) return { d: 'dothi', r: [c.id], v: { x }, at: w, n: 'Trên đồ thị' }; }
      else { const w = DEF.tren.drag!(d3 ? onCircle3(g, c.id, q) ?? m : m, [], {}, g, { r: [c.id] } as Obj), at = DEF.tren.ev([], w, g, { r: [c.id] } as Obj); if (at) return { d: 'tren', r: [c.id], v: { t: rd(w.t, 1000) }, at, n: 'Trên đường' }; }
    }
    if (d3) {
      for (const x of g.f.objs) if (x.k === 'tron') { const s = solidOf(g, x); if (!s || Math.abs(s.o1[0] - s.o2[0]) + Math.abs(s.o1[1] - s.o2[1]) > 1e-6) continue; for (const [c, r, i] of [[s.o1, s.r1, 0], [s.o2, s.r2, 1]] as const) { const w = model(g, q, c[2]), d = vsub(w, c), l = vlen(d); if (r > 0 && l > 1e-6 && Math.abs(l - r) * g.f.scale < o.tol * 1.6) { const e: V3 = [rd(d[0] * r / l, 1000), rd(d[1] * r / l, 1000), 0]; return { d: 'dich', r: [x.r[i]], v: { x: e[0], y: e[1] }, at: [c[0] + e[0], c[1] + e[1], c[2]], n: 'Trên đường tròn đáy' }; } } }
      const F = facesAt(g, q)[0]; if (F) { const w = onFace(g, F.r.slice(0, 3), q); if (w) return { d: 'bary', r: F.r.slice(0, 3), v: w, at: DEF.bary.ev(F.r.slice(0, 3).map((i) => g.P(i)), w, g, null as never)!, n: 'Trên mặt' }; }
    }
  }
  const at = lattice(g, model(g, q), o.tol, o.snap); return { d: 'td', r: [], v: { x: at[0], y: at[1], z: at[2] }, at, n: '' };
}
function onFace(g: Geo, r: string[], q: Pt): Vals | null { const [a, b, c] = r.map((i) => paper(g, g.P(i))), D = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); return Math.abs(D) < 1e-6 ? null : { u: rd(((q[0] - a[0]) * (c[1] - a[1]) - (q[1] - a[1]) * (c[0] - a[0])) / D, 1000), w: rd(((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / D, 1000) }; }
/** điểm trên đường tròn trong không gian gần con trỏ nhất */
function onCircle3(g: Geo, id: string, q: Pt): V3 | null { const c = circleOf(g, id); if (!c) return null; let best: V3 | null = null, m = Infinity; for (let i = 0; i < 180; i++) { const t = i * Math.PI / 90, p = c.o.map((x, k) => x + c.r * (Math.cos(t) * c.u[k] + Math.sin(t) * c.w[k])) as V3, d = far(paper(g, p), q); if (d < m) { m = d; best = p; } } return best; }
export function place(b: Builder, s: Spot, hide = false): string { return 'id' in s ? s.id : b.pt(s.d, s.r, s.v, undefined, hide); }

// ---- đi từng bước của công cụ ----
export interface Pick { picks: string[][]; part: string[] }
export const noPick = (): Pick => ({ picks: [], part: [] });
const BASE = new Set(['langtru', 'hinhchop']), MIN3 = new Set(['dagiac', 'langtru', 'hinhchop']);
const WANT: Record<string, string> = { c: 'Hãy bấm vào một đường tròn.', o: 'Hãy bấm vào một nét đã vẽ.', O: 'Hãy bấm vào một hình hoặc một điểm.', g: 'Hãy bấm vào một đồ thị.', s: 'Hãy bấm vào một khối.', t: 'Hãy bấm vào hình trụ hoặc hình nón.' };
/** đối tượng thuộc loại cần chọn dưới con trỏ */
function objAt(g: Geo, v: View, q: Pt, tol: number, ok: (o: Obj) => boolean): string | null {
  const h = hitsAt(v, q, tol).find((x) => { const o = g.o.get(x.id); return o && ok(o); }); if (h) return h.id;
  const f = facesAt(g, q).find((x) => ok(g.o.get(x.id)!)); if (f) return f.id;
  for (const o of [...g.f.objs].reverse()) if (['tron', 'kh', 'cau', 'circ', 'vat', 'elip'].includes(o.k) && ok(o)) { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const p of v.prims) if (p.path && v.of(p) === o.id) for (const l of poly(p.path)) for (const [x, y] of l) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } if (q[0] > x0 && q[0] < x1 && q[1] > y0 && q[1] < y1) return o.id; }
  return null;
}
/** bấm một lần; sửa thẳng `b.f` và `s`. Trả 'cho' (còn bước nữa), 'xong' (đủ bước), hoặc câu nhắc. */
export function press(b: Builder, t: Tool, s: Pick, g: Geo, v: View, q: Pt, o: Opt): string {
  const need = steps(t), k = need[s.picks.length], done = (p: string[]) => { s.picks.push(p); s.part = []; return s.picks.length === need.length ? 'xong' : 'cho'; }, near = () => pointAt(g, q, o.tol * 1.2);
  const pt = (hide = false) => place(b, spotAt(g, v, q, o), hide);
  if (k === 'p') return done([pt()]); if (k === 'h') return done([pt(true)]);
  if (k === 'q') { const m = lattice(g, model(g, q), o.tol, o.snap); return done([m.join(',')]); }
  if (k === 'c' || k === 'g' || k === 's' || k === 't') { const id = objAt(g, v, q, o.tol * 1.4, (x) => (k === 'c' ? ['circ', 'cung', 'quat'].includes(x.k) : k === 'g' ? x.k === 'ham' : k === 't' ? x.k === 'tron' : x.k === 'khoi' || x.k === 'tron')); return id ? done([id]) : WANT[k]; }
  if (k === 'o' || k === 'O') {
    const p = k === 'O' ? near() : null; if (p) return done([p]); const id = objAt(g, v, q, o.tol * 1.4, (x) => x.k !== 'pt'); if (!id) return WANT[k];
    const e = edgesOf(g).filter((x) => x.id === id).map((x) => ({ x, d: dSeg(q, paper(g, g.P(x.a)), paper(g, g.P(x.b))) })).sort((x, y) => x.d - y.d)[0]; return done(k === 'o' && e ? [id, e.x.a, e.x.b] : [id]);
  }
  if (k === 'l') {
    if (!s.part.length && !near()) {
      const e = edgesOf(g).map((x) => { const a = paper(g, g.P(x.a)), c = paper(g, g.P(x.b)), at = (m: number): Pt => [a[0] + m * (c[0] - a[0]), a[1] + m * (c[1] - a[1])]; return { x, d: dSeg(q, at(x.k0), at(x.k1)) }; }).filter((x) => x.d <= o.tol * 1.3).sort((x, y) => x.d - y.d)[0]; if (e) return done([e.x.a, e.x.b, e.x.id]);
      if (g.f.kind === 'oxy' && g.f.ax.on) { const w = Math.abs(q[1]) <= o.tol ? [1, 0] : Math.abs(q[0]) <= o.tol ? [0, 1] : null; if (w) return done([b.free(0, 0, 0, undefined, true), b.free(w[0], w[1], 0, undefined, true)]); }
    }
    const p = pt(); if (s.part.includes(p)) return 'cho'; s.part.push(p); return s.part.length === 2 ? done(s.part) : 'cho';
  }
  if (k === 'T' || k === 'f') {
    if (!s.part.length && !near()) { const f = facesAt(g, q).find((x) => k === 'f' || x.r.length === 3); if (f) return done(f.r); }
    const p = pt(); if (s.part.includes(p)) return 'cho'; s.part.push(p); return s.part.length === 3 ? done(s.part) : 'cho';
  }
  // P: nhiều điểm
  if (BASE.has(t.id) && !s.part.length && !near()) { const f = facesAt(g, q)[0]; if (f) return done(f.r); }
  const p = pt(); if (p === s.part[0] && s.part.length >= 3) return done(s.part); if (p !== s.part[s.part.length - 1] && !(p === s.part[0] && s.part.length < 3)) s.part.push(p); return 'cho';
}
/** Enter: kết thúc dãy điểm */
export function endMany(t: Tool, s: Pick): string { const n = MIN3.has(t.id) ? 3 : 2; if (steps(t)[s.picks.length] !== 'P') return ''; if (s.part.length < n) return `Cần ít nhất ${n} điểm.`; s.picks.push(s.part); s.part = []; return 'xong'; }
/** nét cần làm nổi khi rê tới (cạnh, mặt, đối tượng) */
export function aim(g: Geo, t: Tool, s: Pick): { l: Pt[][]; ids: string[] } {
  const need = steps(t), l: Pt[][] = [], ids: string[] = [];
  s.picks.forEach((p, i) => { const k = need[i]; if (k === 'l' || (k === 'o' && p.length > 2)) l.push(p.slice(k === 'o' ? 1 : 0, k === 'o' ? 3 : 2).map((x) => paper(g, g.P(x)))); else if (k === 'T' || k === 'f') { const q = p.map((x) => paper(g, g.P(x))); l.push([...q, q[0]]); } else if ('coOgst'.includes(k)) ids.push(p[0]); });
  if (s.part.length > 1) l.push(s.part.map((x) => paper(g, g.P(x)))); return { l: l.filter((x) => x.every((p) => Number.isFinite(p[0]))), ids };
}

// ---- kéo ----
/** kéo một điểm tới `q`; `lift` = kéo theo chiều cao. Trả null nếu điểm này không kéo được. */
export function dragPoint(f0: Fig, g: Geo, id: string, q: Pt, o: Opt, lift = false): Fig | null {
  const x = g.o.get(id)!, D = DEF[x.v.d], p = x.r.map((i) => g.P(i)), d3 = is3d(f0), now = g.P(id); if (!D?.drag && x.v.d !== 'ma') return null;
  let t: V3; const foot2 = (a: V3, b: V3) => { const A = paper(g, a), B = paper(g, b), dx = B[0] - A[0], dy = B[1] - A[1]; return ((q[0] - A[0]) * dx + (q[1] - A[1]) * dy) / (dx * dx + dy * dy || 1); };
  if (!d3) t = x.v.d === 'td' || x.v.d === 'ma' || x.v.d === 'dich' ? lattice(g, model(g, q), o.tol, o.snap, id) : model(g, q);
  else if (x.v.d === 'chia') t = lerp(p[0], p[1], foot2(p[0], p[1])); else if (x.v.d === 'ss') { const e = vsub(p[2], p[1]), b = p[0].map((c, i) => c + e[i]) as V3; t = lerp(p[0], b, foot2(p[0], b)); }
  else if (x.v.d === 'bary') { const w = onFace(g, x.r, q); if (!w) return null; t = DEF.bary.ev(p, w, g, x)!; } else if (x.v.d === 'tren') t = onCircle3(g, x.r[0], q) ?? now;
  else if (lift || (x.v.d === 'dich' && !x.v.x && !x.v.y)) { const a = paper(g, now), u = g.uz[1] * f0.scale; if (Math.abs(u) < 0.05) return null; const z = now[2] + (q[1] - a[1]) / u; t = [now[0], now[1], o.snap && Math.abs(z - Math.round(z * 2) / 2) * f0.scale < o.tol ? Math.round(z * 2) / 2 : rd(z, 10)]; }
  else t = lattice(g, model(g, q, now[2]), o.tol, o.snap);
  const nv: Vals = x.v.d === 'ma' ? { x: t[0], y: t[1], z: t[2], s: undefined, d: 'td' } : D.drag!(t, p, x.v, g, x), v: Vals = { ...x.v }; for (const [k, y] of Object.entries(nv)) v[k] = typeof y === 'number' ? rd(y, 1000) : y;
  if (o.snap && x.v.d === 'chia' && !x.v.lock && Math.abs(v.k - 0.5) * far(paper(g, p[0]), paper(g, p[1])) < o.tol * 0.7) v.k = 0.5;
  return { ...f0, objs: f0.objs.map((y) => (y.id === id ? { ...y, v } : y)) };
}
/** dời cả đối tượng (dời các điểm tự do mà nó dựa vào) theo đoạn `a` → `b` trên giấy */
export function moveObjs(f0: Fig, g: Geo, ids: readonly string[], a: Pt, b: Pt, snap: boolean, lift = false): Fig {
  const d3 = is3d(f0), s = snap ? 10 : 100, d: V3 = lift && d3 ? [0, 0, rd((b[1] - a[1]) / (f0.scale * (g.uz[1] || 1)), s)] : (vsub(model(g, b), model(g, a)).map((x) => rd(x, s)) as V3), rt = new Set(ids.flatMap((i) => roots(f0, i))), own = new Set(ids);
  return { ...f0, objs: f0.objs.map((o) => { if (o.k === 'pt') return rt.has(o.id) ? { ...o, v: { ...o.v, ...(o.v.d === 'ma' ? { d: 'td', s: undefined } : {}), x: rd(o.v.x + d[0], 1000), y: rd(o.v.y + d[1], 1000), z: rd((o.v.z ?? 0) + d[2], 1000) } } : o; return own.has(o.id) && (o.v.x !== undefined || (o.k === 'cong' && !o.r.length)) ? { ...o, v: { ...o.v, x: rd((o.v.x ?? 0) + d[0], 1000), y: rd((o.v.y ?? 0) + d[1], 1000) } } : o; }) };
}
/** kéo tên điểm quanh điểm */
export function dragLabel(f0: Fig, g: Geo, id: string, q: Pt): Fig {
  const a = paper(g, g.P(id)), l = Math.hypot(q[0] - a[0], q[1] - a[1]) * 10, ang = ((Math.round(Math.atan2(q[1] - a[1], q[0] - a[0]) * 36 / Math.PI) * 5 + 540) % 360) - 180, xa = l < 4.6 ? undefined : Math.min(15, Math.round(l * 2) / 2);
  return { ...f0, objs: f0.objs.map((o) => (o.id === id ? { ...o, v: { ...o.v, g: ang, xa } } : o)) };
}
/** kéo vành: đổi bán kính gõ số của đường tròn, mặt cầu */
export const radiusAt = (g: Geo, id: string, q: Pt, snap: boolean): number | null => { const o = g.o.get(id); if (!o || !['circ', 'cau'].includes(o.k) || o.r.length > 1 || o.v.dt || (is3d(g.f) && o.k === 'circ')) return null; const c = paper(g, g.P(o.r[0])), r = far(c, q) / (g.f.scale * (is3d(g.f) ? 1 : g.f.ax.ux)); return Math.max(0.1, rd(r, snap ? 10 : 100)); };
/** bản sao đứng riêng, lệch một chút */
export function duplicate(f0: Fig, g: Geo, ids: readonly string[]): { f: Fig; ids: string[] } { const r = danVao(f0, chepRa(f0, g, ids), 0.5); return typeof r === 'string' ? { f: f0, ids: [...ids] } : r; }
/** nét vẽ tay đã nhận dạng → đối tượng; đầu nét và đỉnh bắt vào điểm / nét có sẵn */
export function drawNet(b: Builder, v: View, n: Net, o: Opt): string {
  const g0 = () => evalFig(b.f), at = (q: Pt) => place(b, spotAt(g0(), v, q, o));
  if (n.k === 'circ') { const s = spotAt(g0(), v, n.o, { ...o, tol: o.tol * 1.4 }); return b.add('circ', [place(b, s)], { r: Math.max(0.1, rd(n.r / (b.f.scale * (is3d(b.f) ? 1 : b.f.ax.ux)), 10)) }); }
  if (n.k === 'cong') { const g = g0(); return b.add('cong', [], { p: n.p.map((q) => model(g, q).slice(0, 2).map((x) => rd(x, 100))), x: 0, y: 0, ...(n.kin ? { kin: 1 } : {}) }); }
  const r: string[] = []; for (const q of n.p) { const p = at(q); if (!r.includes(p)) r.push(p); } if (r.length < 2) return ''; if (r.length === 2) return b.add('seg', r); return b.add(n.k === 'seg' ? 'seg' : n.k, r);
}
