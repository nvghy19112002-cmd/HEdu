// Các ô nhập dùng chung của màn Vẽ hình: số (gõ được √3/2, 2pi/3), chữ có bàn phím công thức, bật/tắt, màu, kiểu nét, kiểu tô.
import { useEffect, useRef, useState } from 'react';
import { mixColor } from '../../lib/vehinh/read';
import { num, r3 } from '../../lib/vehinh/expr';
import { ON_BY_DEFAULT, type Field } from '../../lib/vehinh/forms';
import type { Style, Vals } from '../../lib/vehinh/scene';
import { IcPlus, IcX } from '../Icons';

/** bỏ dấu, chữ thường: để tìm */
export const bare = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
export function OSo({ v, on, label, min, max, w }: { v: number | string | undefined; on(x: number): void; label: string; min?: number; max?: number; w?: number }) {
  const show = v === undefined || v === '' ? '' : typeof v === 'number' ? String(r3(v, 4)) : v, [t, setT] = useState(show), foc = useRef(false); useEffect(() => { if (!foc.current) setT(show); }, [show]);
  const x = num(t), ok = Number.isFinite(x) && (min === undefined || x >= min) && (max === undefined || x <= max), step = (d: number) => { const y = Number(r3((Number.isFinite(x) ? x : 0) + d, 4)), z = Math.max(min ?? -Infinity, Math.min(max ?? Infinity, y)); setT(String(z)); on(z); };
  return <input className="xl-in vh-so" style={w ? { width: w } : undefined} aria-label={label} title={label} aria-invalid={!ok && t !== '' ? true : undefined} value={t} inputMode="text" onFocus={() => { foc.current = true; }} onBlur={() => { foc.current = false; setT(show); }}
    onChange={(e) => { setT(e.target.value); const y = num(e.target.value); if (Number.isFinite(y) && (min === undefined || y >= min) && (max === undefined || y <= max)) on(y); }} onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); step((e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 1 : 0.1)); } else if (e.key === 'Enter') e.currentTarget.blur(); }} />;
}

/** [chữ trên phím, LaTeX chèn vào ('|' = chỗ đặt con trỏ), chữ gõ cho công thức hàm số] */
const PHIM: [string, string, string][] = [['a⁄b', '\\frac{|}{}', '(|)/()'], ['√', '\\sqrt{|}', 'sqrt(|)'], ['∛', '\\sqrt[3]{|}', 'cbrt(|)'], ['x²', '^2', '^2'], ['xⁿ', '^{|}', '^(|)'], ['xₙ', '_{|}', ''], ['|x|', '|x|', 'abs(|)'], ['eˣ', 'e^{|}', 'e^(|)'], ['ln', '\\ln ', 'ln(|)'], ['log', '\\log_{|}', 'log_2(|)'], ['sin', '\\sin ', 'sin(|)'], ['cos', '\\cos ', 'cos(|)'], ['tan', '\\tan ', 'tan(|)'], ['π', '\\pi ', 'pi'], ['α', '\\alpha ', ''], ['β', '\\beta ', ''], ['φ', '\\varphi ', ''], ['°', '^\\circ ', ''], ['∞', '\\infty ', 'inf'], ['≤', '\\le ', '<='], ['≥', '\\ge ', '>='], ['≠', '\\ne ', ''], ['a⃗', '\\vec{|}', ''], ['AB⃗', '\\overrightarrow{|}', ''], ['Â', '\\widehat{|}', ''], ['△', '\\triangle ', '']];
/** ô chữ kèm nút √x mở bàn phím công thức; `ham` = ô công thức hàm số (chèn sqrt(…) thay vì \sqrt{…}); `lazy` = chỉ nhận khi rời ô hoặc Enter */
export function OChu({ v, on, label, ham, dai, ph, lazy, bad, plain, auto }: { v: string; on(x: string): void; label: string; ham?: boolean; dai?: boolean; ph?: string; lazy?: boolean; bad?: boolean; plain?: boolean; auto?: boolean }) {
  const [t, setT] = useState(v), [mo, setMo] = useState(false), ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null), foc = useRef(false); useEffect(() => { if (!foc.current || !lazy) setT(v); }, [v, lazy]);
  const put = (x: string) => { setT(x); if (!lazy) on(x); }, ins = (s: string) => { const el = ref.current!, a = el.selectionStart ?? t.length, b = el.selectionEnd ?? a, k = s.indexOf('|'), one = s === '|x|', mid = t.slice(a, b), txt = one || k < 0 ? s : s.slice(0, k) + mid + s.slice(k + 1), x = t.slice(0, a) + txt + t.slice(b), c = a + (one || k < 0 ? txt.length : mid ? txt.length : k); put(x); requestAnimationFrame(() => { el.focus(); el.setSelectionRange(c, c); }); };
  const pr = { ref, className: 'xl-in', 'aria-label': label, 'aria-invalid': bad || undefined, value: t, placeholder: ph, spellCheck: false, autoFocus: auto, onFocus: () => { foc.current = true; }, onBlur: () => { foc.current = false; if (lazy && t !== v) on(t); } };
  return <span className={`vh-ochu${mo ? ' mo' : ''}`}>{dai ? <textarea {...pr} rows={3} onChange={(e) => put(e.target.value)} /> : <input {...pr} onChange={(e) => put(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && lazy) e.currentTarget.blur(); }} />}
    {!plain && <button type="button" className="vh-can" aria-expanded={mo} title="Bàn phím công thức" aria-label={`Bàn phím công thức cho ${label}`} onMouseDown={(e) => e.preventDefault()} onClick={() => setMo(!mo)}>√x</button>}
    {mo && <span className="vh-phim" role="group" aria-label="Bàn phím công thức">{PHIM.filter((x) => !ham || x[2]).map(([n, a, b]) => <button key={n} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => ins(ham ? b : a)}>{n}</button>)}</span>}</span>;
}
export const Bat = ({ v, on, children, title }: { v: boolean; on(x: boolean): void; children: React.ReactNode; title?: string }) => <label className="vh-bat-tat" title={title}><input type="checkbox" checked={v} onChange={(e) => on(e.target.checked)} />{children}</label>;
export function Chon<T extends string>({ v, opts, on, label }: { v: T; opts: readonly (readonly [NoInfer<T>, React.ReactNode, string?])[]; on(x: NoInfer<T>): void; label: string }) { return <span className="seg vh-seg" role="group" aria-label={label}>{opts.map(([k, n, t]) => <button key={k} type="button" aria-pressed={k === v} title={t} aria-label={t} onClick={() => on(k)}>{n}</button>)}</span>; }

// ---- màu ----
export const MAU: [string, string][] = [['black', 'Đen'], ['red', 'Đỏ'], ['blue', 'Xanh dương'], ['green!50!black', 'Xanh lá'], ['red!60!black', 'Nâu đỏ']];
const KEY = 'hedu.vehinh.mau'; const NONE = new Map<string, string>();
const loadMau = (): string[] => { try { const x = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown; return Array.isArray(x) ? x.filter((c): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)).slice(0, 12) : []; } catch { return []; } };
let mine = loadMau(); const subs = new Set<() => void>(); const setMine = (l: string[]) => { mine = l; try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* đầy bộ nhớ: chỉ mất màu riêng */ } subs.forEach((f) => f()); };
export const cssMau = (c: string | undefined) => (c ? (c[0] === '#' ? c : mixColor(c, NONE) ?? '#000000') : '#000000');
export function OMau({ v, on, label, none }: { v: string | undefined; on(c: string | undefined): void; label: string; none?: boolean }) {
  const [, tick] = useState(0); useEffect(() => { const f = () => tick((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []); const cur = v ?? (none ? undefined : 'black'), list = [...MAU, ...mine.map((c) => [c, `Màu riêng ${c}`] as [string, string])]; if (cur && !list.some((x) => x[0] === cur)) list.push([cur, cur]);
  return <span className="vh-mau" role="group" aria-label={label}>{none && <button type="button" className="khong" aria-pressed={!cur} title="Không tô" aria-label="Không tô" onClick={() => on(undefined)} />}
    {list.map(([c, n]) => <button key={c} type="button" aria-pressed={cur === c} title={n} aria-label={n} style={{ '--m': cssMau(c) } as React.CSSProperties} onClick={() => on(c)} onContextMenu={(e) => { if (mine.includes(c)) { e.preventDefault(); setMine(mine.filter((x) => x !== c)); } }} />)}
    <label className="them" title="Thêm màu riêng"><IcPlus size={13} /><input type="color" aria-label="Thêm màu riêng" value={cssMau(cur).slice(0, 7)} onChange={(e) => { const c = e.target.value.toLowerCase(); on(c); }} onBlur={(e) => { const c = e.target.value.toLowerCase(); if (cur === c && !mine.includes(c)) setMine([...mine, c].slice(-12)); }} /></label>
    {cur && mine.includes(cur) && <button type="button" className="bo" title="Bỏ màu riêng này khỏi bảng" aria-label="Bỏ màu riêng này khỏi bảng" onClick={() => setMine(mine.filter((x) => x !== cur))}><IcX size={12} /></button>}</span>;
}
const Net = ({ w = 1.4, d }: { w?: number; d?: string }) => <svg width="26" height="12" aria-hidden="true"><path d="M2 6h22" stroke="currentColor" strokeWidth={w} strokeDasharray={d} strokeLinecap="round" /></svg>;
export const DO_DAM: [string, React.ReactNode, string][] = [['', <Net w={1} />, 'Mảnh'], ['thick', <Net w={1.8} />, 'Vừa'], ['very thick', <Net w={2.8} />, 'Đậm'], ['ultra thick', <Net w={4} />, 'Rất đậm']];
export const KIEU_NET: [string, React.ReactNode, string][] = [['', <Net />, 'Nét liền'], ['dashed', <Net d="4 3.5" />, 'Nét đứt'], ['dotted', <Net d="0.5 3.5" />, 'Nét chấm'], ['dash dot', <Net d="6 3 0.5 3" />, 'Gạch chấm'], ['loosely dashed', <Net d="4 7" />, 'Nét đứt thưa']];
export const KIEU_TO: [string, React.ReactNode, string][] = [['', 'Đặc', 'Tô đặc'], ['cheo', '///', 'Gạch chéo'], ['nguoc', '\\\\\\', 'Gạch chéo ngược'], ['caro', 'XX', 'Gạch ca rô'], ['cham', '∷', 'Chấm']];
/** nét và tô; `to` = loại có miền tô, `net` = có nét */
export function KieuNet({ st, on, net = true, to }: { st: Style; on(p: Style, key: string): void; net?: boolean; to?: boolean }) {
  const pal = DO_DAM.some(([k]) => k === (st.w ?? '')) ? (st.w ?? '') : '';
  return <>
    {net && <><div className="vh-h"><span>Màu nét</span><OMau v={st.c} label="Màu nét" on={(c) => on({ c: c === 'black' ? undefined : c }, 'c')} /></div>
      <div className="vh-h"><span>Độ đậm</span><Chon label="Độ đậm" v={pal} opts={DO_DAM} on={(w) => on({ w: w || undefined }, 'w')} /></div><div className="vh-h"><span>Kiểu nét</span><Chon label="Kiểu nét" v={KIEU_NET.some(([k]) => k === (st.d ?? '')) ? (st.d ?? '') : ''} opts={KIEU_NET} on={(d) => on({ d: d || undefined }, 'd')} /></div></>}
    {to && <><div className="vh-h"><span>Tô</span><OMau none v={st.f} label="Màu tô" on={(f) => on(f ? { f } : { f: undefined, fp: undefined, fo: undefined }, 'f')} /></div>
      {st.f && <><div className="vh-h"><span>Kiểu tô</span><Chon label="Kiểu tô" v={st.fp ?? ''} opts={KIEU_TO} on={(x) => on({ fp: x || undefined }, 'fp')} /></div><label className="vh-h"><span>Độ đục</span><input type="range" min={0.1} max={1} step={0.05} value={st.fo ?? 1} onChange={(e) => on({ fo: Number(e.target.value) >= 0.999 ? undefined : Number(e.target.value) }, 'fo')} /><small>{Math.round((st.fo ?? 1) * 100)}%</small></label></>}</>}
  </>;
}
/** một trường trong FORM */
export function Truong({ f: [k, n, t, opts], v, on }: { f: Field; v: Vals; on(p: Vals, key: string): void }) {
  const x = v[k] as unknown;
  if (t === 'c') { const cur = x === undefined ? ON_BY_DEFAULT.has(k) : !!x && x !== '0'; return <Bat v={cur} on={(y) => on({ [k]: y ? 1 : ON_BY_DEFAULT.has(k) ? 0 : undefined }, k)}>{n}</Bat>; }
  if (t === 's') return <div className="vh-h"><span>{n}</span>{(opts!.length <= 4 && opts!.every((o) => o[1].length < 13)) ? <Chon label={n} v={String(x ?? opts![0][0])} opts={opts!} on={(y) => on({ [k]: /^\d+$/.test(y) ? Number(y) : y }, k)} /> : <select className="xl-in" aria-label={n} value={String(x ?? opts![0][0])} onChange={(e) => on({ [k]: e.target.value }, k)}>{opts!.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select>}</div>;
  if (t === 'm') return <div className="vh-h"><span>{n}</span><OMau v={(x as string) ?? (k === 'cs' ? 'red' : 'blue')} label={n} on={(c) => on({ [k]: c }, k)} /></div>;
  if (t === 'n') return <label className="vh-h"><span>{n}</span><OSo v={x as number} label={n} on={(y) => on({ [k]: y }, k)} /></label>;
  return <div className={`vh-h${t === 'f' || t === 'a' ? ' doc' : ''}`}><span>{n}</span><OChu v={String(x ?? '')} label={n} ham={t === 'f' || t === 'a' || ['a', 'b', 'td', 'g', 'p', 'T'].includes(k)} dai={t === 'a'} on={(y) => on({ [k]: y || undefined }, k)} /></div>;
}
