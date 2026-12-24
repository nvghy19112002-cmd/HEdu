// Khung vẽ: tờ giấy có lưới 1 cm; hình trên giấy luôn vẽ từ mã TikZ nên giống hệt mã bên phải.
// Mọi phép tính (bắt điểm, bước công cụ, kéo) nằm ở lib/vehinh/pick.ts; ở đây chỉ nối chuột với các hàm đó.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AXES_ID, codeOf, type Line } from '../../lib/vehinh/emit';
import { aim, dragLabel, dragPoint, drawNet, endMany, giong, hitsAt, khoaHuong, model, moveObjs, noPick, paper, pointAt, posOf, press, radiusAt, spotAt, viewOf, type Pick } from '../../lib/vehinh/pick';
import { boundsOf, flatten, PT, readTikz, type Prim, type Pt } from '../../lib/vehinh/read';
import { Builder, clone, evalFig, is3d, removeObjs, type Fig, type Geo, type Vals } from '../../lib/vehinh/scene';
import { r3 } from '../../lib/vehinh/expr';
import { nhanNet } from '../../lib/vehinh/stroke';
import { svgBody } from '../../lib/vehinh/svg';
import { steps, type Tool } from '../../lib/vehinh/tools';
import { renderLatexText, renderMath } from '../../lib/render';

const so = (x: number) => r3(x, 2).toString().replace('.', ',');
const html = new Map<string, string>();
function texHtml(t: string): string { let h = html.get(t); if (h === undefined) { const m = /^\$([^$]*)\$$/.exec(t); h = m ? renderMath(m[1], false) : renderLatexText(t); if (html.size > 3000) html.clear(); html.set(t, h); } return h; }
export const K0 = 46; // px mỗi cm khi thu phóng 100%

/** chữ trên hình: HTML (KaTeX) đặt chồng lên nét vẽ */
function Chu({ prims, k, x, y, cls }: { prims: readonly Prim[]; k: number; x: number; y: number; cls?: string }) {
  return <>{prims.map((p, i) => { const t = p.text; if (!t) return null; return (
    <span key={i} className={`vh-chu${cls ? ` ${cls}` : ''}`} style={{ left: x + t.p[0] * k, top: y - t.p[1] * k, fontSize: t.pt * PT * k, color: cls ? undefined : t.c, padding: t.pad * PT * k, opacity: t.op, border: t.bs ? `1px solid ${t.bs}` : undefined, background: t.bf, borderRadius: t.round ? 6 : undefined, minWidth: t.w ? t.w * PT * k : undefined, transform: `${t.rot ? `rotate(${-t.rot}deg) ` : ''}translate(${-t.ax * 100}%, ${-t.ay * 100}%)` }} dangerouslySetInnerHTML={{ __html: texHtml(t.tex) }} />); })}</>;
}

export interface KhungHandle { finish(): void; cancel(): boolean; fit(): void; zoom(f: number): void; center(): Pt; /** chỗ của một đối tượng trên khung, tính bằng px */ cho(id: string): Pt | null; /** đối tượng nằm dưới bảng thuộc tính ở góc phải trên */ khuat(id: string): boolean }
interface Props {
  fig: Fig; geo: Geo; prims: readonly Prim[]; tags: readonly Line[]; pageKey: string;
  /** 'chon' | 'but' | 'tay' hoặc công cụ dựng hình */ mode: string; tool: Tool | null; vals: Vals;
  sel: readonly string[]; onSel(ids: string[]): void; snap: boolean; lift: boolean; locked: boolean; luoi: boolean;
  onLive(f: Fig | null): void; onCommit(f: Fig, sel?: string[]): void; onMsg(s: string): void; onAxes(): void;
  /** công cụ vẽ sang trang khác (trải hình, tách mặt phẳng) */ onSpecial(tool: Tool, picks: string[][]): void;
  onStep(text: string): void; /** bấm phải: chỗ bấm theo cửa sổ và các đối tượng nằm dưới, trên cùng đứng trước */ onMenu(x: number, y: number, ids: string[]): void; /** bấm đúp */ onEdit(id: string): void; empty: React.ReactNode; children?: React.ReactNode;
}
type Drag = { k: 'pan' | 'rot' | 'box' | 'pt' | 'lab' | 'obj' | 'rad' | 'but' | 'tay' | 'size' | 'turn' | 'axes'; q0: Pt; s0: Pt; f0: Fig; g0: Geo; id: string; moved: boolean; v0: { k: number; x: number; y: number }; pts: Pt[]; toggle?: boolean };

export const Khung = forwardRef<KhungHandle, Props>(function Khung(p, ref) {
  const host = useRef<HTMLDivElement>(null), [size, setSize] = useState<Pt>([0, 0]), [v, setV] = useState({ k: K0, x: 0, y: 0 }), views = useRef(new Map<string, { k: number; x: number; y: number }>());
  const [ghost, setGhost] = useState<{ prims: Prim[]; l: Pt[][]; ids: string[]; at?: Pt; n?: string } | null>(null), [hover, setHover] = useState<string | null>(null), [net, setNet] = useState<Pt[] | null>(null), [box, setBox] = useState<[Pt, Pt] | null>(null);
  const work = useRef<{ f: Fig; s: Pick } | null>(null), drag = useRef<Drag | null>(null), space = useRef(false), shift = useRef(false), cham = useRef(new Map<number, Pt>()), kep = useRef<{ d: number; m: Pt; v: { k: number; x: number; y: number } } | null>(null), doc = useRef<HTMLSpanElement>(null), [gl, setGl] = useState<[Pt, Pt][]>([]), raf = useRef(0), last = useRef<Pt>([0, 0]), P = useRef(p), vr = useRef(v); P.current = p; vr.current = v;
  const view = useMemo(() => viewOf(p.prims, p.tags), [p.prims, p.tags]);

  // ---- nhìn: cỡ khung, thu phóng, dời ----
  useLayoutEffect(() => { const el = host.current!; const ro = new ResizeObserver(() => setSize([el.clientWidth, el.clientHeight])); ro.observe(el); setSize([el.clientWidth, el.clientHeight]); return () => ro.disconnect(); }, []);
  const fitTo = useCallback((prims: readonly Prim[], w: number, h: number) => { const b = boundsOf(prims); if (!b) return { k: K0, x: w / 2, y: h * 0.6 }; const k = Math.max(6, Math.min(K0 * 1.6, (w - 110) / Math.max(1, b[2] - b[0]), (h - 90) / Math.max(1, b[3] - b[1]))); return { k, x: w / 2 - ((b[0] + b[2]) / 2) * k, y: h / 2 + ((b[1] + b[3]) / 2) * k }; }, []);
  /** khung đổi cỡ: giữ tâm; hình đang thấy trọn mà cỡ mới cắt mất thì thu cho vừa */
  const doi = useCallback((o: { k: number; x: number; y: number }, a: Pt, b: Pt) => { const n = { ...o, x: o.x + (b[0] - a[0]) / 2, y: o.y + (b[1] - a[1]) / 2 }, q = boundsOf(P.current.prims); if (!q) return n; const thay = (t: typeof o, w: Pt) => t.x + q[0] * t.k >= 0 && t.x + q[2] * t.k <= w[0] && t.y - q[3] * t.k >= 0 && t.y - q[1] * t.k <= w[1]; return thay(o, a) && !thay(n, b) ? fitTo(P.current.prims, b[0], b[1]) : n; }, [fitTo]);
  const ready = size[0] > 0, co = useRef<Pt>([0, 0]);
  useLayoutEffect(() => { const a = co.current; co.current = size; if (a[0] > 0 && size[0] > 0 && (a[0] !== size[0] || a[1] !== size[1])) { for (const [key, o] of views.current) if (key !== P.current.pageKey) views.current.set(key, { ...o, x: o.x + (size[0] - a[0]) / 2, y: o.y + (size[1] - a[1]) / 2 }); setV((o) => doi(o, a, size)); } }, [size, doi]);
  useLayoutEffect(() => { if (!ready) return; const old = views.current.get(p.pageKey); const n = old ?? fitTo(P.current.prims, size[0], size[1]); vr.current = n; setV(n); setGhost(null); setHover(null); work.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.pageKey, ready]);
  useEffect(() => { if (ready) views.current.set(p.pageKey, v); }, [v, p.pageKey, ready]);
  const zoomAt = useCallback((f: number, cx: number, cy: number) => setV((o) => { const k = Math.max(6, Math.min(400, o.k * f)), r = k / o.k; return { k, x: cx - (cx - o.x) * r, y: cy - (cy - o.y) * r }; }), []);
  useEffect(() => { const el = host.current!; const w = (e: WheelEvent) => { if ((e.target as HTMLElement).closest('.vh-noi')) return; e.preventDefault(); const r = el.getBoundingClientRect(); zoomAt(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.0016), e.clientX - r.left, e.clientY - r.top); }; el.addEventListener('wheel', w, { passive: false }); return () => el.removeEventListener('wheel', w); }, [zoomAt]);

  // ---- công cụ nhiều bước ----
  const stepText = useCallback(() => { const t = P.current.tool, w = work.current; if (!t) { P.current.onStep(''); return; } const n = steps(t), i = w?.s.picks.length ?? 0; P.current.onStep(n.length > 1 || n[0] === 'P' ? `${n[i] === 'P' ? `${w?.s.part.length ?? 0} điểm` : `Bước ${Math.min(i + 1, n.length)}/${n.length}`}` : ''); }, []);
  const cancel = useCallback(() => { const had = !!work.current; work.current = null; setGhost(null); setGl([]); P.current.onLive(null); stepText(); return had; }, [stepText]);
  const run = useCallback((w: { f: Fig; s: Pick }) => { // đủ bước: dựng hình
    const c = P.current, t = c.tool!, f = w.f, n0 = new Set(c.fig.objs.map((o) => o.id)); work.current = null; setGhost(null); setGl([]);
    if (t.id === 'traihinh' || t.id === 'tachmp') { c.onLive(null); c.onSpecial(t, w.s.picks); stepText(); return; }
    const before = new Set(f.objs.map((o) => o.id)); let m: string | void; try { m = t.make(new Builder(f), w.s.picks, c.vals); } catch (e) { m = e instanceof Error ? e.message : 'Không dựng được hình này.'; }
    if (m) { c.onLive(null); c.onMsg(m); stepText(); return; }
    const made = f.objs.filter((o) => !before.has(o.id)), main = made.filter((o) => o.k !== 'pt').pop() ?? made.pop() ?? f.objs.filter((o) => !n0.has(o.id)).pop(); c.onCommit(f, main ? [main.id] : []); stepText();
  }, [stepText]);
  /** điểm vừa đặt ở bước trước: mốc để khoá hướng (Shift) và đo độ dài */
  const neo = (w: { f: Fig; s: Pick } | null, g: Geo): Pt | null => { if (!w || is3d(w.f)) return null; const id = w.s.part[w.s.part.length - 1] ?? w.s.picks.flat().filter((i) => g.o.get(i)?.k === 'pt').pop(); return id ? paper(g, g.P(id)) : null; };
  const click = useCallback((q0: Pt) => {
    const c = P.current, t = c.tool; if (!t) return; const w = work.current ?? { f: clone(c.fig), s: noPick() }, g = evalFig(w.f), nq = shift.current ? neo(w, g) : null, q = nq ? khoaHuong(nq, q0, c.snap) : q0, code = codeOf(w.f, g), r = press(new Builder(w.f), t, w.s, g, viewOf(readTikz(code.text).prims, code.tags), q, { tol: 9 / vr.current.k, snap: c.snap && !nq });
    if (r === 'xong') { run(w); return; } if (r !== 'cho') { c.onMsg(r); return; } work.current = w; c.onLive({ ...w.f }); stepText();
  }, [run, stepText]);
  const preview = useCallback(() => {
    raf.current = 0; const c = P.current, t = c.tool, tol = 9 / vr.current.k; if (!t) return;
    const base = work.current?.f ?? c.fig, s: Pick = work.current ? { picks: work.current.s.picks.slice(), part: work.current.s.part.slice() } : noPick(), f = clone(base), g = evalFig(f), nq = neo(work.current, g), khoa = !!nq && shift.current, q = khoa ? khoaHuong(nq!, last.current, c.snap) : last.current, snap = c.snap && !khoa, code = codeOf(f, g), vw = viewOf(readTikz(code.text).prims, code.tags), need = steps(t)[s.picks.length];
    let r = ''; const b = new Builder(f); try { r = press(b, t, s, g, vw, q, { tol, snap }); } catch { r = ''; }
    const old = new Set(base.objs.map((o) => o.id)), eg = evalFig(f), a = aim(eg, t, s); let at: Pt | undefined, n: string | undefined;
    if ('phPlTf'.includes(need) && !(need !== 'p' && need !== 'h' && s.picks.length > (work.current?.s.picks.length ?? 0) && !work.current?.s.part.length)) { const sp = spotAt(g, vw, q, { tol, snap }); at = paper(g, posOf(g, sp)); n = 'id' in sp ? g.N(sp.id) : sp.n; setGl(snap && !('id' in sp) && !sp.n ? giong(g, sp.at) : []); } else setGl([]);
    if (doc.current && at && !is3d(f)) { const m = model(g, at), a0 = nq && model(g, nq), x = a0 ? m[0] - a0[0] : 0, y = a0 ? m[1] - a0[1] : 0; doc.current.textContent = `(${so(m[0])}; ${so(m[1])})${a0 && Math.hypot(x, y) > 1e-6 ? `  dài ${so(Math.hypot(x, y))}, ${so(Math.atan2(y, x) * 180 / Math.PI)}°` : ''}`; }
    if (r === 'xong' && t.id !== 'traihinh' && t.id !== 'tachmp') try { t.make(b, s.picks, c.vals); } catch { /* xem trước: bỏ qua */ }
    else if (need === 'P' && s.part.length > 1) b.add(t.id === 'gap' || t.id === 'netcong' || s.part.length < 3 ? 'gap' : 'poly', s.part);
    let prims: Prim[] = []; try { const e = codeOf(f), rd = readTikz(e.text).prims, o = viewOf(rd, e.tags); prims = rd.filter((x) => { const id = o.of(x); return id !== undefined && !old.has(id); }); } catch { prims = []; }
    setGhost({ prims, l: a.l, ids: a.ids, at, n });
  }, []);
  useEffect(() => { cancel(); setHover(null); }, [p.mode, p.tool, cancel]);
  const kind = p.fig.kind; useEffect(() => { stepText(); }, [kind, stepText]);

  const cho = (id: string): Pt | null => { const c = P.current, o = c.geo.o.get(id); if (!o) return null; const l = c.prims.filter((x) => view.of(x) === id), t = l.find((x) => x.text)?.text, b = boundsOf(l), q: Pt | null = t ? t.p : o.k === 'pt' ? paper(c.geo, c.geo.P(id)) : b && [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; return q && [vr.current.x + q[0] * vr.current.k, vr.current.y - q[1] * vr.current.k]; };
  useImperativeHandle(ref, () => ({
    finish: () => { const t = P.current.tool, w = work.current; if (!t || !w) return; const m = endMany(t, w.s); if (m === 'xong') run(w); else if (m) P.current.onMsg(m); }, cancel,
    fit: () => setV(fitTo(P.current.prims, size[0], size[1])), zoom: (f) => zoomAt(f, size[0] / 2, size[1] / 2), center: () => [(size[0] / 2 - vr.current.x) / vr.current.k, (vr.current.y - size[1] / 2) / vr.current.k],
    cho, khuat: (id) => { const q = cho(id); return !!q && q[0] > size[0] - 310 && q[1] < 350; },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [run, cancel, fitTo, zoomAt, size, view]);
  useEffect(() => { const typing = (e: KeyboardEvent) => (e.target as HTMLElement).closest?.('input, textarea, select, button, .cm-editor, [role="dialog"]'); const d = (e: KeyboardEvent) => { if (e.code === 'Space' && !typing(e)) { space.current = true; e.preventDefault(); } }, u = (e: KeyboardEvent) => { if (e.code === 'Space') space.current = false; }; window.addEventListener('keydown', d); window.addEventListener('keyup', u); return () => { window.removeEventListener('keydown', d); window.removeEventListener('keyup', u); }; }, []);

  // ---- chuột ----
  const at = (e: { clientX: number; clientY: number }): Pt => { const r = host.current!.getBoundingClientRect(), z = r.width / (host.current!.clientWidth || 1); return [(e.clientX - r.left) / z, (e.clientY - r.top) / z]; };
  const toQ = (s: Pt): Pt => [(s[0] - vr.current.x) / vr.current.k, (vr.current.y - s[1]) / vr.current.k];
  const selBox = useMemo(() => { if (p.sel.length !== 1) return null; const o = p.geo.o.get(p.sel[0]); if (!o || !['vat', 'chu'].includes(o.k)) return null; const b = boundsOf(p.prims.filter((x) => view.of(x) === o.id)); return b && { b, c: paper(p.geo, [o.v.x, o.v.y, o.v.z ?? 0]) }; }, [p.sel, p.geo, p.prims, view]);
  const erase = (q: Pt, d: Drag) => { const c = P.current, tol = 8 / vr.current.k, id = pointAt(c.geo, q, tol) ?? hitsAt(view, q, tol).find((h) => h.id !== AXES_ID && h.k !== 'chu')?.id; if (id) { d.moved = true; c.onLive(removeObjs(c.fig, [id])); } };
  const down = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('.vh-noi, .vh-goi-y')) return; if (e.pointerType === 'touch') { cham.current.set(e.pointerId, at(e)); const [a, b] = [...cham.current.values()]; if (b) { drag.current = null; setNet(null); setBox(null); setGl([]); if (!work.current) p.onLive(null); kep.current = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], v }; return; } }
    if (drag.current) return; const s = at(e), q = toQ(s), c = P.current, tol = 8 / v.k, d: Drag = { k: 'pan', q0: q, s0: s, f0: c.fig, g0: c.geo, id: '', moved: false, v0: v, pts: [q] };
    host.current!.focus({ preventScroll: true }); if (e.button === 1 || space.current || (e.button === 0 && c.locked)) { drag.current = d; host.current!.setPointerCapture(e.pointerId); e.preventDefault(); return; } if (e.button !== 0) return; e.preventDefault();
    if (c.tool) return; host.current!.setPointerCapture(e.pointerId); drag.current = d;
    if (c.mode === 'but') { d.k = 'but'; setNet([q]); return; } if (c.mode === 'tay') { d.k = 'tay'; erase(q, d); return; }
    if (selBox) { const [x0, y0, x1, y1] = selBox.b, near = (x: number, y: number) => Math.hypot(q[0] - x, q[1] - y) < 9 / v.k; if (near(x1, y0)) { d.k = 'size'; d.id = c.sel[0]; return; } if (near((x0 + x1) / 2, y1 + 18 / v.k)) { d.k = 'turn'; d.id = c.sel[0]; return; } }
    const H = hitsAt(view, q, tol), pt = pointAt(c.geo, q, tol), pick = (id: string, k: Drag['k']) => { d.k = k; d.id = id; if (e.shiftKey || e.ctrlKey) c.onSel(c.sel.includes(id) ? c.sel.filter((x) => x !== id) : [...c.sel, id]); else if (!c.sel.includes(id)) c.onSel([id]); else d.toggle = true; };
    const vis = pt && (c.geo.o.get(pt)?.v.ch !== 0 || c.geo.o.get(pt)?.v.te !== 0 || !H.length) ? pt : null; if (vis) { pick(vis, 'pt'); return; }
    const h = H[0]; if (h?.id === AXES_ID && !H.some((x) => x.id !== AXES_ID)) { d.k = 'axes'; return; } const t = H.find((x) => x.id !== AXES_ID);
    if (t) { if (t.k === 'chu' && c.geo.o.get(t.id)?.k === 'pt') { pick(t.id, 'lab'); return; } pick(t.id, t.k === 'net' && radiusAt(c.geo, t.id, q, c.snap) !== null ? 'rad' : 'obj'); return; }
    if (e.shiftKey) { d.k = 'box'; setBox([q, q]); } else d.k = is3d(c.fig) ? 'rot' : 'pan';
  };
  const move = (e: React.PointerEvent) => {
    const s = at(e), q = toQ(s), c = P.current, d = drag.current, u = kep.current; last.current = q; shift.current = e.shiftKey;
    if (cham.current.has(e.pointerId)) cham.current.set(e.pointerId, s); if (u) { const [a, b] = [...cham.current.values()]; if (b) { const k = Math.max(6, Math.min(400, (u.v.k * Math.hypot(a[0] - b[0], a[1] - b[1])) / u.d)), r = k / u.v.k; setV({ k, x: (a[0] + b[0]) / 2 - (u.m[0] - u.v.x) * r, y: (a[1] + b[1]) / 2 - (u.m[1] - u.v.y) * r }); } return; }
    if (doc.current && !c.tool) { const m = is3d(c.fig) ? null : model(c.geo, q); doc.current.textContent = m ? `(${so(m[0])}; ${so(m[1])})` : ''; }
    if (!d) { if (c.tool) { if (!raf.current) raf.current = requestAnimationFrame(preview); } else if (c.mode !== 'but' && !c.locked) { const tol = 8 / v.k, id = pointAt(c.geo, q, tol) ?? hitsAt(view, q, tol)[0]?.id ?? null; if (id !== hover) setHover(id); } return; }
    if (!d.moved && Math.hypot(s[0] - d.s0[0], s[1] - d.s0[1]) < 3) return; d.moved = true; const o = { tol: 9 / v.k, snap: c.snap }, lift = c.lift || e.shiftKey, set = (id: string, x: Vals) => c.onLive({ ...d.f0, objs: d.f0.objs.map((y) => (y.id === id ? { ...y, v: { ...y.v, ...x } } : y)) });
    if (d.k === 'pan') { setV({ k: d.v0.k, x: d.v0.x + s[0] - d.s0[0], y: d.v0.y + s[1] - d.s0[1] }); return; }
    if (d.k === 'rot') { const w = d.f0.view, a = w.sgk ? 20 : w.a, b = w.sgk ? 18 : w.b; c.onLive({ ...d.f0, view: { sgk: false, a: Math.round((a - (s[0] - d.s0[0]) * 0.45 + 540) % 360 - 180), b: Math.max(-90, Math.min(90, Math.round(b + (s[1] - d.s0[1]) * 0.4))) } }); return; }
    if (d.k === 'box') { setBox([d.q0, q]); return; } if (d.k === 'but') { d.pts.push(q); setNet(d.pts.slice()); return; } if (d.k === 'tay') { erase(q, d); return; }
    if (d.k === 'pt') { const f = dragPoint(d.f0, d.g0, d.id, q, o, lift); if (f) { c.onLive(f); if (!is3d(f)) { const e1 = evalFig(f), m = e1.P(d.id); setGl(c.snap ? giong(e1, m, d.id) : []); if (doc.current) doc.current.textContent = `${e1.N(d.id)} (${so(m[0])}; ${so(m[1])})`; } } return; } if (d.k === 'lab') { c.onLive(dragLabel(d.f0, d.g0, d.id, q)); return; }
    if (d.k === 'rad') { const r = radiusAt(d.g0, d.id, q, c.snap); if (r) set(d.id, { r }); return; }
    if (d.k === 'size' || d.k === 'turn') { const x = d.g0.o.get(d.id)!, m = paper(d.g0, [x.v.x, x.v.y, x.v.z ?? 0]); if (d.k === 'size') set(d.id, { s: Math.max(0.1, Math.min(20, Math.round((x.v.s ?? 1) * 100 * Math.hypot(q[0] - m[0], q[1] - m[1]) / (Math.hypot(d.q0[0] - m[0], d.q0[1] - m[1]) || 1)) / 100)) }); else { const a = Math.atan2(q[1] - m[1], q[0] - m[0]) * 180 / Math.PI - 90; set(d.id, { q: ((Math.round(a / (c.snap ? 15 : 1)) * (c.snap ? 15 : 1) + 540) % 360) - 180 }); } return; }
    if (d.k === 'obj') c.onLive(moveObjs(d.f0, d.g0, c.sel.includes(d.id) ? c.sel : [d.id], d.q0, q, c.snap, lift));
  };
  const up = (e: React.PointerEvent) => {
    if (cham.current.delete(e.pointerId) && kep.current) { if (!cham.current.size) kep.current = null; return; } const d = drag.current, c = P.current, q = toQ(at(e)); drag.current = null; shift.current = e.shiftKey; if (d) setGl([]);
    if (!d) { if (c.tool && e.button === 0 && !(e.target as HTMLElement).closest('.vh-noi, .vh-goi-y')) click(q); return; }
    if (d.k === 'axes') { if (!d.moved) c.onAxes(); return; }
    if (d.k === 'but') { setNet(null); const n = nhanNet(d.pts, 14 / v.k); if (!n) return; const f = clone(c.fig), id = drawNet(new Builder(f), view, n, { tol: 14 / v.k, snap: c.snap }); if (id) c.onCommit(f, [id]); return; }
    if (d.k === 'box') { setBox(null); const [x0, x1] = [d.q0[0], q[0]].sort((a, b) => a - b), [y0, y1] = [d.q0[1], q[1]].sort((a, b) => a - b), ids = new Set<string>(); for (const x of p.prims) { const id = view.of(x); if (id && id !== AXES_ID && x.path) { const l = flatten(x.path, 6).flat(); if (l.length && l.every((t) => t[0] >= x0 && t[0] <= x1 && t[1] >= y0 && t[1] <= y1)) ids.add(id); } } c.onSel([...ids]); return; }
    if (!d.moved) { if (d.k === 'pan' || d.k === 'rot') c.onSel([]); else if (d.toggle && c.sel.length > 1) c.onSel([d.id]); c.onLive(null); return; } if (d.k !== 'pan') { c.onCommit(c.fig, d.k === 'tay' ? [] : undefined); if (d.k === 'pt' && c.fig === d.f0) c.onMsg('Điểm này được dựng từ hình khác nên không kéo riêng được. Hãy kéo các điểm gốc.'); }
  };

  /** các đối tượng dưới con trỏ: điểm trước, rồi nét, chữ, miền tô */
  const duoi = (q: Pt): string[] => { const tol = 8 / v.k, i = pointAt(p.geo, q, tol); return [...new Set([...(i ? [i] : []), ...hitsAt(view, q, tol).map((h) => h.id)])].filter((x) => x !== AXES_ID); };
  const phai = (e: React.MouseEvent) => { if ((e.target as HTMLElement).closest('.vh-noi')) return; e.preventDefault(); if (p.locked || drag.current) return; if (e.button === 2) p.onMenu(e.clientX, e.clientY, duoi(toQ(at(e)))); else { const r = host.current!.getBoundingClientRect(); p.onMenu(r.left + r.width / 2, r.top + r.height / 3, [...p.sel]); } };
  const dup = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('.vh-noi, .vh-goi-y') || p.locked) return; const w = work.current;
    if (p.tool) { if (w && steps(p.tool)[w.s.picks.length] === 'P' && endMany(p.tool, w.s) === 'xong') run(w); } else if (p.mode === 'chon') { const [id] = duoi(toQ(at(e))); if (id) p.onEdit(id); }
  };

  // ---- vẽ ----
  const body = useMemo(() => svgBody(p.prims, v.k, 'vh', 0.8), [p.prims, v.k]);
  const hl = (ids: readonly string[], cls: string) => { const s = new Set(ids); const l = p.prims.filter((x) => { const id = view.of(x); return x.path && id !== undefined && s.has(id) && id !== AXES_ID; }).map((x) => ({ ...x, stroke: 'currentColor', fill: undefined, pat: undefined, grad: undefined, so: undefined, a0: undefined, a1: undefined, dash: undefined, sw: 0.1 }) as Prim); return l.length ? <g className={cls} transform={`translate(${v.x} ${v.y})`} dangerouslySetInnerHTML={{ __html: svgBody(l, v.k, cls, 5) }} /> : null; };
  const X = (q: Pt) => v.x + q[0] * v.k, Y = (q: Pt) => v.y - q[1] * v.k, line = (l: Pt[]) => l.map((q) => `${X(q).toFixed(1)},${Y(q).toFixed(1)}`).join(' ');
  const g = v.k * (v.k < 14 ? 5 : 1), gp = useMemo(() => (ghost?.prims.length ? svgBody(ghost.prims.map((x) => ({ ...x, stroke: x.stroke && 'currentColor', fill: x.fill && 'currentColor', fo: x.fill ? Math.min(0.3, x.fo ?? 0.3) : undefined, grad: undefined })), v.k, 'vhg', 1.4) : ''), [ghost, v.k]);
  return (
    <div ref={host} className={`vh-giay vh-m-${p.locked ? 'khoa' : p.tool ? 'dung' : p.mode}${hover ? ' tro' : ''}`} tabIndex={0} role="application" aria-label="Khung vẽ hình" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => { if (!drag.current) { setHover(null); setGhost(null); setGl([]); if (doc.current) doc.current.textContent = ''; } }} onDoubleClick={dup} onContextMenu={phai}>
      <svg className="vh-svg" width={size[0]} height={size[1]} strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
        <defs><pattern id="vh-luoi" width={g} height={g} patternUnits="userSpaceOnUse" x={v.x % g} y={v.y % g}><path d={`M${g} 0H0V${g}`} fill="none" className="vh-o" /></pattern></defs>
        {p.luoi && <rect width="100%" height="100%" fill="url(#vh-luoi)" />}
        {hover && !p.sel.includes(hover) && hl([hover], 'vh-hl-re')}{p.sel.length > 0 && hl(p.sel, 'vh-hl-chon')}{ghost && ghost.ids.length > 0 && hl(ghost.ids, 'vh-hl-re')}
        {gl.map((l, i) => <polyline key={`g${i}`} className="vh-giong" points={line(l)} />)}{ghost?.l.map((l, i) => <polyline key={i} className="vh-noi-bat" points={line(l)} />)}
        <g transform={`translate(${v.x} ${v.y})`} dangerouslySetInnerHTML={{ __html: body }} />
        {gp && <g className="vh-ma" transform={`translate(${v.x} ${v.y})`} dangerouslySetInnerHTML={{ __html: gp }} />}
        {p.sel.map((id) => { const o = p.geo.o.get(id), q = o?.k === 'pt' ? p.geo.P(id) : null; return q && Number.isFinite(q[0]) ? <circle key={id} className="vh-pt-chon" cx={X(paper(p.geo, q))} cy={Y(paper(p.geo, q))} r={7} /> : null; })}
        {hover && p.geo.o.get(hover)?.k === 'pt' && Number.isFinite(p.geo.P(hover)[0]) && <circle className="vh-pt-re" cx={X(paper(p.geo, p.geo.P(hover)))} cy={Y(paper(p.geo, p.geo.P(hover)))} r={6} />}
        {ghost?.at && Number.isFinite(ghost.at[0]) && <circle className={`vh-bat${ghost.n ? ' on' : ''}`} cx={X(ghost.at)} cy={Y(ghost.at)} r={ghost.n ? 7 : 3.5} />}
        {net && <polyline className="vh-net" points={line(net)} />}{box && <polygon className="vh-hop" points={line([box[0], [box[1][0], box[0][1]], box[1], [box[0][0], box[1][1]]])} />}
        {selBox && <g className="vh-tay-nam"><polygon points={line([[selBox.b[0], selBox.b[1]], [selBox.b[2], selBox.b[1]], [selBox.b[2], selBox.b[3]], [selBox.b[0], selBox.b[3]]])} /><circle cx={X([selBox.b[2], 0])} cy={Y([0, selBox.b[1]])} r={5.5} /><path d={`M${X([(selBox.b[0] + selBox.b[2]) / 2, 0])} ${Y([0, selBox.b[3]])}v-18`} /><circle cx={X([(selBox.b[0] + selBox.b[2]) / 2, 0])} cy={Y([0, selBox.b[3]]) - 18} r={5.5} /></g>}
      </svg>
      <div className="vh-lop-chu" aria-hidden="true"><Chu prims={p.prims} k={v.k} x={v.x} y={v.y} />{ghost && <Chu prims={ghost.prims} k={v.k} x={v.x} y={v.y} cls="mo" />}{ghost?.at && ghost.n && <span className="vh-bat-ten" style={{ left: X(ghost.at) + 12, top: Y(ghost.at) + 10 }}>{ghost.n}</span>}</div>
      {p.empty && <div className={`vh-trong${p.fig.ax.on ? ' duoi' : ''}`}>{p.empty}</div>}
      <div className="vh-noi vh-zoom"><span ref={doc} className="vh-toado" /><button type="button" title="Thu nhỏ (−)" aria-label="Thu nhỏ" onClick={() => zoomAt(1 / 1.25, size[0] / 2, size[1] / 2)}>−</button><button type="button" title="Về cỡ thật 100%" onClick={() => zoomAt(K0 / v.k, size[0] / 2, size[1] / 2)}>{Math.round((v.k / K0) * 100)}%</button><button type="button" title="Phóng to (+)" aria-label="Phóng to" onClick={() => zoomAt(1.25, size[0] / 2, size[1] / 2)}>+</button><button type="button" title="Vừa khung (0)" aria-label="Vừa khung" onClick={() => setV(fitTo(p.prims, size[0], size[1]))}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /></svg></button></div>
      {p.children}
    </div>
  );
});

/** tờ xem trước không sửa bằng chuột (bảng biến thiên, biểu đồ, cây) */
export function To({ prims, tags, sel, onPick }: { prims: readonly Prim[]; tags: readonly Line[]; sel?: string | null; onPick?(id: string | null): void }) {
  const host = useRef<HTMLDivElement>(null), [s, setS] = useState<Pt>([0, 0]); useLayoutEffect(() => { const el = host.current!, ro = new ResizeObserver(() => setS([el.clientWidth, el.clientHeight])); ro.observe(el); return () => ro.disconnect(); }, []);
  const b = boundsOf(prims) ?? [0, 0, 4, 2], k = Math.max(5, Math.min(K0 * 1.35, (s[0] - 40) / Math.max(1, b[2] - b[0]), (s[1] - 30) / Math.max(1, b[3] - b[1]))), x = s[0] / 2 - ((b[0] + b[2]) / 2) * k, y = s[1] / 2 + ((b[1] + b[3]) / 2) * k, view = useMemo(() => viewOf(prims, tags), [prims, tags]);
  const hot = sel ? prims.filter((p) => p.path && view.of(p) === sel).map((p) => ({ ...p, stroke: 'currentColor', fill: undefined, pat: undefined, grad: undefined, sw: 0.1, dash: undefined, a0: undefined, a1: undefined }) as Prim) : [];
  return <div ref={host} className={`vh-giay vh-to${onPick ? ' vh-to-chon' : ''}`} onClick={onPick && ((e) => { const r = host.current!.getBoundingClientRect(), z = r.width / (s[0] || 1), q: Pt = [((e.clientX - r.left) / z - x) / k, (y - (e.clientY - r.top) / z) / k]; onPick(hitsAt(view, q, 6 / k).find((h) => h.id)?.id ?? null); })}>
    {s[0] > 0 && <><svg className="vh-svg" width={s[0]} height={s[1]} strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><g transform={`translate(${x} ${y})`}>{hot.length > 0 && <g className="vh-hl-chon" dangerouslySetInnerHTML={{ __html: svgBody(hot, k, 'toh', 5) }} />}<g dangerouslySetInnerHTML={{ __html: svgBody(prims, k, 'to', 0.8) }} /></g></svg><div className="vh-lop-chu"><Chu prims={prims} k={k} x={x} y={y} /></div></>}
  </div>;
}
