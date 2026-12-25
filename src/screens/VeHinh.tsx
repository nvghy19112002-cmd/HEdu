// Màn Vẽ hình: vẽ hình toán bên trái, mã TikZ bên phải; sửa bên nào bên kia đổi theo. Lõi hình học và bộ sinh mã ở lib/vehinh.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../app-context';
import { ask } from '../components/Ask';
import { KhoPicker, KhoSaveDialog, type KhoPicked } from '../components/KhoDialogs';
import { TikzFigure } from '../components/TikzFigure';
import { BANG_TEN, BangChon, GoiY, type BangId } from '../components/vehinh/BangChon';
import { DanhSach } from '../components/vehinh/DanhSach';
import { HinhCuaToi } from '../components/vehinh/HinhCuaToi';
import { Khung, To, type KhungHandle } from '../components/vehinh/Khung';
import { Ma } from '../components/vehinh/Ma';
import { choNut, Menu, type ChoMenu, type Muc } from '../components/vehinh/Menu';
import { bare, Bat, OChu, OSo } from '../components/vehinh/Nhap';
import { docPhim, luuPhim, PhimTat } from '../components/vehinh/PhimTat';
import { suaDuoc, SuaNhanh } from '../components/vehinh/SuaNhanh';
import { ThuocTinh } from '../components/vehinh/ThuocTinh';
import { BangBbt, BangBd, BangCay } from '../components/vehinh/TrangBang';
import { anhJpg, anhPng, anhSvg, luuAnh, luuPdf, taiVe } from '../components/vehinh/xuat';
import { chooseProjectFolder } from '../lib/examlib';
import { isDesktop } from '../lib/platform';
import { saveTextFile } from '../lib/savefile';
import { asTikzErr, isTikzReady } from '../lib/tikz';
import { newDoc, newPage, isFig, khoiTikz, moMa, pageCode, readDoc, slug, TRANG, trangTrang, writeDoc, type Doc, type Trang, type Trangs } from '../lib/vehinh/doc';
import { applyCode, refreshMa } from '../lib/vehinh/edit';
import { AXES_ID, codeOf, fullDoc, needs } from '../lib/vehinh/emit';
import { titleOf } from '../lib/vehinh/forms';
import { iconSvg } from '../lib/vehinh/icons';
import { catHinh, hinhMoi, moHinh, xoaHinh } from '../lib/vehinh/kho';
import { duplicate, model, moveObjs } from '../lib/vehinh/pick';
import { boundsOf, readTikz } from '../lib/vehinh/read';
import { Builder, clone, evalFig, is3d, removeObjs, type Fig, type FigId, type Style, type Vals } from '../lib/vehinh/scene';
import { anHien, chepRa, danVao, maKep, suaO, thuTu, type Kep } from '../lib/vehinh/sua';
import { flatten, GROUPS, PAGE_KEY, toolOf, TOOLS, unfold, type Tool } from '../lib/vehinh/tools';
import { Down } from '../components/BankDrop';

interface His { u: unknown[]; r: unknown[]; key: string; t: number }
interface Giu { id: string; doc: Doc; his: Partial<Record<Trang, His>> }
/** hình đang mở và lịch sử hoàn tác, giữ khi chuyển sang màn khác rồi quay lại */
let giu: Giu | null = null;
const mo = (): Giu => (giu ??= { ...moHinh(localStorage), his: {} });
/** phần đã chép bằng Ctrl C: dùng được giữa các trang và các hình */
let kep: { k: Kep; ma: string; lan: number; o: string } | null = null, kieu: Style | null = null;
/** cách nhìn, nhớ cho lần sau */
interface Nhin { luoi: boolean; snap: boolean; rong: number | null; thu: boolean }
const NHIN_KEY = 'hedu.vehinh.nhin', docNhin = (): Nhin => { const d: Nhin = { luoi: true, snap: true, rong: null, thu: false }; try { const x = JSON.parse(localStorage.getItem(NHIN_KEY) ?? '{}') as Partial<Nhin> | null; return { luoi: x?.luoi !== false, snap: x?.snap !== false, rong: typeof x?.rong === 'number' ? x.rong : null, thu: x?.thu === true }; } catch { return d; } };
/** mở ngay trên ô soạn câu, bàn nháp hoặc Kho hình: vẽ xong đưa mã về, không đụng tới hình của màn chính */
export interface Nhung { /** mã đang có; bỏ trống = vẽ hình mới */ ma?: string; /** chữ trên nút hoàn thành */ nut: string; onXong(ma: string): void; onThoi(): void }
const NEN: Record<FigId, BangId[]> = { phang: ['mau', 'lg', 'dovat'], oxy: ['dothi', 'mien', 'pt', 'truc', 'lg', 'mau', 'dovat'], kg: ['mau', 'dovat'], oxyz: ['pt', 'mau', 'truc', 'dovat'] };
const NHIN: [string, string, Fig['view']][] = [['Chuẩn', 'Góc nhìn chuẩn', { a: 20, b: 18, sgk: false }], ['Trước', 'Nhìn từ phía trước', { a: 0, b: 0, sgk: false }], ['Trên', 'Nhìn từ trên xuống', { a: 0, b: 90, sgk: false }], ['Cạnh', 'Nhìn từ bên cạnh', { a: 90, b: 0, sgk: false }], ['Kiểu SGK', 'Hình chiếu xiên như sách giáo khoa', { a: 20, b: 18, sgk: true }]];
const Ic = ({ d }: { d: string }) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const Hinh = ({ id, kind }: { id: string; kind: FigId }) => <i className="vh-ic" dangerouslySetInnerHTML={{ __html: iconSvg(id, kind) }} />;
/** nửa trang phẳng nào cũng có thì vẽ biểu tượng phẳng cho dễ nhận; chỉ công cụ riêng của không gian mới vẽ khối */
const kieuIc = (t: Tool, k: FigId): FigId => (is3dK(k) && t.on.includes('p') ? 'phang' : k), is3dK = (k: FigId) => k === 'kg' || k === 'oxyz';
/** bề rộng thật của tên công cụ, để cột vừa chữ và không cắt tên nào */
let but: CanvasRenderingContext2D | null = null; const rongChu = (t: string) => { but ??= document.createElement('canvas').getContext('2d'); if (!but) return t.length * 7.3; but.font = `12.5px ${getComputedStyle(document.body).fontFamily}`; return but.measureText(t).width; };
const khoi = (t: string) => /\\begin\{tikzpicture\}[\s\S]*\\end\{tikzpicture\}/.exec(t)?.[0];

export const VeHinhScreen = () => <Man />;
/** lớp phủ kín cửa sổ, đứng trên hộp thoại đang mở; phím bấm ở đây không lọt xuống màn bên dưới */
export function VeHinhChen(p: Nhung) {
  const [o, setO] = useState<HTMLElement | null>(null);
  useEffect(() => { const d = document.createElement('div'), cu = document.activeElement as HTMLElement | null, chan = (e: Event) => e.stopPropagation(); d.className = 'vh-phu'; document.body.append(d); for (const k of ['keydown', 'mousedown', 'pointerdown', 'click']) d.addEventListener(k, chan); setO(d); return () => { d.remove(); cu?.focus?.(); }; }, []);
  return o && createPortal(<Man nhung={p} goc={o} />, o);
}
const nhungGiu = (n: Nhung): Giu => { let doc = newDoc(); try { if (n.ma?.trim()) doc = moMa(n.ma); } catch { /* mã lạ: bắt đầu trang trắng */ } return { id: '', doc, his: {} }; };

function Man({ nhung, goc }: { nhung?: Nhung; goc?: HTMLElement }) {
  const { toast } = useApp(), [, tick] = useState(0), [g] = useState(() => (nhung ? nhungGiu(nhung) : mo())), doc = g.doc, trang = doc.trang, k = isFig(trang) ? trang : null;
  const [live, setLive] = useState<Fig | null>(null), [sel, setSel] = useState<string[]>([]), [mode, setMode] = useState('chon'), [nhom, setNhom] = useState(''), [vals, setVals] = useState<Record<string, Vals>>({}), [bang, setBang] = useState<BangId | null>(null), [tt, setTt] = useState(true);
  const [nhin, setNhin0] = useState(docNhin), snap = nhin.snap, setNhin = (p: Partial<Nhin>) => setNhin0((o) => { const n = { ...o, ...p }; try { localStorage.setItem(NHIN_KEY, JSON.stringify(n)); } catch { /* chỉ mất cách nhìn */ } return n; }), [menu, setMenu] = useState<{ at: ChoMenu; items: Muc[]; label: string } | null>(null), [nhanh, setNhanh] = useState<{ id: string; at: [number, number] } | null>(null), [trai, setTrai] = useState(false), [hinhs, setHinhs] = useState(false), [tim, setTim] = useState('');
  const [lift, setLift] = useState(false), [edit, setEdit] = useState<string | null>(null), [tab, setTab] = useState<'ma' | 'in' | 'ds'>('ma'), [full, setFull] = useState(false), [phim, setPhim] = useState(docPhim), [hop, setHop] = useState<'phim' | 'kholuu' | 'kholay' | null>(null), [ban, setBan] = useState(''), [buoc, setBuoc] = useState(''), [phan, setPhan] = useState<string | null>(null);
  const kh = useRef<KhungHandle>(null), man = useRef<HTMLDivElement>(null), oTim = useRef<HTMLInputElement>(null), tep = useRef<HTMLInputElement>(null), tool = k ? toolOf(mode) ?? null : null;

  // ---- tài liệu, hoàn tác, tự lưu ----
  const save = useRef(0), day = useRef(false), cat = useCallback(() => { window.clearTimeout(save.current); if (nhung) return; try { catHinh(localStorage, g.id, g.doc); day.current = false; } catch { if (!day.current) toast('Chỗ tự giữ hình trên máy đã đầy. Hãy xoá bớt trong Hình của tôi, hoặc lưu hình ra tệp.'); day.current = true; } }, // eslint-disable-next-line react-hooks/exhaustive-deps
    [g, toast]);
  const changed = useCallback(() => { tick((n) => n + 1); window.clearTimeout(save.current); save.current = window.setTimeout(cat, 400); }, [cat]);
  useEffect(() => { window.addEventListener('beforeunload', cat); return () => { window.removeEventListener('beforeunload', cat); cat(); }; }, [cat]);
  /** sang hình khác: cất hình đang mở rồi mới đổi */
  const doiHinh = (id: string, d: Doc, giuCu = true) => { kh.current?.cancel(); if (giuCu) cat(); setLive(null); setEdit(null); setSel([]); setPhan(null); setBang(null); setMode('chon'); setHinhs(false); g.id = id; g.doc = d; g.his = {}; changed(); requestAnimationFrame(() => kh.current?.fit()); };
  const put = useCallback((p: Trang, v: Trangs[Trang], key = '') => { const h = (g.his[p] ??= { u: [], r: [], key: '', t: 0 }), now = Date.now(); if (!(key && key === h.key && now - h.t < 1500)) { h.u.push(g.doc.t[p]); if (h.u.length > 200) h.u.shift(); } h.r = []; h.key = key; h.t = now; g.doc = { ...g.doc, t: { ...g.doc.t, [p]: v } as Trangs }; changed(); }, [g, changed]);
  const fig0 = k ? doc.t[k] : null, commit = useCallback((f: Fig, ids?: string[], key = '') => { const t = g.doc.trang; setLive(null); if (isFig(t)) put(t, f, key); if (ids) { setSel(ids); setTt(true); } }, [g, put]);
  const di = (dir: 'u' | 'r') => { kh.current?.cancel(); setEdit(null); setLive(null); const h = g.his[trang]; const v = h?.[dir].pop(); if (!h || v === undefined) return; h[dir === 'u' ? 'r' : 'u'].push(doc.t[trang]); h.key = ''; g.doc = { ...doc, t: { ...doc.t, [trang]: v } }; changed(); };
  const goTo = (t: Trang) => { if (t === g.doc.trang) return; kh.current?.cancel(); setLive(null); setEdit(null); setSel([]); setPhan(null); setBang(null); setMode('chon'); setNhanh(null); if (!isFig(t)) setTab((x) => (x === 'ds' ? 'ma' : x)); g.doc = { ...g.doc, trang: t }; changed(); };

  // ---- hình đang hiện và mã của nó ----
  const fig = k ? live ?? fig0 : null, geo = useMemo(() => fig && evalFig(fig), [fig]), v = doc.t[trang];
  const code = useMemo(() => { try { return { ...(fig && geo ? codeOf(fig, geo) : pageCode(g.doc.t, trang)), loi: '' }; } catch (e) { return { text: '\\begin{tikzpicture}\n\\end{tikzpicture}', tags: [], loi: e instanceof Error ? e.message : 'Chưa sinh được mã.' }; } // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fig, geo, trang, v]);
  const body = edit === null ? code.text : full ? khoi(edit) ?? edit : edit, read = useMemo(() => readTikz(body), [body]), tags = edit === null ? code.tags : [];
  const shown = edit ?? (full ? fullDoc(code.text) : code.text), off = full ? shown.slice(0, Math.max(0, shown.indexOf('\\begin{tikzpicture}'))).split('\n').length - 1 : 0;
  const chon = sel.filter((i) => geo?.o.has(i)), chonKey = k ? chon.join() : phan ?? '';
  const on = useMemo(() => { const s = new Set<number>(), ids = new Set(chonKey ? chonKey.split(',') : []); let n = off; for (const t of tags) { const c = t.s.split('\n').length; if (ids.size && t.ids.some((i) => ids.has(i))) for (let i = 0; i < c; i++) s.add(n + i); n += c; } return s; }, [chonKey, tags, off]), bad = useMemo(() => new Set(read.errs.map((e) => e.ln + off)), [read, off]);
  const xongMa = () => { if (edit === null) return; const t = full ? khoi(edit) : edit; setEdit(null); if (t === undefined) { toast('Không thấy khối tikzpicture trong mã nên giữ hình cũ.'); return; } if (t.trim() === code.text.trim()) return;
    if (k && fig0) { try { let f = applyCode(fig0, code.tags, t); f = refreshMa(f, codeOf(f).text); commit(f); } catch { toast('Chưa hiểu được đoạn mã vừa sửa nên giữ hình cũ.'); } } else if (!isFig(trang)) put(trang, { ...doc.t[trang], ma: t } as Trangs[Trang]); };

  // ---- thao tác trên hình ----
  const chonCu = useCallback((id: string) => { setNhanh(null); setMode(id); setSel([]); setBuoc(''); const t = toolOf(id); if (t) setNhom(t.g); }, []);
  const add = (fn: (b: Builder, x: number, y: number) => string | void, from?: BangId): boolean => {
    if (!fig0) return false; kh.current?.cancel(); const f = clone(fig0), old = new Set(f.objs.map((o) => o.id)), eg = evalFig(f), b = f.objs.length ? boundsOf(readTikz(codeOf(f).text).prims) : null, ben = from === 'mau' || (from === 'lg' && k === 'phang'), c = !b ? null : ben ? model(eg, [b[2] + (from === 'mau' ? 2.2 : 3.4), (b[1] + b[3]) / 2]) : model(eg, kh.current?.center() ?? [0, 0]), at = (x: number) => Math.round(x * 2) / 2;
    if (c && from === 'dovat') while (f.objs.some((o) => o.k === 'vat' && Math.hypot(o.v.x - at(c[0]), o.v.y - at(c[1])) < 1)) c[0] += 2; // không chèn chồng lên đồ vật cũ
    const m = fn(new Builder(f), c ? at(c[0]) : 0, c ? at(c[1]) : 0); if (m) { toast(m); return false; } try { codeOf(f); } catch (e) { toast(e instanceof Error ? e.message : 'Dữ liệu nhập chưa đúng.'); return false; }
    const moi = f.objs.filter((o) => !old.has(o.id)), main = moi.filter((o) => o.k !== 'pt').pop(); setMode('chon'); commit(f, from === 'mau' ? [] : main ? [main.id] : []); if (ben || !b) requestAnimationFrame(() => kh.current?.fit()); return true;
  };
  const xoa = () => { if (fig0 && chon.length) { commit(removeObjs(fig0, chon), []); } }, nhanDoi = () => { if (fig0 && chon.length) { const r = duplicate(fig0, evalFig(fig0), chon); commit(r.f, r.ids); } };
  const special = (t: Tool, picks: string[][]) => { if (!fig0) return; const f = newPage('phang'), b = new Builder(f); let m: string | void; try { m = t.id === 'traihinh' ? unfold(b, fig0, picks[0][0]) : flatten(b, fig0, picks[0]); } catch { m = 'Không trải được hình này.'; } if (m) { toast(m); return; } const co = g.doc.t.phang.objs.length > 0; put('phang', f); goTo('phang'); requestAnimationFrame(() => kh.current?.fit()); toast(co ? 'Đã vẽ sang trang Hình phẳng, thay hình cũ ở đó. Bấm Hoàn tác nếu cần lấy lại hình cũ.' : 'Đã vẽ sang trang Hình phẳng.'); };
  const vua = () => requestAnimationFrame(() => kh.current?.fit()), an = (ids: string[], giau: boolean) => { if (!fig0 || !ids.length) return; commit(anHien(fig0, ids, giau), giau ? sel.filter((i) => !ids.includes(i)) : undefined); if (giau && tab !== 'ds') toast(`Đã ẩn ${ids.length > 1 ? `${ids.length} đối tượng` : 'đối tượng'}. Hiện lại ở thẻ Đối tượng.`); };
  const thu2 = (len: boolean) => { if (fig0 && chon.length) commit(thuTu(fig0, chon, len)); };
  // ---- chép, cắt, dán ----
  const chepNhom = (): string | null => { if (!fig0 || !geo || !chon.length) return null; const x = chepRa(fig0, evalFig(fig0), chon), ma = maKep(fig0, x); kep = { k: x, ma, lan: 0, o: `${g.id}${k}` }; return ma; };
  const dan = (t?: string) => {
    const m = t && t.trim() !== kep?.ma.trim() ? khoiTikz(t) : undefined; if (m) { danMa(m); return; } if (!kep) { toast('Chưa chép gì. Chọn hình rồi bấm Ctrl C, hoặc chép một khối tikzpicture.'); return; }
    if (!k || !fig0) { toast('Hãy sang một trang hình rồi dán.'); return; } const o = `${g.id}${k}`, cung = kep.o === o; if (!cung) { kep.o = o; kep.lan = 0; } else kep.lan++; const r = danVao(fig0, kep.k, kep.lan * 0.5); if (typeof r === 'string') { toast(r); return; } setMode('chon'); commit(r.f, r.ids);
  };
  /** mã TikZ từ ngoài: trang trắng thì mở nguyên hình, đang có hình thì thêm vào */
  const danMa = (ma: string) => {
    try { const d = moMa(ma, trang), t = d.trang, moi = d.t[t], cu = g.doc.t[t]; let ids: string[] = [], v2: Trangs[Trang] = moi;
      if (isFig(t) && (cu as Fig).objs.length) { const x = moi as Fig, r = danVao(cu as Fig, chepRa(x, evalFig(x), x.objs.map((y) => y.id)), 0); if (typeof r === 'string') { toast(r); return; } v2 = r.f; ids = r.ids; }
      if (t !== trang) { toast(`Đã mở ở trang ${TRANG.find(([x]) => x === t)![1]}.`); goTo(t); } put(t, v2); setLive(null); setMode('chon'); setSel(ids); vua();
    } catch { toast('Chưa đọc được đoạn mã vừa dán.'); }
  };
  const chepRaNgoai = (cat2: boolean) => { const t = chepNhom(); if (t === null) return; navigator.clipboard?.writeText(t).catch(() => undefined); if (cat2) xoa(); }, danMenu = () => { void (navigator.clipboard?.readText?.() ?? Promise.resolve('')).then((t) => dan(t), () => dan()); };
  const suaNhanh = (id: string) => { const o = fig0?.objs.find((x) => x.id === id); if (!suaDuoc(o)) return; if (mode !== 'chon') setMode('chon'); setSel([id]); const at = kh.current?.cho(id); if (at) setNhanh({ id, at }); };
  const moMenu = (at: ChoMenu, ids: string[]) => {
    if (!fig0 || !k) return; const c = ids.length ? (chon.includes(ids[0]) ? chon : [ids[0]]) : [], mot = c.length === 1 ? fig0.objs.find((o) => o.id === c[0]) : undefined, giau = fig0.objs.filter((o) => o.v.giau).map((o) => o.id), khac = ids.filter((i) => !c.includes(i)).slice(0, 5); if (c !== chon) { setSel(c); setTt(true); } setNhanh(null);
    const lam2 = (fn: (l: string[]) => void) => () => fn(c), net = c.some((i) => fig0.objs.find((o) => o.id === i)?.k !== 'pt'), dang = mot && !!mot.v.giau;
    setMenu({ at, label: c.length ? 'Lệnh của hình' : 'Lệnh của tờ giấy', items: c.length ? [
      ...(suaDuoc(mot) ? [{ n: mot!.k === 'pt' ? 'Đổi tên' : mot!.k === 'ham' ? 'Sửa công thức' : 'Sửa nhãn, chữ', k: 'F2', on: () => suaNhanh(mot!.id) }, null] : []),
      { n: 'Cắt', k: 'Ctrl X', on: () => lenh.current.cat() }, { n: 'Chép', k: 'Ctrl C', on: () => lenh.current.chep() }, { n: 'Dán', k: 'Ctrl V', on: danMenu }, { n: 'Nhân đôi', k: 'Ctrl D', on: () => lenh.current.doi() }, null,
      ...(net ? [{ n: 'Lên trên cùng', k: ']', on: () => lenh.current.len(true) }, { n: 'Xuống dưới cùng', k: '[', on: () => lenh.current.len(false) }, { n: 'Chép kiểu nét, màu', on: () => { kieu = fig0.objs.find((o) => c.includes(o.id) && o.k !== 'pt')?.st ?? null; } }, { n: 'Dán kiểu nét, màu', tat: !kieu, on: lam2((l) => commit({ ...fig0, objs: fig0.objs.map((o) => (o.k !== 'pt' && l.includes(o.id) ? { ...o, st: { ...kieu } } : o)) })) }, null] : []),
      ...khac.map((i) => ({ n: `Chọn ${titleOf(fig0, fig0.objs.find((o) => o.id === i)!)}`, on: () => { setSel([i]); setTt(true); } })), ...(khac.length ? [null] : []),
      { n: dang ? 'Hiện lại' : 'Ẩn', on: lam2((l) => an(l, !dang)) }, { n: 'Xoá', k: 'Delete', nguy: true, on: () => lenh.current.xoa() }] : [
      { n: 'Dán', k: 'Ctrl V', on: danMenu }, { n: 'Chọn tất cả', k: 'Ctrl A', tat: !fig0.objs.length, on: chonHet }, ...(giau.length ? [{ n: `Hiện lại ${giau.length} đối tượng đang ẩn`, on: () => an(giau, false) }] : []), null,
      { n: 'Vừa khung', k: '0', on: () => kh.current?.fit() }, { n: 'Lưới ô vuông', dau: nhin.luoi, on: () => setNhin({ luoi: !nhin.luoi }) }, { n: 'Bắt điểm', dau: snap, on: () => setNhin({ snap: !snap }) }, null, { n: 'Xoá trắng trang này', nguy: true, tat: !fig0.objs.length, on: trangMoi }] });
  };
  const chonHet = () => { if (!fig0) return; setMode('chon'); setSel(fig0.objs.filter((o) => !o.v.giau && (o.k !== 'pt' || o.v.ch !== 0 || o.v.te !== 0)).map((o) => o.id)); setTt(true); }, trangMoi = () => { kh.current?.cancel(); setSel([]); put(trang, newPage(trang)); };
  /** lệnh chạy sau khi menu đã đổi phần chọn */
  const lenh = useRef({ cat: () => {}, chep: () => {}, doi: () => {}, xoa: () => {}, len: (_: boolean) => {} }); lenh.current = { cat: () => chepRaNgoai(true), chep: () => chepRaNgoai(false), doi: nhanDoi, xoa, len: thu2 };
  const setTool = (t: Tool, p: Vals) => setVals((o) => ({ ...o, [t.id]: { ...o[t.id], ...p } })), valOf = (t: Tool): Vals => ({ ...Object.fromEntries((t.ask ?? []).map((a) => [a.k, a.d])), ...vals[t.id] });

  // ---- phím tắt ----
  const kb = useRef<(e: KeyboardEvent) => void>(() => undefined);
  const coHop = () => !!hop || !!document.querySelector('.cfm, .ccmd') || !!(nhung ? man.current : document)?.querySelector('.qm, [aria-modal="true"]');
  kb.current = (e) => {
    const el = e.target as HTMLElement, c = e.ctrlKey || e.metaKey, key = e.key.toLowerCase(); if (coHop()) return; if (c && key === 's') { e.preventDefault(); if (nhung) xongNhung(); else void luu(); return; }
    if (el.closest?.('input:not([type="checkbox"]):not([type="range"]), textarea, select, .cm-editor')) { if (e.key === 'Escape') el.blur(); return; }
    if (c && !e.altKey) { if (key === 'z') { e.preventDefault(); di(e.shiftKey ? 'r' : 'u'); } else if (key === 'y') { e.preventDefault(); di('r'); } else if (key === 'd' && k) { e.preventDefault(); nhanDoi(); } else if (key === 'a' && k && fig0) { e.preventDefault(); chonHet(); } return; }
    if (e.key === 'Escape') { if (hinhs) { setHinhs(false); return; } if (kh.current?.cancel()) return; if (mode !== 'chon') setMode('chon'); else if (bang) setBang(null); else setSel([]); return; }
    if (!k || e.altKey) return; if (e.key === 'Enter' && tool) { e.preventDefault(); kh.current?.finish(); return; } if ((e.key === 'Delete' || e.key === 'Backspace') && chon.length) { e.preventDefault(); xoa(); return; }
    const a = ({ arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, 1], arrowdown: [0, -1] } as Record<string, [number, number]>)[key]; if (a && chon.length && fig0 && !el.closest?.('[role="tablist"], .seg')) { e.preventDefault(); const s = e.shiftKey ? 1 : 0.1; commit(moveObjs(fig0, evalFig(fig0), chon, [0, 0], [a[0] * s, a[1] * s], true), undefined, `nudge${chon.join()}`); return; }
    if (e.key === 'F2' && chon.length === 1) { e.preventDefault(); suaNhanh(chon[0]); return; } if ((e.key === ']' || e.key === '[') && chon.length) { e.preventDefault(); thu2(e.key === ']'); return; } if (e.key === '/') { e.preventDefault(); oTim.current?.focus(); return; } if (e.key === '0' && !Object.values(phim).includes('0')) { kh.current?.fit(); return; }
    if (e.key === '+' || e.key === '=') { kh.current?.zoom(1.25); return; } if (e.key === '-') { kh.current?.zoom(0.8); return; }
    const id = Object.entries(phim).find(([, x]) => x === e.key.toUpperCase())?.[0]; if (!id) return; const t = toolOf(id); if (t && !t.on.includes(PAGE_KEY[k])) { toast(`${t.n} không dùng ở trang này.`); return; } e.preventDefault(); chonCu(id);
  };
  useEffect(() => {
    const f = (e: KeyboardEvent) => kb.current(e); if (!goc) { window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }
    // lớp phủ: nghe tại gốc của nó; khi không ô nào giữ con trỏ thì phím rơi vào body, kéo về đây để màn bên dưới không nhận nhầm
    const lac = (e: KeyboardEvent) => { if (e.target === document.body && !document.querySelector('.cfm')) { e.stopPropagation(); man.current?.focus(); f(e); } };
    goc.addEventListener('keydown', f); window.addEventListener('keydown', lac, true); man.current?.focus(); return () => { goc.removeEventListener('keydown', f); window.removeEventListener('keydown', lac, true); };
  }, [goc]);
  const clip = useRef<(e: ClipboardEvent) => void>(() => undefined);
  clip.current = (e) => {
    const el = e.target as HTMLElement; if (coHop() || e.defaultPrevented || el.closest?.('input, textarea, select, .cm-editor, [contenteditable="true"]') || (nhung && el !== document.body && !man.current?.contains(el))) return;
    if (e.type === 'paste') { const t = e.clipboardData?.getData('text/plain') ?? ''; if (!t.trim() && !kep) return; e.preventDefault(); dan(t); return; }
    if (!k || !chon.length || getSelection()?.toString()) return; const t = chepNhom(); if (t === null) return; e.preventDefault(); e.clipboardData?.setData('text/plain', t); if (e.type === 'cut') xoa(); else toast(`Đã chép ${chon.length > 1 ? `${chon.length} đối tượng` : 'đối tượng'}. Dán vào hình khác, hoặc dán ra ngoài thành mã TikZ.`);
  };
  useEffect(() => { const f = (e: ClipboardEvent) => clip.current(e), l = ['copy', 'cut', 'paste'] as const; l.forEach((t) => document.addEventListener(t, f)); return () => l.forEach((t) => document.removeEventListener(t, f)); }, []);
  /** mã lúc mới mở: chưa sửa gì thì trả lại nguyên văn mã cũ, không viết lại theo kiểu của HEdu */
  const [maDau] = useState(shown), daSua = () => shown !== maDau || Object.values(g.his).some((h) => h?.u.length);
  useEffect(() => { if (nhung?.ma?.trim() && trangTrang(g.doc)) toast('Không đọc được mã của hình này nên mở trang trắng. Bấm Thôi để giữ hình cũ.'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const xongNhung = () => { if (nhung!.ma?.trim() && !daSua()) { nhung!.onThoi(); return; } const ma = khoi(shown) ?? code.text; if (!read.prims.length) { toast('Hình còn trắng, chưa có gì để đưa vào.'); return; } nhung!.onXong(ma); }, thoiNhung = async () => { if (!daSua() || (await ask({ title: 'Bỏ hình đang vẽ?', text: 'Những gì vừa vẽ ở đây sẽ mất.', ok: 'Bỏ hình', cancel: 'Vẽ tiếp', danger: true }))) nhung!.onThoi(); };

  // ---- tệp, ảnh ----
  const base = slug(doc.ten), lam = async (n: string, f: () => Promise<string | void>) => { setBan(n); try { const m = await f(); if (m) toast(m); } catch (e) { const x = asTikzErr(e); toast(x.message || 'Không xuất được. Mở thẻ Bản in LaTeX để xem lỗi.'); } finally { setBan(''); } };
  const bao = (r: Awaited<ReturnType<typeof saveTextFile>>) => (r.kind === 'saved' ? `Đã lưu ${r.path}` : r.kind === 'downloaded' ? 'Đã tải tệp về.' : r.kind === 'error' ? `Không lưu được: ${r.message}` : undefined), ghi = (name: string, text: string) => saveTextFile(name, text, () => taiVe(name, new Blob([text], { type: 'text/plain' })));
  const luu = () => lam('luu', async () => { const r = await ghi(`${base}.hinh`, writeDoc(g.doc)); return bao(r); });
  const moTep = async (f: File) => { if (f.size > 20_000_000) { toast('Tệp quá lớn, không phải tệp hình.'); return; } const s = await f.text();
    try { let d: Doc; if (/\.(tex|tikz|txt)$/i.test(f.name)) { const t = khoiTikz(s); if (!t) { toast('Tệp này không có khối tikzpicture.'); return; } d = moMa(t, trang); d.ten = f.name.replace(/\.\w+$/, ''); } else d = readDoc(s);
      if (nhung && !trangTrang(g.doc) && !(await ask({ title: 'Mở tệp khác?', text: 'Hình đang vẽ ở đây sẽ được thay bằng hình trong tệp vừa chọn.', ok: 'Mở tệp', cancel: 'Ở lại' }))) return; doiHinh(nhung ? '' : hinhMoi().id, d); toast(`Đã mở ${f.name}.`); } catch (e) { toast(e instanceof Error ? e.message : 'Không mở được tệp này.'); } };
  const tam = (x: boolean) => (x ? ' Đây là ảnh tạm vì máy chưa có TeX Live.' : ''), anh = (kieu: 'chep' | 'png' | 'jpg' | 'svg') => lam(kieu, async () => {
    if (kieu === 'chep') { let t = false; const p = anhSvg(code.text).then((a) => { t = a.tam; return anhPng(a.svg); }), w = navigator.clipboard.write([new ClipboardItem({ 'image/png': p.then((x) => x.blob) })]).then(() => true, () => false); await p; return (await Promise.race([w, new Promise<boolean>((r) => setTimeout(() => r(false), 6000))])) ? `Đã sao chép ảnh, dán được vào Word hoặc Zalo.${tam(t)}` : 'Không sao chép được ảnh. Hãy vào Xuất, chọn Ảnh PNG để lưu ra tệp.'; }
    const a = await anhSvg(code.text); if (kieu === 'svg') { const m = bao(await ghi(`${base}.svg`, a.svg)); return m && m + tam(a.tam); } let p = await anhPng(a.svg); if (kieu === 'jpg') p = await anhJpg(p.blob); const r = await luuAnh(`${base}.${kieu}`, p.b64, p.blob); return r === '' ? undefined : (r ? `Đã lưu ${r}` : 'Đã tải ảnh về.') + tam(a.tam); });
  const chep = async (t: string, m: string) => { try { await navigator.clipboard.writeText(t); toast(m); } catch { toast('Không sao chép được. Hãy bấm vào ô mã, Ctrl A rồi Ctrl C.'); } };
  const layKho = (h: KhoPicked) => { setHop(null); if (!h.extra_preamble.trim() && khoiTikz(h.code) && (!k || !fig0?.objs.length)) { danMa(khoiTikz(h.code)!); return; } if (!k || !fig0) { toast('Hãy sang một trang hình rồi lấy từ Kho.'); return; } const m = /\\begin\{tikzpicture\}\s*(\[(?:[^[\]]|\[[^\]]*\])*\])?([\s\S]*)\\end\{tikzpicture\}/.exec(h.code); if (!m) { toast('Hình này không phải khối tikzpicture nên không thêm được.'); return; } const t = `\\begin{scope}${m[1] ?? ''}\n${h.extra_preamble.trim() ? `${h.extra_preamble.trim()}\n` : ''}${m[2].trim()}\n\\end{scope}`, f = clone(fig0), id = new Builder(f).add('raw', [], { s: t }); commit(f, [id]); requestAnimationFrame(() => kh.current?.fit()); if (readTikz(`\\begin{tikzpicture}\n${t}\n\\end{tikzpicture}`).errs.length) toast('Đã thêm hình. Vài lệnh khung vẽ chưa hiện được; thẻ Bản in LaTeX hiện đủ.'); };
  const can = needs(code.text), canText = [...can.pkgs.map((p) => `\\usepackage{${p}}`), ...(can.libs.length ? [`\\usetikzlibrary{${can.libs.join(', ')}}`] : [])].join('\n'), his = g.his[trang], grp = k ? (GROUPS[k].includes(nhom) ? nhom : GROUPS[k][0]) : '';

  const maTay = !isFig(trang) && doc.t[trang].ma !== undefined, hoi = bare(tim.trim()), ds = k ? TOOLS.filter((t) => t.on.includes(PAGE_KEY[k]) && (hoi ? bare(`${t.n} ${t.g} ${t.h}`).includes(hoi) : t.g === grp)) : [];
  if (hoi) ds.sort((a, b) => Number(bare(b.n).includes(hoi)) - Number(bare(a.n).includes(hoi)));
  const keo = useRef<{ x: number; w: number; z: number } | null>(null), phai = useRef<HTMLElement>(null), rong = (w: number) => setNhin({ rong: Math.round(Math.max(280, Math.min((man.current?.clientWidth ?? 1200) * 0.6, w))) });
  const tepMenu = (e: React.MouseEvent<HTMLButtonElement>) => setMenu({ at: choNut(e, true), label: 'Tệp', items: [...(nhung ? [] : [{ n: 'Hình mới', on: () => { const h = hinhMoi(); doiHinh(h.id, h.doc); } }]), { n: 'Mở tệp hình hoặc tệp mã…', on: () => tep.current?.click() }, ...(isDesktop() ? [{ n: 'Lấy từ Kho hình…', on: () => setHop('kholay') }] : []), null, ...(nhung ? [] : [{ n: 'Lưu ra tệp…', k: 'Ctrl S', on: () => void luu() }]), ...(isDesktop() ? [{ n: 'Lưu vào Kho hình…', on: () => setHop('kholuu') }] : []), null, { n: 'Xoá trắng trang này', nguy: true, on: trangMoi }] });
  const xuatMenu = (e: React.MouseEvent<HTMLButtonElement>) => setMenu({ at: choNut(e, true), label: 'Xuất', items: [{ n: 'Ảnh PNG, 300 dpi', on: () => void anh('png') }, { n: 'Ảnh JPG', on: () => void anh('jpg') }, { n: 'Ảnh SVG, phóng to không vỡ', on: () => void anh('svg') }, null, { n: full ? 'Tệp TEX, cả tài liệu' : 'Tệp TEX, chỉ mã hình', on: () => void lam('tex', async () => bao(await ghi(`${base}.tex`, shown))) }, { n: 'Tệp PDF', on: () => void lam('pdf', async () => { if (!isTikzReady()) return 'Xuất PDF cần TeX Live, chỉ có trong HEdu cài trên Windows.'; const d = await chooseProjectFolder(); return d ? `Đã lưu ${await luuPdf(code.text, base, d)}` : undefined; }) }] });
  return (
    <div ref={man} className="vh" {...(nhung ? { role: 'dialog', 'aria-modal': true, 'aria-label': 'Vẽ hình', tabIndex: -1 } : {})}>
      {!nhung && <h1 className="sr-only">Vẽ hình</h1>}
      <header className="vh-dau">
        <div className="vh-trang" role="tablist" aria-label="Trang">{TRANG.map(([t, n]) => <button key={t} type="button" role="tab" aria-selected={t === trang} onClick={() => goTo(t)}>{n}</button>)}</div>
        <div className="vh-tep">
          <button type="button" title="Hoàn tác (Ctrl Z)" aria-label="Hoàn tác" disabled={!his?.u.length} onClick={() => di('u')}><Ic d="M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2" /></button><button type="button" title="Làm lại (Ctrl Y)" aria-label="Làm lại" disabled={!his?.r.length} onClick={() => di('r')}><Ic d="M15 7l5 5-5 5M20 12H10a5 5 0 0 0 0 10h2" /></button><button type="button" title="Phím tắt" aria-label="Phím tắt" onClick={() => setHop('phim')}><Ic d="M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M18 10h.01M7 14h.01M10 14h5M18 14h.01" /></button><span className="vh-vach" />
          {!nhung && <><input className="vh-ten" aria-label="Tên hình" title="Tên hình, dùng làm tên tệp" value={doc.ten} onChange={(e) => { g.doc = { ...doc, ten: e.target.value }; changed(); }} /><button type="button" className="chu vh-nut-hinh" aria-haspopup="dialog" aria-expanded={hinhs} onClick={() => { cat(); setHinhs(!hinhs); }}>Hình của tôi <Down /></button></>}
          <button type="button" className="chu" aria-haspopup="menu" aria-expanded={menu?.label === 'Tệp'} onClick={tepMenu}>Tệp <Down /></button>
          {nhung && <><button type="button" className="btn btn-outline btn-sm" onClick={() => void thoiNhung()}>Thôi</button><button type="button" className="btn btn-accent btn-sm" title="Ctrl S" onClick={xongNhung}>{nhung.nut}</button></>}
          <input ref={tep} type="file" hidden accept=".hinh,.json,.tex,.tikz,.txt" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void moTep(f); }} />
          {hinhs && <HinhCuaToi id={g.id} onMo={(id, d) => (id === g.id ? setHinhs(false) : doiHinh(id, d))} onMoi={() => { const h = hinhMoi(); doiHinh(h.id, h.doc); }} onChep={(d) => { doiHinh(hinhMoi().id, { ...d, ten: `${d.ten} (bản sao)` }); toast('Đã nhân bản và mở bản sao.'); }} onXoa={async (id, ten) => { if (!(await ask({ title: 'Xoá hình này?', text: `“${ten}” sẽ bị xoá khỏi Hình của tôi, không lấy lại được.`, ok: 'Xoá', danger: true }))) return false; if (id === g.id) { const h = hinhMoi(); doiHinh(h.id, h.doc, false); setHinhs(true); } xoaHinh(localStorage, id); return true; }} onClose={() => setHinhs(false)} />}</div>
      </header>
      {k && fig && geo && fig0 && <div className="vh-cc">
        <div className="vh-cc-dau"><div className="seg" role="group" aria-label="Nhóm công cụ">{GROUPS[k].map((n) => <button key={n} type="button" aria-pressed={!hoi && n === grp} onClick={() => { setTim(''); setNhom(n); }}>{n}</button>)}</div>
          {tool && <div className="vh-cc-tt">{(tool.ask ?? []).map((a) => <label key={a.k}>{a.n}{a.s ? <select className="xl-in" value={String(valOf(tool)[a.k])} onChange={(e) => setTool(tool, { [a.k]: e.target.value })}>{a.s.map(([x, y]) => <option key={x} value={x}>{y}</option>)}</select> : /nhãn|tên|chữ|nội dung/i.test(a.n) ? <OChu v={String(valOf(tool)[a.k])} label={a.n} on={(x) => setTool(tool, { [a.k]: x })} /> : <input className="xl-in vh-so" value={String(valOf(tool)[a.k])} onChange={(e) => setTool(tool, { [a.k]: e.target.value })} />}</label>)}<button type="button" className="linkbtn" onClick={() => setMode('chon')}>Thôi (Esc)</button></div>}
          <input ref={oTim} className="xl-in vh-tim" type="search" placeholder="Tìm công cụ  /" aria-label="Tìm công cụ" value={tim} onChange={(e) => setTim(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && hoi && ds[0]) { chonCu(ds[0].id); setTim(''); e.currentTarget.blur(); } else if (e.key === 'Escape') { setTim(''); } }} /></div>
        <div className="vh-cc-ds" style={{ '--cot': `${Math.max(126, 35 + Math.ceil(Math.max(...ds.map((t) => rongChu(t.n)), 0)))}px` } as React.CSSProperties}>{ds.map((t) => <button key={t.id} type="button" aria-pressed={mode === t.id} title={`${t.n}. ${t.h}${phim[t.id] ? ` Phím ${phim[t.id]}.` : ''}`} onClick={() => { chonCu(mode === t.id ? 'chon' : t.id); setTim(''); }}><Hinh id={t.id} kind={kieuIc(t, k)} /><span>{t.n}</span></button>)}{hoi && !ds.length && <p className="vh-ghi">Trang này không có công cụ nào khớp “{tim.trim()}”.</p>}</div>
      </div>}
      <div className="vh-than">
        {k && fig && geo && fig0 ? <>
          <div className="vh-doc" role="toolbar" aria-label="Chọn và chèn">{([['chon', 'Chọn'], ['but', 'Bút'], ['tay', 'Tẩy']] as const).map(([id, n]) => <button key={id} type="button" aria-pressed={mode === id} title={`${id === 'chon' ? 'Chọn, kéo, sửa hình' : id === 'but' ? 'Bút vẽ tay: vẽ tay, HEdu nắn thành đoạn thẳng, đường tròn, đa giác, nét cong' : 'Tẩy: bấm hoặc rê qua hình để xoá'}${phim[id] ? ` (${phim[id]})` : ''}`} onClick={() => chonCu(id)}><Hinh id={id} kind={k} />{n}</button>)}<span className="vh-vach" />
            {NEN[k].map((id) => <button key={id} type="button" aria-pressed={bang === id} onClick={() => setBang(bang === id ? null : id)}><Hinh id={id} kind={k} />{id === 'mau' && is3d(fig) ? 'Khối mẫu' : BANG_TEN[id]}</button>)}</div>
          {bang && NEN[k].includes(bang) && <BangChon key={bang + k} id={bang} fig={fig0} sel={chon} onClose={() => setBang(null)} add={(fn) => add(fn, bang)} set={(f, key) => commit(f, undefined, key)} onMsg={toast}
            addOxy={(fn) => { const f = clone(g.doc.t.oxy), m = fn(new Builder(f)); if (m) { toast(m); return; } put('oxy', f); goTo('oxy'); requestAnimationFrame(() => kh.current?.fit()); }} />}
          <Khung ref={kh} fig={fig} geo={geo} prims={read.prims} tags={tags} pageKey={k} mode={mode} tool={tool} vals={tool ? valOf(tool) : {}} sel={chon} onSel={(s) => { setNhanh(null); setSel(s); setTt(true); setTrai(!!s[0] && !!kh.current?.khuat(s[0])); if (s.length && !(bang === 'dothi' && geo.o.get(s[0])?.k === 'ham')) setBang(null); }} snap={snap} luoi={nhin.luoi} lift={lift} locked={edit !== null} onMenu={(x, y, ids) => { if (kh.current?.cancel()) return; if (mode !== 'chon') { setMode('chon'); return; } moMenu({ x, y }, ids); }} onEdit={suaNhanh} onLive={setLive} onCommit={(f, s) => commit(f, s)} onMsg={toast} onAxes={() => { if (NEN[k].includes('truc')) setBang('truc'); }} onSpecial={special} onStep={setBuoc}
            empty={!fig.objs.length && edit === null && !tool && mode === 'chon' && !bang ? <>{!fig.ax.on && <b>Giấy trắng</b>}<span>Chọn một công cụ ở trên rồi bấm lên giấy, hoặc bắt đầu từ một hình có sẵn.</span><GoiY kind={k} add={(fn) => add(fn, 'mau')} /></> : null}>
            <div className="vh-noi vh-tren"><Bat v={snap} on={(x) => setNhin({ snap: x })} title="Điểm mới tự dính vào điểm, nét, giao điểm và nút lưới gần nó">Bắt điểm</Bat><Bat v={nhin.luoi} on={(luoi) => setNhin({ luoi })} title="Lưới 1 cm trên giấy, chỉ để canh khi vẽ, không in ra">Lưới</Bat>{is3d(fig) && <><Bat v={fig0.hid} on={(hid) => commit({ ...fig0, hid }, undefined, 'hid')}>Nét khuất tự động</Bat><Bat v={lift} on={setLift} title="Kéo điểm lên xuống theo phương thẳng đứng (hoặc giữ Shift khi kéo)">Kéo theo chiều cao</Bat><span className="vh-nhin">{NHIN.map(([n, t, w]) => <button key={n} type="button" title={t} aria-pressed={fig.view.sgk === w.sgk && (w.sgk || (fig.view.a === w.a && fig.view.b === w.b))} onClick={() => commit({ ...fig0, view: w }, undefined, 'view')}>{n}</button>)}</span></>}</div>
            {(tool || mode !== 'chon') && <p className="vh-noi vh-goi">{tool ? <><b>{tool.n}</b> {tool.h}{buoc && <em>{buoc}</em>}</> : mode === 'but' ? <><b>Bút vẽ tay</b> Vẽ một nét liền; đầu nét gần một điểm thì dính vào điểm đó.</> : <><b>Tẩy</b> Bấm hoặc rê qua hình cần xoá.</>}</p>}
            {chon.length > 0 && tt && !bang && !nhanh && mode === 'chon' && edit === null && <ThuocTinh trai={trai} fig={fig} geo={geo} ids={chon} on={(f, key) => commit(f, undefined, key)} onDelete={xoa} onCopy={nhanDoi} onAn={(x) => an(chon, x)} onClose={() => { setTt(false); setSel([]); }} onMsg={toast} />}
            {nhanh && fig0.objs.some((o) => o.id === nhanh.id) && <SuaNhanh key={nhanh.id} o={fig0.objs.find((o) => o.id === nhanh.id)!} at={nhanh.at} onXong={(q, x) => { setNhanh(null); if (!q) return; const f = suaO(fig0, nhanh.id, q, x); if (typeof f === 'string') toast(f); else if (f !== fig0) commit(f); }} />}
          </Khung></> : <div className="vh-bangtrang">
            <To prims={read.prims} tags={tags} sel={phan} onPick={trang === 'bbt' || maTay ? undefined : setPhan} />
            <div className="vh-bang-duoi">{maTay && <div className="vh-matay" role="status"><span>Mã trang này đang được sửa tay nên bảng bên dưới tạm khoá.</span><button type="button" className="btn btn-outline btn-sm" onClick={() => { if (!isFig(trang)) put(trang, { m: doc.t[trang].m } as Trangs[Trang]); }}>Dùng lại bảng</button></div>}
              <fieldset disabled={maTay}>{trang === 'bbt' ? <BangBbt m={doc.t.bbt.m} on={(m, key) => put('bbt', { m }, key)} onMsg={toast} /> : trang === 'bd' ? <BangBd m={doc.t.bd.m} on={(m, key) => put('bd', { m }, key)} sel={phan} onSel={setPhan} /> : <BangCay m={doc.t.cay.m} on={(m, key) => put('cay', { m }, key)} sel={phan} onSel={setPhan} />}</fieldset></div></div>}
        {nhin.thu ? <button type="button" className="vh-phai-thu" title="Mở khung mã" onClick={() => setNhin({ thu: false })}><Ic d="M15 6l-6 6 6 6" /><span>Mã TikZ</span></button> : <aside ref={phai} className="vh-phai" style={nhin.rong ? { width: nhin.rong } : undefined} aria-label="Mã và xuất hình">
          <div className="vh-keo" role="separator" aria-orientation="vertical" aria-label="Bề rộng khung mã" aria-valuenow={nhin.rong ?? undefined} tabIndex={0} title="Kéo để đổi bề rộng, bấm đúp để về như cũ" onDoubleClick={() => setNhin({ rong: null })} onPointerDown={(e) => { const r = phai.current!.getBoundingClientRect(), z = r.width / phai.current!.offsetWidth || 1; keo.current = { x: e.clientX, w: r.width / z, z }; e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault(); }} onPointerMove={(e) => { const q = keo.current; if (q) rong(q.w + (q.x - e.clientX) / q.z); }} onPointerUp={() => { keo.current = null; }} onKeyDown={(e) => { const d = e.key === 'ArrowLeft' ? 20 : e.key === 'ArrowRight' ? -20 : 0; if (d) { e.preventDefault(); e.stopPropagation(); rong(phai.current!.offsetWidth + d); } }} />
          <div className="vh-phai-dau"><div className="seg" role="group" aria-label="Xem"><button type="button" aria-pressed={tab === 'ma'} onClick={() => setTab('ma')}>Mã TikZ</button><button type="button" aria-pressed={tab === 'in'} title="Dịch thật bằng LaTeX" onClick={() => setTab('in')}>Bản in</button>{k && <button type="button" aria-pressed={tab === 'ds'} onClick={() => setTab('ds')}>Đối tượng</button>}</div><button type="button" className="vh-nut-thu" title="Thu gọn khung mã" aria-label="Thu gọn khung mã" onClick={() => setNhin({ thu: true })}><Ic d="M9 6l6 6-6 6" /></button></div>
          <div className="vh-phai-than">{tab === 'ma' ? <Ma text={shown} on={on} bad={bad} onEdit={setEdit} onDone={xongMa} onLine={(ln) => { if (edit !== null) return; let n = off; for (const t of tags) { const c = t.s.split('\n').length; if (ln >= n && ln < n + c) { const id = t.ids[0]; if (!k) setPhan(id ?? null); else if (id === AXES_ID) setBang('truc'); else { if (mode !== 'chon') setMode('chon'); setSel(id ? [id] : []); setTt(true); } return; } n += c; } }} />
            : tab === 'ds' && fig0 ? <DanhSach fig={fig0} sel={chon} onSel={(l) => { if (mode !== 'chon') setMode('chon'); setBang(null); setSel(l); setTt(true); setTrai(!!l[0] && !!kh.current?.khuat(l[0])); }} onAn={an} onMenu={(e, id) => moMenu({ x: e.clientX, y: e.clientY }, [id])} onSua={suaNhanh} /> : <div className="vh-in">{isTikzReady() ? <TikzFigure code={code.text} label="Bản in LaTeX của hình" /> : <p className="vh-ghi">Bản in cần TeX Live, chỉ có trong HEdu cài trên Windows. Khung vẽ bên trái đã theo đúng mã này.</p>}</div>}</div>
          {(code.loi || read.errs.length > 0) && tab === 'ma' && <p className="vh-loi" role="status">{code.loi || <>Dòng {read.errs[0].ln + off + 1}: {read.errs[0].msg}{read.errs.length > 1 && ` (và ${read.errs.length - 1} chỗ khác)`} <small>Lệnh vẫn được giữ trong mã.</small></>}</p>}
          {canText && !full && <div className="vh-can-co"><span>Đầu tài liệu cần có</span><code title={canText}>{canText.replace(/\n/g, ' ')}</code><button type="button" className="linkbtn" onClick={() => void chep(canText, 'Đã sao chép dòng khai báo.')}>Chép</button></div>}
          <div className="vh-chinh">{fig0 && <><label>Tỉ lệ <OSo label="Tỉ lệ hình" v={fig0.scale} min={0.1} max={5} w={52} on={(scale) => commit({ ...fig0, scale }, undefined, 'scale')} /></label><Bat v={fig0.calc} title="Điểm phụ viết bằng lệnh dựng của TikZ (trung điểm, chân đường cao…) thay cho toạ độ số" on={(calc) => commit({ ...fig0, calc }, undefined, 'calc')}>Dựng bằng lệnh</Bat></>}<Bat v={full} on={(x) => { if (edit === null) setFull(x); }} title="Kèm phần khai báo để dịch riêng được ngay">Cả tài liệu</Bat></div>
          <div className="vh-xuat"><button type="button" className="btn btn-accent btn-sm" onClick={() => void chep(shown, full ? 'Đã sao chép cả tài liệu.' : 'Đã sao chép mã TikZ.')}>Chép mã</button><button type="button" className="btn btn-outline btn-sm" disabled={!!ban} title="Sao chép ảnh, dán thẳng vào Word hoặc Zalo" onClick={() => void anh('chep')}>{ban === 'chep' ? 'Đang chép…' : 'Chép ảnh'}</button><button type="button" className="btn btn-outline btn-sm" disabled={!!ban} aria-haspopup="menu" aria-expanded={menu?.label === 'Xuất'} onClick={xuatMenu}>{ban && ban !== 'chep' ? 'Đang xuất…' : 'Xuất ▾'}</button></div>
        </aside>}
      </div>
      {menu && <Menu {...menu} onClose={() => setMenu(null)} />}
      {hop === 'phim' && <PhimTat phim={phim} on={(p) => { setPhim(p); luuPhim(p); }} onClose={() => setHop(null)} />}
      {hop === 'kholuu' && <KhoSaveDialog latex={code.text} stem="" name={doc.ten === 'Hình chưa đặt tên' ? '' : doc.ten} onClose={() => setHop(null)} onDone={(m) => { setHop(null); toast(m); }} />}{hop === 'kholay' && <KhoPicker onPick={layKho} onClose={() => setHop(null)} />}
    </div>
  );
}
