// Các bảng mở từ thanh dọc bên trái khung vẽ: hình mẫu, đồ thị, miền và khối, phương trình, lượng giác, đồ vật, hệ trục.
import { useMemo, useState } from 'react';
import { codeOf, widenAxes } from '../../lib/vehinh/emit';
import { fnOf } from '../../lib/vehinh/expr';
import { BIEN_DOI, bienDoi, FORM, hamLg, HAM_MAU, phuongTrinh, PT_MAU } from '../../lib/vehinh/forms';
import { MAU_KHOI, MAU_PHANG, type Mau } from '../../lib/vehinh/mau';
import { readTikz } from '../../lib/vehinh/read';
import { Builder, is3d, newFig, type Axes, type Fig, type FigId, type Vals } from '../../lib/vehinh/scene';
import { thumb } from '../../lib/vehinh/svg';
import { VAT, VAT_GROUPS, vatCode } from '../../lib/vehinh/dovat';
import { IcX } from '../Icons';
import { bare, Bat, Chon, OChu, OMau, OSo, Truong } from './Nhap';

export type BangId = 'mau' | 'dothi' | 'mien' | 'pt' | 'lg' | 'dovat' | 'truc';
export const BANG_TEN: Record<BangId, string> = { mau: 'Hình mẫu', dothi: 'Đồ thị', mien: 'Miền, khối', pt: 'Phương trình', lg: 'Lượng giác', dovat: 'Đồ vật', truc: 'Hệ trục' };
interface P { fig: Fig; sel: readonly string[]; /** dựng thêm vào hình; trả chuỗi = lời nhắc, không thêm gì */ add(fn: (b: Builder, x: number, y: number) => string | void): boolean; set(f: Fig, key: string): void; /** vẽ sang trang Oxy (đồ thị lượng giác) */ addOxy(fn: (b: Builder) => string | void): void; onMsg(s: string): void }

const cache = new Map<string, string>();
const anhMau = (m: Mau, d3: boolean): string => { const k = `${d3 ? 3 : 2}${m.id}`; let s = cache.get(k); if (s === undefined) { const f = newFig(d3 ? 'kg' : 'phang'); m.make(new Builder(f), 0, 0); s = thumb(readTikz(codeOf(f).text).prims, 92, 70, `m${k}`); cache.set(k, s); } return s; };
const anhVat = (key: string): string => { let s = cache.get(`v${key}`); if (s === undefined) { s = thumb(readTikz(`\\begin{tikzpicture}\n${vatCode(key).join('\n')}\n\\end{tikzpicture}`).prims, 60, 54, `v${key}`); cache.set(`v${key}`, s); } return s; };

const GOI_Y: Record<Exclude<FigId, 'oxy'>, string[]> = { phang: ['tamgiac', 'tgvuong', 'tgduongcao', 'hinhvuong', 'ngoaitiep', 'duongtron'], kg: ['sabcd', 'sabc', 'lapphuong', 'lttgdeu', 'non', 'cau'], oxyz: ['hopcn', 'tudien', 'cau', 'matphang'] };
const HAM_GOI = [['Bậc ba', 'x^3-3x+1'], ['Trùng phương', 'x^4/2-2x^2+1'], ['Phân thức', '(2x-1)/(x-1)'], ['Bậc hai', 'x^2-2x-1'], ['Hàm sin', '2sin(x)']];
const anhHam = (f: string): string => { const k = `h${f}`; let s = cache.get(k); if (s === undefined) { const g = newFig('oxy'); g.ax = { ...g.ax, x: [-4, 4], y: [-4, 4], nums: false }; new Builder(g).add('ham', [], { f }, { w: 'very thick', c: 'blue' }); s = thumb(readTikz(codeOf(g).text).prims, 92, 70, k.replace(/\W/g, '')); cache.set(k, s); } return s; };
/** vài hình hay dùng để bắt đầu nhanh khi trang còn trắng */
export function GoiY({ kind, add }: { kind: FigId; add: P['add'] }) {
  const d3 = kind === 'kg' || kind === 'oxyz', l: [string, string, (b: Builder, x: number, y: number) => void][] = kind === 'oxy' ? HAM_GOI.map(([n, f]) => [n, anhHam(f), (b) => { b.add('ham', [], { f }, { w: 'thick', c: 'blue' }); }]) : GOI_Y[kind].map((i) => { const m = (d3 ? MAU_KHOI : MAU_PHANG).find((x) => x.id === i)!; return [m.n, anhMau(m, d3), (b, x, y) => m.make(b, x, y)]; });
  return <div className="vh-goi-y">{l.map(([n, a, f]) => <button key={n} type="button" onClick={() => add((b, x, y) => { f(b, x, y); })}><i dangerouslySetInnerHTML={{ __html: a }} /><span>{n}</span></button>)}</div>;
}
export function BangChon({ id, onClose, ...p }: P & { id: BangId; onClose(): void }) {
  return <section className={`vh-bang vh-bang-${id}`} aria-label={BANG_TEN[id]}><header><b>{id === 'mau' && is3d(p.fig) ? 'Khối mẫu' : BANG_TEN[id]}</b><button type="button" aria-label="Đóng bảng" title="Đóng (Esc)" onClick={onClose}><IcX size={15} /></button></header>
    <div className="vh-bang-than">{id === 'mau' ? <HinhMau {...p} /> : id === 'dothi' ? <DoThi {...p} /> : id === 'mien' ? <Mien {...p} /> : id === 'pt' ? <PhuongTrinh {...p} /> : id === 'lg' ? <LuongGiac {...p} /> : id === 'dovat' ? <DoVat {...p} /> : <HeTruc {...p} />}</div></section>;
}
function HinhMau({ fig, add }: P) {
  const d3 = is3d(fig), l = d3 ? MAU_KHOI : MAU_PHANG, gs = [...new Set(l.map((m) => m.g ?? ''))];
  return <>{gs.map((g) => <div key={g}>{g && <h4>{g}</h4>}<div className="vh-o-luoi">{l.filter((m) => (m.g ?? '') === g).map((m) => <button key={m.id} type="button" onClick={() => add((b, x, y) => { m.make(b, x, y); })}><i dangerouslySetInnerHTML={{ __html: anhMau(m, d3) }} /><span>{m.n}</span></button>)}</div></div>)}</>;
}
function DoThi({ fig, sel, add, set, onMsg }: P) {
  const [f, setF] = useState('x^3-3x+1'), [k, setK] = useState('1'); const cur = fig.objs.find((o) => sel.includes(o.id) && o.k === 'ham'), last = cur ?? [...fig.objs].reverse().find((o) => o.k === 'ham');
  const draw = (src: string) => add((b) => { const s = src.replace(/^\s*(y|f\(x\))\s*=/, '').trim(); if (/^x\s*=/.test(s)) { if (!Number.isFinite(Number(s.replace(/^x\s*=\s*/, '')))) return 'Sau x = phải là một số.'; } else try { fnOf(s); } catch (e) { return e instanceof Error ? e.message : 'Công thức chưa đúng.'; } b.add('ham', [], { f: s }, { w: 'thick', c: ['blue', 'red', 'green!50!black', 'red!60!black'][b.f.objs.filter((o) => o.k === 'ham').length % 4] }); });
  return <>
    <form className="vh-dong" onSubmit={(e) => { e.preventDefault(); draw(f); }}><b className="vh-y">y =</b><OChu v={f} on={setF} label="Công thức hàm số" ham auto /><button type="submit" className="btn btn-accent btn-sm">Vẽ</button></form>
    <h4>Mẫu có sẵn</h4><span className="vh-chips">{HAM_MAU.map(([n, s]) => <button key={n} type="button" className="vh-chip" onClick={() => { setF(s); draw(s); }}>{n}</button>)}</span>
    <h4>Biến đổi đồ thị</h4>{last && !/^\s*x\s*=/.test(last.v.f) ? <><p className="vh-ghi">Từ đồ thị y = {last.v.f}{cur ? '' : ' (đồ thị vẽ sau cùng; bấm chọn đồ thị khác để đổi)'}.</p><div className="vh-h"><span>k =</span><OSo label="Hệ số k" v={k} on={(x) => setK(String(x))} /></div>
      <span className="vh-chips">{BIEN_DOI.map(([id, n]) => <button key={id} type="button" className="vh-chip" onClick={() => { try { const s = bienDoi(last.v.f, id, k); add((b) => { b.add('ham', [], { f: s, tc: 0 }, { ...last.st, d: 'dashed', c: 'red' }); }); } catch (e) { onMsg(e instanceof Error ? e.message : 'Không biến đổi được đồ thị này.'); } }}>{n}</button>)}</span></> : <p className="vh-ghi">Vẽ một đồ thị trước, rồi chọn phép biến đổi.</p>}
    {cur && <><h4>Đồ thị đang chọn</h4>{FORM.ham.map((x) => <Truong key={x[0]} f={x} v={cur.v} on={(v, key) => set({ ...fig, objs: fig.objs.map((o) => (o.id === cur.id ? { ...o, v: { ...o.v, ...v } } : o)) }, `v${cur.id}${key}`)} />)}</>}
  </>;
}
const MIEN_MAU: [string, string][] = [['Tam giác', 'x+y<=4\nx>=0\ny>=0'], ['Hệ ba', 'x+y<=4\nx-2y<=2\nx>=0'], ['Nửa mặt phẳng', '2x-y<3'], ['Tứ giác', 'x+2y<=8\n2x+y<=8\nx>=0\ny>=0']];
function Mien({ add }: P) {
  const [t, setT] = useState<'bpt' | 'dtich' | 'khoitx'>('bpt'), [v, setV] = useState<Record<string, Vals>>({ bpt: { l: 'x+y<=4\nx-2y<=2\nx>=0', dinh: 1 }, dtich: { f: 'x^2-2x', g: 'x', S: 'S' }, khoitx: { t: 'Ox', f: 'sqrt(x)', a: '0', b: '4' } });
  return <><Chon label="Loại" v={t} opts={[['bpt', 'Miền nghiệm'], ['dtich', 'Diện tích'], ['khoitx', 'Khối tròn xoay']]} on={setT} />
    {t === 'bpt' && <span className="vh-chips">{MIEN_MAU.map(([n, l]) => <button key={n} type="button" className="vh-chip" onClick={() => setV({ ...v, bpt: { ...v.bpt, l } })}>{n}</button>)}</span>}
    {FORM[t].map((x) => <Truong key={x[0]} f={x} v={v[t]} on={(q) => setV({ ...v, [t]: { ...v[t], ...q } })} />)}
    <p className="vh-ghi">{t === 'bpt' ? 'Dấu < hoặc > thì bờ vẽ nét đứt. Có thể gõ ≤, ≥.' : t === 'dtich' ? 'Để trống hai cận thì lấy hoành độ giao điểm của hai đồ thị; để trống g(x) thì lấy trục Ox.' : 'Gõ g(x) để khoét lõi. Thiết diện: nhập một giá trị nằm giữa hai cận.'}</p>
    <button type="button" className="btn btn-accent btn-sm" onClick={() => add((b) => { const id = b.add(t, [], { ...v[t] }, t === 'bpt' ? { f: 'blue' } : { f: 'blue', fo: 0.6 }); if (t === 'dtich') for (const f of [v[t].f, v[t].g]) if (f && !b.f.objs.some((o) => o.k === 'ham' && o.v.f === f)) b.add('ham', [], { f, tc: 0 }, { w: 'thick' }); try { widenAxes(b.f, id); codeOf(b.f); } catch (e) { return e instanceof Error ? e.message : 'Dữ liệu nhập chưa đúng.'; } })}>Vẽ lên hình</button></>;
}
function PhuongTrinh({ fig, add }: P) {
  const l = PT_MAU[fig.kind === 'oxyz' ? 'oxyz' : 'oxy'], [i, setI] = useState(0), [s, setS] = useState<Record<number, string>>({}), cur = s[i] ?? l[i][2];
  return <><span className="vh-chips">{l.map(([, n], j) => <button key={n} type="button" className="vh-chip" aria-pressed={i === j} onClick={() => setI(j)}>{n}</button>)}</span>
    <form className="vh-cot" onSubmit={(e) => { e.preventDefault(); add((b) => { try { return phuongTrinh(b, l[i][0], cur); } catch (x) { return x instanceof Error ? x.message : 'Chưa đọc được phương trình này.'; } }); }}><OChu v={cur} on={(x) => setS({ ...s, [i]: x })} label={l[i][1]} ham /><p className="vh-ghi">Ví dụ: {l[i][2]}</p><button type="submit" className="btn btn-accent btn-sm">Vẽ {l[i][1].toLowerCase()}</button></form></>;
}
const GOC_MAU: [string, string][] = [['30°', '30'], ['45°', '45'], ['120°', '120'], ['210°', '210'], ['π/6', 'pi/6'], ['π/4', 'pi/4'], ['2π/3', '2pi/3'], ['−π/3', '-pi/3']];
function LuongGiac({ add, addOxy }: P) {
  const [t, setT] = useState<'tron' | 'dothi' | 'dao'>('tron'), [a, setA] = useState<Vals>({ g: '120', r: 2, sin: 1, cos: 1 }), [d, setD] = useState<Vals>({ h: 'sin', A: '2', w: '1', p: '0', k: '0', n: 2, gh: 1, goc: 0 }), [o, setO] = useState<Vals>({ dl: 'x', n: 2 });
  return <><Chon label="Loại" v={t} opts={[['tron', 'Đường tròn'], ['dothi', 'Đồ thị'], ['dao', 'Dao động']]} on={setT} />
    {t === 'tron' && <><span className="vh-chips">{GOC_MAU.map(([n, g]) => <button key={n} type="button" className="vh-chip" aria-pressed={a.g === g} onClick={() => setA({ ...a, g })}>{n}</button>)}</span>{FORM.dtlg.map((x) => <Truong key={x[0]} f={x} v={a} on={(q) => setA({ ...a, ...q })} />)}<button type="button" className="btn btn-accent btn-sm" onClick={() => add((b, x, y) => { b.add('dtlg', [], { ...a, x, y }); })}>Vẽ đường tròn lượng giác</button></>}
    {t === 'dothi' && <><Chon label="Hàm" v={d.h as string} opts={[['sin', 'sin'], ['cos', 'cos'], ['tan', 'tan'], ['cot', 'cot']]} on={(h) => setD({ ...d, h })} /><p className="vh-ghi">y = A·{d.h}(ωx + φ) + k</p>{([['A', 'A'], ['w', 'ω'], ['p', 'φ'], ['k', 'k']] as const).map(([k, n]) => <div key={k} className="vh-h"><span>{n} =</span><OChu v={String(d[k])} label={n} ham plain on={(x) => setD({ ...d, [k]: x })} /></div>)}
      <div className="vh-h"><span>Số chu kì</span><Chon label="Số chu kì" v={String(d.n)} opts={[['1', '1'], ['2', '2'], ['3', '3']]} on={(n) => setD({ ...d, n: Number(n) })} /></div><Bat v={!!d.gh} on={(x) => setD({ ...d, gh: x ? 1 : 0 })}>Kẻ hai đường giới hạn</Bat><Bat v={!!d.goc} on={(x) => setD({ ...d, goc: x ? 1 : 0 })}>Vẽ kèm y = {d.h} x</Bat>
      <button type="button" className="btn btn-accent btn-sm" onClick={() => addOxy((b) => doThiLg(b, d))}>Vẽ trên trang Oxy</button></>}
    {t === 'dao' && <>{FORM.ddong.map((x) => <Truong key={x[0]} f={x} v={o} on={(q) => setO({ ...o, ...q })} />)}<p className="vh-ghi">Để trống A và T thì hình ghi chữ A, T trên các vạch.</p><button type="button" className="btn btn-accent btn-sm" onClick={() => add((b, x, y) => { b.add('ddong', [], { ...o, x, y }); })}>Vẽ đồ thị dao động</button></>}</>;
}
/** đồ thị A·sin(ωx+φ)+k trên trang Oxy, trục hoành chia theo π */
export function doThiLg(b: Builder, d: Vals): string | void {
  const f = hamLg(d), h = fnOf(f), w = Math.abs(fnOf(String(d.w || '1'))(0)), A = Math.abs(fnOf(String(d.A || '1'))(0)), k = fnOf(String(d.k || '0'))(0), tan = d.h === 'tan' || d.h === 'cot'; if (!(w > 0) || !Number.isFinite(A + k) || !Number.isFinite(h(0.123))) return 'Các hệ số phải là số, ω khác 0.';
  const T = (tan ? Math.PI : 2 * Math.PI) / w, R = Math.min(6.5 * Math.PI, (T * Number(d.n)) / 2 + 0.3), H = tan ? 4 : A, q = Math.PI / 2, x: [number, number] = [-Math.ceil(R / q) * q, Math.ceil(R / q) * q].map((t) => Math.round(t * 1000) / 1000) as [number, number];
  b.f.ax = { ...b.f.ax, on: true, x, y: [Math.min(-1, Math.floor(k - H - 0.6)), Math.max(1, Math.ceil(k + H + 0.6))], tick: R > 7 ? 'pi' : 'pi/2', ux: Math.min(1, Math.max(0.3, 6 / x[1])) };
  if (d.goc && f !== `${d.h}(x)`) b.add('ham', [], { f: `${d.h}(x)`, tc: 0 }, { c: 'red', d: 'dashed' }); b.add('ham', [], { f }, { c: 'blue', w: 'thick' });
  if (d.gh && !tan) for (const y of [k + A, k - A]) b.add('seg', [b.free(x[0], y, 0, undefined, true), b.free(x[1], y, 0, undefined, true)], {}, { d: 'dashed' });
}
function DoVat({ add }: P) {
  const [q, setQ] = useState(''), [g, setG] = useState(''), l = useMemo(() => Object.entries(VAT).filter(([, v]) => (!g || v.g === g) && (!q.trim() || bare(`${v.n} ${v.g}`).includes(bare(q.trim())))), [q, g]);
  return <><input className="xl-in" type="search" placeholder={`Tìm trong ${Object.keys(VAT).length} đồ vật`} aria-label="Tìm đồ vật" value={q} onChange={(e) => setQ(e.target.value)} /><select className="xl-in" aria-label="Nhóm đồ vật" value={g} onChange={(e) => setG(e.target.value)}><option value="">Tất cả nhóm</option>{VAT_GROUPS.map((x) => <option key={x} value={x}>{x}</option>)}</select>
    {l.length ? <div className="vh-o-luoi nho">{l.map(([k, v]) => <button key={k} type="button" title={v.n} onClick={() => add((b, x, y) => { b.add('vat', [], { key: k, x, y, s: 1, q: 0 }); })}><i dangerouslySetInnerHTML={{ __html: anhVat(k) }} /><span>{v.n}</span></button>)}</div> : <p className="vh-ghi">Không có đồ vật nào khớp. Thử từ ngắn hơn.</p>}</>;
}
const VACH: [Axes['tick'], string][] = [['1', 'Số'], ['pi/4', 'π/4'], ['pi/2', 'π/2'], ['pi', 'π']];
function HeTruc({ fig, set }: P) {
  const a = fig.ax, d3 = is3d(fig), on = (p: Partial<Axes>, k: string) => set({ ...fig, ax: { ...a, ...p } }, `ax${k}`), ten = (i: 0 | 1 | 2) => (x: string) => on({ names: a.names.map((n, j) => (j === i ? x : n)) as Axes['names'] }, `n${i}`);
  const doan = (k: 'x' | 'y' | 'z', n: string) => <div className="vh-h" key={k}><span>{n}</span><OSo label={`${n} từ`} v={a[k][0]} max={d3 ? 0 : a[k][1] - 0.5} on={(x) => on({ [k]: [x, a[k][1]] }, `${k}0`)} /><i>đến</i><OSo label={`${n} đến`} v={a[k][1]} min={a[k][0] + 0.5} on={(x) => on({ [k]: [a[k][0], x] }, `${k}1`)} /></div>;
  return <><Bat v={a.on} on={(x) => on({ on: x }, 'on')}>Hiện hệ trục</Bat>{doan('x', 'Trục x')}{doan('y', 'Trục y')}{d3 && doan('z', 'Trục z')}
    {!d3 && <div className="vh-h"><span>1 đơn vị (cm)</span><OSo label="Đơn vị trục x (cm)" v={a.ux} min={0.05} max={10} on={(ux) => on({ ux }, 'ux')} /><OSo label="Đơn vị trục y (cm)" v={a.uy} min={0.05} max={10} on={(uy) => on({ uy }, 'uy')} /></div>}
    <div className="vh-hang"><Bat v={a.nums} on={(nums) => on({ nums }, 'nums')}>Ghi số</Bat><Bat v={a.grid} on={(grid) => on({ grid }, 'grid')}>{d3 ? 'Lưới trên (Oxy)' : 'Kẻ lưới'}</Bat></div>
    {!d3 && <div className="vh-h"><span>Vạch trục x</span><Chon label="Vạch trục x" v={a.tick} opts={VACH} on={(tick) => on({ tick }, 'tick')} /></div>}<div className="vh-h"><span>Bước chia</span><OSo label="Bước chia" v={a.step} min={0.1} max={100} on={(step) => on({ step }, 'step')} /></div>
    <div className="vh-h"><span>Tên trục</span><OChu v={a.names[0]} label="Tên trục hoành" plain on={ten(0)} /><OChu v={a.names[1]} label="Tên trục tung" plain on={ten(1)} />{d3 && <OChu v={a.names[2]} label="Tên trục cao" plain on={ten(2)} />}</div>
    <div className="vh-h"><span>Màu trục</span><OMau v={a.c} label="Màu trục" on={(c) => on({ c: c ?? 'black' }, 'c')} /></div><div className="vh-h"><span>Mũi tên</span><Chon label="Mũi tên của trục" v={a.tip} opts={[['stealth', 'Stealth'], ['latex', 'Latex']]} on={(tip) => on({ tip }, 'tip')} /></div></>;
}
