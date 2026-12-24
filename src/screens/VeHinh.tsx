// Màn Vẽ hình: vẽ hình toán bên trái, mã TikZ bên phải; sửa bên nào bên kia đổi theo. Lõi hình học và bộ sinh mã ở lib/vehinh.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../app-context';
import { ask } from '../components/Ask';
import { KhoPicker, KhoSaveDialog, type KhoPicked } from '../components/KhoDialogs';
import { TikzFigure } from '../components/TikzFigure';
import { BANG_TEN, BangChon, type BangId } from '../components/vehinh/BangChon';
import { Khung, To, type KhungHandle } from '../components/vehinh/Khung';
import { Ma } from '../components/vehinh/Ma';
import { Bat, OChu, OSo } from '../components/vehinh/Nhap';
import { docPhim, luuPhim, PhimTat } from '../components/vehinh/PhimTat';
import { ThuocTinh } from '../components/vehinh/ThuocTinh';
import { BangBbt, BangBd, BangCay } from '../components/vehinh/TrangBang';
import { anhJpg, anhPng, anhSvg, luuAnh, luuPdf, taiVe } from '../components/vehinh/xuat';
import { chooseProjectFolder } from '../lib/examlib';
import { isDesktop } from '../lib/platform';
import { saveTextFile } from '../lib/savefile';
import { asTikzErr, isTikzReady } from '../lib/tikz';
import { newDoc, newPage, isFig, pageCode, readDoc, slug, TRANG, writeDoc, type Doc, type Trang, type Trangs } from '../lib/vehinh/doc';
import { applyCode, refreshMa } from '../lib/vehinh/edit';
import { AXES_ID, codeOf, fullDoc, needs } from '../lib/vehinh/emit';
import { iconSvg } from '../lib/vehinh/icons';
import { duplicate, model, moveObjs } from '../lib/vehinh/pick';
import { boundsOf, readTikz } from '../lib/vehinh/read';
import { Builder, clone, evalFig, is3d, removeObjs, type Fig, type FigId, type Vals } from '../lib/vehinh/scene';
import { flatten, GROUPS, PAGE_KEY, toolOf, TOOLS, unfold, type Tool } from '../lib/vehinh/tools';

const KEY = 'hedu.vehinh';
interface His { u: unknown[]; r: unknown[]; key: string; t: number }
interface Giu { doc: Doc; his: Partial<Record<Trang, His>>; saved: Trangs | null }
/** giữ hình và lịch sử hoàn tác khi chuyển sang màn khác rồi quay lại */
let giu: Giu | null = null;
const mo = (): Giu => { if (giu) return giu; let doc = newDoc(); try { const s = localStorage.getItem(KEY); if (s) doc = readDoc(s); } catch { /* bản tự lưu hỏng: bắt đầu trang trắng */ } return (giu = { doc, his: {}, saved: doc.t }); };
const NEN: Record<FigId, BangId[]> = { phang: ['mau', 'lg', 'dovat'], oxy: ['dothi', 'mien', 'pt', 'truc', 'lg', 'mau', 'dovat'], kg: ['mau', 'dovat'], oxyz: ['pt', 'mau', 'truc', 'dovat'] };
const NHIN: [string, string, Fig['view']][] = [['Chuẩn', 'Góc nhìn chuẩn', { a: 20, b: 18, sgk: false }], ['Trước', 'Nhìn từ phía trước', { a: 0, b: 0, sgk: false }], ['Trên', 'Nhìn từ trên xuống', { a: 0, b: 90, sgk: false }], ['Cạnh', 'Nhìn từ bên cạnh', { a: 90, b: 0, sgk: false }], ['Kiểu SGK', 'Hình chiếu xiên như sách giáo khoa', { a: 20, b: 18, sgk: true }]];
const Ic = ({ d }: { d: string }) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const Hinh = ({ id, kind }: { id: string; kind: FigId }) => <i className="vh-ic" dangerouslySetInnerHTML={{ __html: iconSvg(id, kind) }} />;
const khoi = (t: string) => /\\begin\{tikzpicture\}[\s\S]*\\end\{tikzpicture\}/.exec(t)?.[0];

export function VeHinhScreen() {
  const { toast } = useApp(), [, tick] = useState(0), g = useRef(mo()).current, doc = g.doc, trang = doc.trang, k = isFig(trang) ? trang : null;
  const [live, setLive] = useState<Fig | null>(null), [sel, setSel] = useState<string[]>([]), [mode, setMode] = useState('chon'), [nhom, setNhom] = useState(''), [vals, setVals] = useState<Record<string, Vals>>({}), [bang, setBang] = useState<BangId | null>(null), [tt, setTt] = useState(true);
  const [snap, setSnap] = useState(true), [lift, setLift] = useState(false), [edit, setEdit] = useState<string | null>(null), [tab, setTab] = useState<'ma' | 'in'>('ma'), [full, setFull] = useState(false), [phim, setPhim] = useState(docPhim), [hop, setHop] = useState<'phim' | 'kholuu' | 'kholay' | null>(null), [ban, setBan] = useState(''), [buoc, setBuoc] = useState(''), [phan, setPhan] = useState<string | null>(null);
  const kh = useRef<KhungHandle>(null), tep = useRef<HTMLInputElement>(null), tool = k ? toolOf(mode) ?? null : null;

  // ---- tài liệu, hoàn tác, tự lưu ----
  const save = useRef(0); const changed = useCallback(() => { giu = g; tick((n) => n + 1); window.clearTimeout(save.current); save.current = window.setTimeout(() => { try { localStorage.setItem(KEY, writeDoc(g.doc)); } catch { /* đầy bộ nhớ trình duyệt: hình vẫn còn trong phiên này */ } }, 400); }, [g]);
  useEffect(() => { const f = () => { try { localStorage.setItem(KEY, writeDoc(g.doc)); } catch { /* như trên */ } }; window.addEventListener('beforeunload', f); return () => { window.removeEventListener('beforeunload', f); f(); }; }, [g]);
  const put = useCallback((p: Trang, v: Trangs[Trang], key = '') => { const h = (g.his[p] ??= { u: [], r: [], key: '', t: 0 }), now = Date.now(); if (!(key && key === h.key && now - h.t < 1500)) { h.u.push(g.doc.t[p]); if (h.u.length > 200) h.u.shift(); } h.r = []; h.key = key; h.t = now; g.doc = { ...g.doc, t: { ...g.doc.t, [p]: v } as Trangs }; changed(); }, [g, changed]);
  const fig0 = k ? doc.t[k] : null, commit = useCallback((f: Fig, ids?: string[], key = '') => { const t = g.doc.trang; setLive(null); if (isFig(t)) put(t, f, key); if (ids) { setSel(ids); setTt(true); } }, [g, put]);
  const di = (dir: 'u' | 'r') => { kh.current?.cancel(); setEdit(null); setLive(null); const h = g.his[trang]; const v = h?.[dir].pop(); if (!h || v === undefined) return; h[dir === 'u' ? 'r' : 'u'].push(doc.t[trang]); h.key = ''; g.doc = { ...doc, t: { ...doc.t, [trang]: v } }; changed(); };
  const goTo = (t: Trang) => { if (t === g.doc.trang) return; kh.current?.cancel(); setLive(null); setEdit(null); setSel([]); setPhan(null); setBang(null); setMode('chon'); g.doc = { ...g.doc, trang: t }; changed(); };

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
  const chonCu = useCallback((id: string) => { setMode(id); setSel([]); setBuoc(''); const t = toolOf(id); if (t) setNhom(t.g); }, []);
  const add = (fn: (b: Builder, x: number, y: number) => string | void, from?: BangId): boolean => {
    if (!fig0) return false; kh.current?.cancel(); const f = clone(fig0), old = new Set(f.objs.map((o) => o.id)), eg = evalFig(f), b = f.objs.length ? boundsOf(readTikz(codeOf(f).text).prims) : null, ben = from === 'mau' || (from === 'lg' && k === 'phang'), c = !b ? null : ben ? model(eg, [b[2] + (from === 'mau' ? 2.2 : 3.4), (b[1] + b[3]) / 2]) : model(eg, kh.current?.center() ?? [0, 0]), at = (x: number) => Math.round(x * 2) / 2;
    if (c && from === 'dovat') while (f.objs.some((o) => o.k === 'vat' && Math.hypot(o.v.x - at(c[0]), o.v.y - at(c[1])) < 1)) c[0] += 2; // không chèn chồng lên đồ vật cũ
    const m = fn(new Builder(f), c ? at(c[0]) : 0, c ? at(c[1]) : 0); if (m) { toast(m); return false; } try { codeOf(f); } catch (e) { toast(e instanceof Error ? e.message : 'Dữ liệu nhập chưa đúng.'); return false; }
    const moi = f.objs.filter((o) => !old.has(o.id)), main = moi.filter((o) => o.k !== 'pt').pop(); setMode('chon'); commit(f, from === 'mau' ? [] : main ? [main.id] : []); if (ben || !b) requestAnimationFrame(() => kh.current?.fit()); return true;
  };
  const xoa = () => { if (fig0 && chon.length) { commit(removeObjs(fig0, chon), []); } }, nhanDoi = () => { if (fig0 && chon.length) { const r = duplicate(fig0, evalFig(fig0), chon); commit(r.f, r.ids); } };
  const special = (t: Tool, picks: string[][]) => { if (!fig0) return; const f = newPage('phang'), b = new Builder(f); let m: string | void; try { m = t.id === 'traihinh' ? unfold(b, fig0, picks[0][0]) : flatten(b, fig0, picks[0]); } catch { m = 'Không trải được hình này.'; } if (m) { toast(m); return; } const co = g.doc.t.phang.objs.length > 0; put('phang', f); goTo('phang'); requestAnimationFrame(() => kh.current?.fit()); toast(co ? 'Đã vẽ sang trang Hình phẳng, thay hình cũ ở đó. Bấm Hoàn tác nếu cần lấy lại hình cũ.' : 'Đã vẽ sang trang Hình phẳng.'); };
  const setTool = (t: Tool, p: Vals) => setVals((o) => ({ ...o, [t.id]: { ...o[t.id], ...p } })), valOf = (t: Tool): Vals => ({ ...Object.fromEntries((t.ask ?? []).map((a) => [a.k, a.d])), ...vals[t.id] });

  // ---- phím tắt ----
  const kb = useRef<(e: KeyboardEvent) => void>(() => undefined);
  kb.current = (e) => {
    const el = e.target as HTMLElement, c = e.ctrlKey || e.metaKey, key = e.key.toLowerCase(); if (hop || document.querySelector('.cfm, .qm, .ccmd, [aria-modal="true"]')) return; if (c && key === 's') { e.preventDefault(); void luu(); return; }
    if (el.closest?.('input:not([type="checkbox"]):not([type="range"]), textarea, select, .cm-editor')) { if (e.key === 'Escape') el.blur(); return; }
    if (c && !e.altKey) { if (key === 'z') { e.preventDefault(); di(e.shiftKey ? 'r' : 'u'); } else if (key === 'y') { e.preventDefault(); di('r'); } else if (key === 'd' && k) { e.preventDefault(); nhanDoi(); } else if (key === 'a' && k && fig0) { e.preventDefault(); setMode('chon'); setSel(fig0.objs.filter((o) => o.k !== 'pt' || o.v.ch !== 0 || o.v.te !== 0).map((o) => o.id)); } return; }
    if (e.key === 'Escape') { if (kh.current?.cancel()) return; if (mode !== 'chon') setMode('chon'); else if (bang) setBang(null); else setSel([]); return; }
    if (!k || e.altKey) return; if (e.key === 'Enter' && tool) { e.preventDefault(); kh.current?.finish(); return; } if ((e.key === 'Delete' || e.key === 'Backspace') && chon.length) { e.preventDefault(); xoa(); return; }
    const a = ({ arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, 1], arrowdown: [0, -1] } as Record<string, [number, number]>)[key]; if (a && chon.length && fig0 && !el.closest?.('[role="tablist"], .seg')) { e.preventDefault(); const s = e.shiftKey ? 1 : 0.1; commit(moveObjs(fig0, evalFig(fig0), chon, [0, 0], [a[0] * s, a[1] * s], true), undefined, `nudge${chon.join()}`); return; }
    if (e.key === '+' || e.key === '=') { kh.current?.zoom(1.25); return; } if (e.key === '-') { kh.current?.zoom(0.8); return; }
    const id = Object.entries(phim).find(([, x]) => x === e.key.toUpperCase())?.[0]; if (!id) return; const t = toolOf(id); if (t && !t.on.includes(PAGE_KEY[k])) { toast(`${t.n} không dùng ở trang này.`); return; } e.preventDefault(); chonCu(id);
  };
  useEffect(() => { const f = (e: KeyboardEvent) => kb.current(e); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);

  // ---- tệp, ảnh ----
  const base = slug(doc.ten), lam = async (n: string, f: () => Promise<string | void>) => { setBan(n); try { const m = await f(); if (m) toast(m); } catch (e) { const x = asTikzErr(e); toast(x.message || 'Không xuất được. Mở thẻ Bản in LaTeX để xem lỗi.'); } finally { setBan(''); } };
  const bao = (r: Awaited<ReturnType<typeof saveTextFile>>) => (r.kind === 'saved' ? `Đã lưu ${r.path}` : r.kind === 'downloaded' ? 'Đã tải tệp về.' : r.kind === 'error' ? `Không lưu được: ${r.message}` : undefined), ghi = (name: string, text: string) => saveTextFile(name, text, () => taiVe(name, new Blob([text], { type: 'text/plain' })));
  const luu = () => lam('luu', async () => { const t = g.doc.t, r = await ghi(`${base}.hinh`, writeDoc(g.doc)); if (r.kind === 'saved' || r.kind === 'downloaded') { g.saved = t; tick((n) => n + 1); } return bao(r); });
  const moTep = async (f: File) => { if (f.size > 20_000_000) { toast('Tệp quá lớn, không phải tệp hình.'); return; } const s = await f.text(); if (/\.(tex|tikz|txt)$/i.test(f.name)) { const t = khoi(s); if (!t || !k || !fig0) { toast(k ? 'Tệp này không có khối tikzpicture.' : 'Hãy sang một trang hình rồi mở tệp mã.'); return; } const e = newPage(k), c = codeOf(e); commit(applyCode(e, c.tags, t), []); requestAnimationFrame(() => kh.current?.fit()); return; }
    try { const d = readDoc(s); if (g.saved !== g.doc.t && TRANG.some(([t]) => isFig(t) && g.doc.t[t].objs.length) && !(await ask({ title: 'Mở tệp khác?', text: 'Hình đang vẽ chưa lưu ra tệp sẽ được thay bằng hình trong tệp vừa chọn.', ok: 'Mở tệp', cancel: 'Ở lại' }))) return; kh.current?.cancel(); setLive(null); setSel([]); setMode('chon'); g.doc = d; g.his = {}; g.saved = d.t; changed(); requestAnimationFrame(() => kh.current?.fit()); toast(`Đã mở ${f.name}.`); } catch (e) { toast(e instanceof Error ? e.message : 'Không mở được tệp này.'); } };
  const tam = (x: boolean) => (x ? ' Đây là ảnh tạm vì máy chưa có TeX Live.' : ''), anh = (kieu: 'chep' | 'png' | 'jpg' | 'svg') => lam(kieu, async () => {
    if (kieu === 'chep') { let t = false; const p = anhSvg(code.text).then((a) => { t = a.tam; return anhPng(a.svg); }), w = navigator.clipboard.write([new ClipboardItem({ 'image/png': p.then((x) => x.blob) })]).then(() => true, () => false); await p; return (await Promise.race([w, new Promise<boolean>((r) => setTimeout(() => r(false), 6000))])) ? `Đã sao chép ảnh, dán được vào Word hoặc Zalo.${tam(t)}` : 'Không sao chép được ảnh. Hãy bấm PNG để lưu ra tệp.'; }
    const a = await anhSvg(code.text); if (kieu === 'svg') { const m = bao(await ghi(`${base}.svg`, a.svg)); return m && m + tam(a.tam); } let p = await anhPng(a.svg); if (kieu === 'jpg') p = await anhJpg(p.blob); const r = await luuAnh(`${base}.${kieu}`, p.b64, p.blob); return r === '' ? undefined : (r ? `Đã lưu ${r}` : 'Đã tải ảnh về.') + tam(a.tam); });
  const chep = async (t: string, m: string) => { try { await navigator.clipboard.writeText(t); toast(m); } catch { toast('Không sao chép được. Hãy bấm vào ô mã, Ctrl A rồi Ctrl C.'); } };
  const layKho = (h: KhoPicked) => { setHop(null); if (!k || !fig0) return; const m = /\\begin\{tikzpicture\}\s*(\[(?:[^[\]]|\[[^\]]*\])*\])?([\s\S]*)\\end\{tikzpicture\}/.exec(h.code); if (!m) { toast('Hình này không phải khối tikzpicture nên không thêm được.'); return; } const t = `\\begin{scope}${m[1] ?? ''}\n${h.extra_preamble.trim() ? `${h.extra_preamble.trim()}\n` : ''}${m[2].trim()}\n\\end{scope}`, f = clone(fig0), id = new Builder(f).add('raw', [], { s: t }); commit(f, [id]); requestAnimationFrame(() => kh.current?.fit()); if (readTikz(`\\begin{tikzpicture}\n${t}\n\\end{tikzpicture}`).errs.length) toast('Đã thêm hình. Vài lệnh khung vẽ chưa hiện được; thẻ Bản in LaTeX hiện đủ.'); };
  const can = needs(code.text), canText = [...can.pkgs.map((p) => `\\usepackage{${p}}`), ...(can.libs.length ? [`\\usetikzlibrary{${can.libs.join(', ')}}`] : [])].join('\n'), his = g.his[trang], sua = g.saved !== doc.t, grp = k ? (GROUPS[k].includes(nhom) ? nhom : GROUPS[k][0]) : '';

  const maTay = !isFig(trang) && doc.t[trang].ma !== undefined;
  return (
    <div className="vh">
      <h1 className="sr-only">Vẽ hình</h1>
      <header className="vh-dau">
        <div className="vh-trang" role="tablist" aria-label="Trang">{TRANG.map(([t, n]) => <button key={t} type="button" role="tab" aria-selected={t === trang} onClick={() => goTo(t)}>{n}</button>)}</div>
        <div className="vh-tep"><input className="vh-ten" aria-label="Tên hình" title="Tên hình, dùng làm tên tệp" value={doc.ten} onChange={(e) => { g.doc = { ...doc, ten: e.target.value }; changed(); }} />{sua && <i className="vh-cham" title="Có thay đổi chưa lưu ra tệp (HEdu vẫn tự giữ trên máy)" />}
          <button type="button" title="Hoàn tác (Ctrl Z)" aria-label="Hoàn tác" disabled={!his?.u.length} onClick={() => di('u')}><Ic d="M9 7L4 12l5 5M4 12h10a6 6 0 0 1 0 12h-1" /></button><button type="button" title="Làm lại (Ctrl Y)" aria-label="Làm lại" disabled={!his?.r.length} onClick={() => di('r')}><Ic d="M15 7l5 5-5 5M20 12H10a6 6 0 0 0 0 12h1" /></button><span className="vh-vach" />
          <button type="button" title="Trang mới: xoá trắng trang này, hoàn tác được" aria-label="Trang mới" onClick={() => { kh.current?.cancel(); setSel([]); put(trang, newPage(trang)); }}><Ic d="M6 3h8l5 5v13H6zM14 3v5h5M12.500 11v6M9.500 14h6" /></button><button type="button" title="Mở tệp hình (.hinh) hoặc tệp mã (.tex)" aria-label="Mở" onClick={() => tep.current?.click()}><Ic d="M3 19V6h6l2 2h8v3M3 19l3-8h16l-3 8z" /></button><button type="button" title="Lưu ra tệp (Ctrl S)" aria-label="Lưu" onClick={() => void luu()}><Ic d="M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6" /></button><button type="button" title="Phím tắt" aria-label="Phím tắt" onClick={() => setHop('phim')}><Ic d="M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M18 10h.01M7 14h.01M10 14h5M18 14h.01" /></button>
          <input ref={tep} type="file" hidden accept=".hinh,.json,.tex,.tikz,.txt" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void moTep(f); }} /></div>
      </header>
      {k && fig && geo && fig0 && <div className="vh-cc">
        <div className="vh-cc-dau"><div className="seg" role="group" aria-label="Nhóm công cụ">{GROUPS[k].map((n) => <button key={n} type="button" aria-pressed={n === grp} onClick={() => setNhom(n)}>{n}</button>)}</div>
          {tool ? <div className="vh-cc-tt">{(tool.ask ?? []).map((a) => <label key={a.k}>{a.n}{a.s ? <select className="xl-in" value={String(valOf(tool)[a.k])} onChange={(e) => setTool(tool, { [a.k]: e.target.value })}>{a.s.map(([x, y]) => <option key={x} value={x}>{y}</option>)}</select> : /nhãn|tên|chữ|nội dung/i.test(a.n) ? <OChu v={String(valOf(tool)[a.k])} label={a.n} on={(x) => setTool(tool, { [a.k]: x })} /> : <input className="xl-in vh-so" value={String(valOf(tool)[a.k])} onChange={(e) => setTool(tool, { [a.k]: e.target.value })} />}</label>)}<button type="button" className="linkbtn" onClick={() => setMode('chon')}>Thôi (Esc)</button></div> : <span className="vh-ghi">Chọn công cụ rồi bấm lên giấy.</span>}</div>
        <div className="vh-cc-ds">{TOOLS.filter((t) => t.g === grp && t.on.includes(PAGE_KEY[k])).map((t) => <button key={t.id} type="button" aria-pressed={mode === t.id} title={`${t.h}${phim[t.id] ? ` Phím ${phim[t.id]}.` : ''}`} onClick={() => chonCu(mode === t.id ? 'chon' : t.id)}><Hinh id={t.id} kind={k} />{t.n}</button>)}</div>
      </div>}
      <div className="vh-than">
        {k && fig && geo && fig0 ? <>
          <div className="vh-doc" role="toolbar" aria-label="Chọn và chèn">{([['chon', 'Chọn'], ['but', 'Bút'], ['tay', 'Tẩy']] as const).map(([id, n]) => <button key={id} type="button" aria-pressed={mode === id} title={`${id === 'chon' ? 'Chọn, kéo, sửa hình' : id === 'but' ? 'Bút vẽ tay: vẽ tay, HEdu nắn thành đoạn thẳng, đường tròn, đa giác, nét cong' : 'Tẩy: bấm hoặc rê qua hình để xoá'}${phim[id] ? ` (${phim[id]})` : ''}`} onClick={() => chonCu(id)}><Hinh id={id} kind={k} />{n}</button>)}<span className="vh-vach" />
            {NEN[k].map((id) => <button key={id} type="button" aria-pressed={bang === id} onClick={() => setBang(bang === id ? null : id)}><Hinh id={id} kind={k} />{id === 'mau' && is3d(fig) ? 'Khối mẫu' : BANG_TEN[id]}</button>)}</div>
          {bang && NEN[k].includes(bang) && <BangChon key={bang + k} id={bang} fig={fig0} sel={chon} onClose={() => setBang(null)} add={(fn) => add(fn, bang)} set={(f, key) => commit(f, undefined, key)} onMsg={toast}
            addOxy={(fn) => { const f = clone(g.doc.t.oxy), m = fn(new Builder(f)); if (m) { toast(m); return; } put('oxy', f); goTo('oxy'); requestAnimationFrame(() => kh.current?.fit()); }} />}
          <Khung ref={kh} fig={fig} geo={geo} prims={read.prims} tags={tags} pageKey={k} mode={mode} tool={tool} vals={tool ? valOf(tool) : {}} sel={chon} onSel={(s) => { setSel(s); setTt(true); if (s.length && !(bang === 'dothi' && geo.o.get(s[0])?.k === 'ham')) setBang(null); }} snap={snap} lift={lift} locked={edit !== null} onLive={setLive} onCommit={(f, s) => commit(f, s)} onMsg={toast} onAxes={() => { if (NEN[k].includes('truc')) setBang('truc'); }} onSpecial={special} onStep={setBuoc}
            empty={!fig.objs.length && edit === null && !tool && mode === 'chon' && !bang ? <><b>Giấy trắng</b><span>Chọn một công cụ ở trên rồi bấm lên giấy,{NEN[k].includes('mau') ? ` hoặc mở ${is3d(fig) ? 'Khối mẫu' : 'Hình mẫu'} để lấy hình có sẵn.` : ' hoặc gõ thẳng mã ở bên phải.'}</span></> : null}>
            <div className="vh-noi vh-tren"><Bat v={snap} on={setSnap} title="Điểm mới tự dính vào điểm, nét, giao điểm và nút lưới gần nó">Bắt điểm</Bat>{is3d(fig) && <><Bat v={fig0.hid} on={(hid) => commit({ ...fig0, hid }, undefined, 'hid')}>Nét khuất tự động</Bat><Bat v={lift} on={setLift} title="Kéo điểm lên xuống theo phương thẳng đứng (hoặc giữ Shift khi kéo)">Kéo theo chiều cao</Bat><span className="vh-nhin">{NHIN.map(([n, t, w]) => <button key={n} type="button" title={t} aria-pressed={fig.view.sgk === w.sgk && (w.sgk || (fig.view.a === w.a && fig.view.b === w.b))} onClick={() => commit({ ...fig0, view: w }, undefined, 'view')}>{n}</button>)}</span></>}</div>
            {(tool || mode !== 'chon') && <p className="vh-noi vh-goi">{tool ? <><b>{tool.n}</b> {tool.h}{buoc && <em>{buoc}</em>}</> : mode === 'but' ? <><b>Bút vẽ tay</b> Vẽ một nét liền; đầu nét gần một điểm thì dính vào điểm đó.</> : <><b>Tẩy</b> Bấm hoặc rê qua hình cần xoá.</>}</p>}
            {chon.length > 0 && tt && !bang && mode === 'chon' && edit === null && <ThuocTinh fig={fig} geo={geo} ids={chon} on={(f, key) => commit(f, undefined, key)} onDelete={xoa} onCopy={nhanDoi} onClose={() => { setTt(false); setSel([]); }} onMsg={toast} />}
          </Khung></> : <div className="vh-bangtrang">
            <To prims={read.prims} tags={tags} sel={phan} onPick={trang === 'bbt' || maTay ? undefined : setPhan} />
            <div className="vh-bang-duoi">{maTay && <div className="vh-matay" role="status"><span>Mã trang này đang được sửa tay nên bảng bên dưới tạm khoá.</span><button type="button" className="btn btn-outline btn-sm" onClick={() => { if (!isFig(trang)) put(trang, { m: doc.t[trang].m } as Trangs[Trang]); }}>Dùng lại bảng</button></div>}
              <fieldset disabled={maTay}>{trang === 'bbt' ? <BangBbt m={doc.t.bbt.m} on={(m, key) => put('bbt', { m }, key)} onMsg={toast} /> : trang === 'bd' ? <BangBd m={doc.t.bd.m} on={(m, key) => put('bd', { m }, key)} sel={phan} onSel={setPhan} /> : <BangCay m={doc.t.cay.m} on={(m, key) => put('cay', { m }, key)} sel={phan} onSel={setPhan} />}</fieldset></div></div>}
        <aside className="vh-phai" aria-label="Mã và xuất hình">
          <div className="vh-phai-dau"><div className="seg" role="group" aria-label="Xem"><button type="button" aria-pressed={tab === 'ma'} onClick={() => setTab('ma')}>Mã TikZ</button><button type="button" aria-pressed={tab === 'in'} onClick={() => setTab('in')}>Bản in LaTeX</button></div><button type="button" className="btn btn-accent btn-sm" onClick={() => void chep(shown, full ? 'Đã sao chép cả tài liệu.' : 'Đã sao chép mã TikZ.')}>Sao chép mã</button></div>
          <div className="vh-phai-than">{tab === 'ma' ? <Ma text={shown} on={on} bad={bad} onEdit={setEdit} onDone={xongMa} onLine={(ln) => { if (edit !== null) return; let n = off; for (const t of tags) { const c = t.s.split('\n').length; if (ln >= n && ln < n + c) { const id = t.ids[0]; if (!k) setPhan(id ?? null); else if (id === AXES_ID) setBang('truc'); else { if (mode !== 'chon') setMode('chon'); setSel(id ? [id] : []); setTt(true); } return; } n += c; } }} />
            : <div className="vh-in">{isTikzReady() ? <TikzFigure code={code.text} label="Bản in LaTeX của hình" /> : <p className="vh-ghi">Bản in cần TeX Live, chỉ có trong HEdu cài trên Windows. Khung vẽ bên trái đã theo đúng mã này.</p>}</div>}</div>
          {(code.loi || read.errs.length > 0) && tab === 'ma' && <p className="vh-loi" role="status">{code.loi || <>Dòng {read.errs[0].ln + off + 1}: {read.errs[0].msg}{read.errs.length > 1 && ` (và ${read.errs.length - 1} chỗ khác)`} <small>Lệnh vẫn được giữ trong mã.</small></>}</p>}
          {canText && !full && <div className="vh-can-co"><span>Đầu tài liệu cần có</span><code>{canText}</code><button type="button" className="linkbtn" onClick={() => void chep(canText, 'Đã sao chép dòng khai báo.')}>Chép</button></div>}
          <div className="vh-chinh">{fig0 && <><label>Tỉ lệ hình <OSo label="Tỉ lệ hình" v={fig0.scale} min={0.1} max={5} w={58} on={(scale) => commit({ ...fig0, scale }, undefined, 'scale')} /></label><Bat v={fig0.calc} title="Điểm phụ viết bằng lệnh dựng của TikZ (trung điểm, chân đường cao…) thay cho toạ độ số" on={(calc) => commit({ ...fig0, calc }, undefined, 'calc')}>Dựng bằng lệnh</Bat></>}<Bat v={full} on={(x) => { if (edit === null) setFull(x); }} title="Kèm phần khai báo để dịch riêng được ngay">Cả tài liệu</Bat></div>
          <div className="vh-xuat"><span>Ảnh</span><button type="button" disabled={!!ban} onClick={() => void anh('chep')}>{ban === 'chep' ? 'Đang chép…' : 'Sao chép ảnh'}</button><button type="button" disabled={!!ban} onClick={() => void anh('png')}>PNG</button><button type="button" disabled={!!ban} onClick={() => void anh('jpg')}>JPG</button><button type="button" disabled={!!ban} onClick={() => void anh('svg')}>SVG</button></div>
          <div className="vh-xuat"><span>Tệp</span><button type="button" disabled={!!ban} onClick={() => void lam('tex', async () => bao(await ghi(`${base}.tex`, shown)))}>TEX</button><button type="button" disabled={!!ban} onClick={() => void lam('pdf', async () => { if (!isTikzReady()) return 'Xuất PDF cần TeX Live, chỉ có trong HEdu cài trên Windows.'; const d = await chooseProjectFolder(); return d ? `Đã lưu ${await luuPdf(code.text, base, d)}` : undefined; })}>{ban === 'pdf' ? 'Đang dịch…' : 'PDF'}</button>{isDesktop() && <><button type="button" onClick={() => setHop('kholuu')}>Lưu vào Kho hình</button>{k && <button type="button" onClick={() => setHop('kholay')}>Lấy từ Kho</button>}</>}</div>
        </aside>
      </div>
      {hop === 'phim' && <PhimTat phim={phim} on={(p) => { setPhim(p); luuPhim(p); }} onClose={() => setHop(null)} />}
      {hop === 'kholuu' && <KhoSaveDialog latex={code.text} stem="" name={doc.ten === 'Hình chưa đặt tên' ? '' : doc.ten} onClose={() => setHop(null)} onDone={(m) => { setHop(null); toast(m); }} />}{hop === 'kholay' && <KhoPicker onPick={layKho} onClose={() => setHop(null)} />}
    </div>
  );
}
