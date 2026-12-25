// Màn Hình TikZ (Kho hình), cùng bố cục với màn Câu hỏi: chọn mục bằng nút đổ xuống | lưới hình | chi tiết hình đang chọn.
// Ảnh thu nhỏ chỉ dịch khi cuộn tới. Dữ liệu ở tệp riêng kho-hinh.db (Rust khohinh.rs), tách khỏi ngân hàng câu hỏi. Nguồn MathHub chỉ nằm trên máy.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent as ME, type RefObject } from 'react';
import { useApp } from '../app-context';
import { ask } from '../components/Ask';
import { Down, Drop, Menu, nf } from '../components/BankDrop';
import { Item } from '../components/BankHead';
import { IcChev, IcColumn, IcPlus, IcSearch, IcTrash } from '../components/Icons';
import { KhoChiTiet } from '../components/KhoChiTiet';
import { KhoHinhGiong, KhoQuetNen } from '../components/KhoCongCu';
import { KHONG_LOC, KhoCot, LOAI_NGAN, type KhoLoc } from '../components/KhoCot';
import { KhoSaveDialog } from '../components/KhoDialogs';
import { DlgHost, HinhDialog, NutDialog } from '../components/KhoHinhDialog';
import { KhoHinhPanel } from '../components/KhoHinhPanel';
import { KhoThumb, type ThumbResult } from '../components/KhoThumb';
import { setCtxHidden, useCtxHidden } from '../lib/ctxcol';
import { startDrag } from '../lib/examdrag';
import { NO_SELECTION, clickSelect, pruneSelection, runBatch, selectAll, type Selection } from '../lib/examselect';
import { docCay, duong, layChuaXep, mucKe, tenDu, timMuc, type Muc } from '../lib/khocay';
import {
  khoCay, khoDatTrangThai, khoLay, khoNutDoiTen, khoNutThem, khoNutXoa, khoSua, khoTim, khoTrangThai, khoXoa,
  type KhoHinh, type KhoKetQua, type KhoMuc, type KhoNut, type KhoTrangThai,
} from '../lib/khohinh';
import { isDesktop } from '../lib/platform';
import { VeHinhChen } from './VeHinh';

const msg = (e: unknown) => (e instanceof Error ? e.message : typeof e === 'string' ? e : JSON.stringify(e));
const PER_PAGE = 48, NHO_TOI_DA = 600;
const DRAWER_UNDER = 680, COT_W = 266, LUOI_MIN = 340, CHI_TIET_MIN = 330;

interface TheAct {
  bam(id: string, e: ME): void;
  tick(id: string, shift: boolean): void;
  mo(id: string): void;
  keo(m: KhoMuc, e: PointerEvent): void;
  xong(r: ThumbResult): void;
}
/** Một thẻ hình. memo + act là ref: dịch xong một ảnh hay chọn một thẻ thì các thẻ khác không vẽ lại. */
const The = memo(function The({ m, h, xem, chon, dung, rac, act }: { m: KhoMuc; h: KhoHinh | undefined; /** đang mở ở khung chi tiết */ xem: boolean; chon: boolean; /** thẻ nhận phím Tab */ dung: boolean; rac: boolean; act: RefObject<TheAct> }) {
  const [tt, setTt] = useState(m.status);
  useEffect(() => setTt(m.status), [m.status]);
  return (
    <div className={`kh2-cell${chon ? ' chon' : ''}${xem ? ' xem' : ''}`} data-id={m.id}>
      {!rac && <input type="checkbox" tabIndex={-1} aria-label={`Chọn hình ${m.title}`} checked={chon} onChange={() => undefined} onClick={(e) => act.current.tick(m.id, e.shiftKey)} />}
      <button type="button" className="kh2-card" tabIndex={dung ? 0 : -1} aria-current={xem || undefined} title={rac ? m.title : `${m.title}\nBấm đúp để sửa, Ctrl bấm để chọn nhiều, kéo vào mục ở cột trái để chuyển`}
        onClick={(e) => act.current.bam(m.id, e)} onDoubleClick={() => act.current.mo(m.id)} onPointerDown={(e) => { if (!rac && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey) act.current.keo(m, e.nativeEvent); }}>
        {h ? <KhoThumb id={m.id} code={h.code} defs={h.extra_preamble} onResult={(r) => { setTt(r.ok ? 'ok' : 'loi'); if (!rac) act.current.xong(r); }} /> : <span className="kh-thumb" />}
        <span className="kh2-nm"><b>{m.title}</b><small>{LOAI_NGAN[m.kind] ?? m.kind}{m.grades && `, lớp ${m.grades.split(',').map((x) => x.trim()).join(', ')}`}{tt === 'loi' && <em>, dịch lỗi</em>}</small></span>
      </button>
    </div>
  );
});

/** khung chờ lúc đang đọc kho */
const Cho = () => <div className="kh2-grid kh2-cho" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} />)}</div>;

type Hop = { k: 'hinh'; id: string | null; ve?: boolean } | { k: 'them' | 'ten' | 'quet' | 'giong' | 've' } | { k: 'luu'; code: string };

export function KhoHinhScreen() {
  const { toast } = useApp(), desktop = isDesktop();
  const [st, setSt] = useState<KhoTrangThai | null>(null), [ns, setNs] = useState<KhoNut[]>([]);
  const [node, setNode] = useState<string | null>(null), [un, setUn] = useState(false), [trash, setTrash] = useState(false);
  const [text, setText] = useState(''), [q, setQ] = useState(''), [loc, setLoc] = useState<KhoLoc>(KHONG_LOC);
  const [res, setRes] = useState<KhoKetQua>({ tong: 0, muc: [] }), [loading, setLoading] = useState(false), [err, setErr] = useState<string | null>(null);
  const [full, setFull] = useState<ReadonlyMap<string, KhoHinh>>(new Map());
  const [xem, setXem] = useState<string | null>(null), [selection, setSelection] = useState<Selection>(NO_SELECTION);
  const [hop, setHop] = useState<Hop | null>(null);

  const toc = useMemo(() => docCay(ns), [ns]), at = (node && toc.by.get(node)) || null;
  // đổi mục, chữ tìm hay bộ lọc là về trang đầu: số trang chỉ có giá trị với đúng khoá của nó
  const khoa = JSON.stringify([q, node, un, trash, loc]), [trang, setTrang] = useState({ khoa: '', n: 0 });
  const page = trang.khoa === khoa ? trang.n : 0, setPage = (n: number) => setTrang({ khoa, n });

  // ---- đọc kho ----
  const reloadMeta = useCallback(() => {
    khoTrangThai().then(setSt).catch((e) => setErr(msg(e)));
    khoCay().then(setNs).catch((e) => setErr(msg(e)));
  }, []);
  useEffect(() => { if (desktop) reloadMeta(); }, [desktop, reloadMeta]);
  useEffect(() => { const t = window.setTimeout(() => setQ(text), 250); return () => window.clearTimeout(t); }, [text]);

  const seq = useRef(0), tocRef = useRef(toc);
  tocRef.current = toc;
  const load = useCallback(() => {
    if (!desktop) return;
    const my = ++seq.current, chung = { q, kind: loc.kind, lop: loc.lop, status: loc.status, thungRac: trash }, off = page * PER_PAGE;
    setLoading(true);
    (un ? layChuaXep(tocRef.current, (n, offset, limit) => khoTim({ ...chung, node: n, offset, limit }), () => my === seq.current).then((ms) => ({ tong: ms.length, muc: ms.slice(off, off + PER_PAGE) }))
      : khoTim({ ...chung, node, offset: off, limit: PER_PAGE }))
      .then((r) => { if (my === seq.current) { setRes(r); setErr(null); } })
      .catch((e) => { if (my === seq.current) setErr(msg(e)); })
      .finally(() => { if (my === seq.current) setLoading(false); });
  }, [desktop, q, node, un, loc, trash, page]);
  useEffect(() => { load(); }, [load]);

  // bản đầy đủ (có mã) của các hình đang hiện; danh sách tìm chỉ trả thông tin nhẹ
  useEffect(() => {
    let dead = false;
    const need = res.muc.filter((m) => !full.has(m.id));
    if (!need.length) return;
    Promise.all(need.map((m) => khoLay(m.id))).then((hs) => {
      if (!dead) setFull((old) => { const n = new Map(old.size > NHO_TOI_DA ? [...old].filter(([k]) => res.muc.some((m) => m.id === k)) : old); for (const h of hs) if (h) n.set(h.id, h); return n; });
    }).catch(() => undefined);
    return () => { dead = true; };
  }, [res, full]);

  // kết quả dịch thử ghi về kho theo lô (mỗi 1,5 giây)
  const pend = useRef(new Map<string, ThumbResult>()), timer = useRef<number | null>(null);
  const flush = useCallback(() => {
    timer.current = null;
    const items = [...pend.current.values()].map((r) => ({ id: r.id, status: r.ok ? 'ok' as const : 'loi' as const, err: r.err }));
    pend.current.clear();
    if (items.length) void khoDatTrangThai(items).catch(() => undefined);
  }, []);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); flush(); }, [flush]);
  const dichXong = useCallback((r: ThumbResult) => { pend.current.set(r.id, r); timer.current ??= window.setTimeout(flush, 1500); }, [flush]);

  /** Đọc lại sau khi kho đổi; các hình vừa đổi thì bỏ bản đã nhớ để vẽ lại theo mã mới. */
  const changed = (ids: readonly string[] = []) => {
    if (ids.length) setFull((old) => { const n = new Map(old); ids.forEach((id) => n.delete(id)); return n; });
    reloadMeta(); load();
  };

  // ---- bố cục theo bề rộng thật của khung ----
  const box = useRef<HTMLDivElement>(null), pane = useRef<HTMLDivElement>(null), tim = useRef<HTMLInputElement>(null), nutCot = useRef<HTMLButtonElement>(null);
  const [w, setW] = useState(() => document.querySelector('main')?.clientWidth ?? window.innerWidth);
  useLayoutEffect(() => { const el = box.current!, fit = () => setW(el.offsetWidth), ro = new ResizeObserver(fit); fit(); ro.observe(el); return () => ro.disconnect(); }, []);
  const slim = w < DRAWER_UNDER, an = useCtxHidden(), docked = !slim && !an, rong = w - 42 - (docked ? COT_W : 0) >= LUOI_MIN + CHI_TIET_MIN;
  const [drawer, setDrawer] = useState(false), dongNgan = () => { setDrawer(false); nutCot.current?.focus(); };
  useEffect(() => { if (!slim) setDrawer(false); }, [slim]);
  useEffect(() => {
    if (!drawer) return;
    box.current?.querySelector<HTMLElement>('.ch-toc [data-dd]')?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); dongNgan(); } };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [drawer]);
  useEffect(() => { if (pane.current) pane.current.scrollTop = 0; }, [khoa, page]);

  // ---- hình đang xem, hình đang chọn ----
  const ids = useMemo(() => res.muc.map((m) => m.id), [res]), pages = Math.max(1, Math.ceil(res.tong / PER_PAGE)), cur = Math.min(page, pages - 1);
  const vt = Math.max(0, ids.indexOf(xem ?? '')), hien = res.muc[vt] as KhoMuc | undefined, picked = selection.picked, dauTrang = useRef(true);
  useEffect(() => { setSelection((s) => pruneSelection(s, new Set(ids))); }, [ids]);
  // vừa chuyển hay xoá hết hình của trang cuối thì lùi về trang còn hình
  useEffect(() => { if (!loading && page > pages - 1) setPage(pages - 1); }); // eslint-disable-line react-hooks/exhaustive-deps
  // sang trang bằng nút Hình trước thì đứng ở hình cuối trang
  useEffect(() => { if (ids.length && !dauTrang.current) setXem(ids[ids.length - 1]); dauTrang.current = true; }, [ids]);
  const toiHinh = (i: number, focus: boolean) => {
    const id = ids[Math.max(0, Math.min(ids.length - 1, i))];
    if (!id) return;
    setXem(id);
    const the = pane.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"] .kh2-card`);
    the?.scrollIntoView({ block: 'nearest' });
    if (focus) the?.focus({ preventScroll: true });
  };
  const buoc = (d: 1 | -1) => { if (ids[vt + d]) toiHinh(vt + d, false); else if (d > 0 ? cur < pages - 1 : cur > 0) { dauTrang.current = d > 0; setXem(null); setPage(cur + d); } };
  /** số cột của lưới lúc này, để ↑ ↓ đi đúng một hàng */
  const soCot = () => { const c = [...(pane.current?.querySelectorAll<HTMLElement>('.kh2-cell') ?? [])]; return Math.max(1, c.findIndex((x) => x.offsetTop > c[0].offsetTop) === -1 ? c.length : c.findIndex((x) => x.offsetTop > c[0].offsetTop)); };
  const chonThe = (id: string, m: { ctrl: boolean; shift: boolean }) => setSelection((s) => clickSelect(s, id, ids, m));

  // ---- thao tác ----
  const diMuc = (m: Muc | null) => { setUn(false); setNode(m?.id ?? null); setXem(null); setDrawer(false); };
  const boLoc = () => { setText(''); setQ(''); setLoc(KHONG_LOC); };
  /** chuyển nhóm hình sang một mục (kéo thả, hoặc nút "Chuyển tới mục") */
  const chuyen = async (chon: readonly string[], to: string) => {
    const cu = new Map(res.muc.filter((m) => chon.includes(m.id) && m.node_id !== to).map((m) => [m.id, m.node_id]));
    if (!cu.size) { toast('Các hình đã nằm ở mục này.'); return; }
    const r = await runBatch([...cu.keys()], (id) => khoSua(id, { node_id: to }));
    setSelection(NO_SELECTION); changed([...cu.keys()]);
    const veCu = { label: 'Hoàn tác', run: () => { void runBatch(r.done, (id) => khoSua(id, { node_id: cu.get(id)! })).then((b) => { changed(r.done); toast(b.failed.length ? `Còn ${b.failed.length} hình chưa trả về được mục cũ.` : 'Đã trả các hình về mục cũ.'); }); } };
    toast(r.failed.length ? `Chuyển được ${r.done.length}/${cu.size} hình (${r.failed[0].error}).` : `Đã chuyển ${r.done.length} hình tới “${toc.by.get(to)?.name ?? to}”.`, r.done.length ? veCu : undefined);
  };
  const xoa = async (chon: readonly string[], di: boolean) => {
    if (!chon.length) return;
    try {
      await khoXoa([...chon], di);
      setSelection(NO_SELECTION); if (hien && chon.includes(hien.id)) setXem(ids.slice(vt + 1).find((x) => !chon.includes(x)) ?? null); changed(chon);
      toast(di ? `Đã chuyển ${chon.length} hình vào thùng rác của kho.` : 'Đã khôi phục hình.', di ? { label: 'Hoàn tác', run: () => { void khoXoa([...chon], false).then(() => changed(chon)).catch((e) => toast(msg(e))); } } : undefined);
    } catch (e) { toast(msg(e)); }
  };
  const xoaMuc = async (m: Muc) => {
    if (!(await ask({ title: `Xoá mục “${m.name}”?`, text: 'Chỉ xoá được khi mục không còn mục con và không còn hình nào (kể cả trong thùng rác). Nếu còn, HEdu sẽ báo và không xoá gì.', ok: 'Xoá mục', cancel: 'Giữ lại' }))) return;
    try { await khoNutXoa(m.id); setNode(m.cha?.id ?? null); reloadMeta(); toast('Đã xoá mục.'); } catch (e) { toast(msg(e)); }
  };

  const act = useRef<TheAct>(null!);
  act.current = {
    bam: (id, e) => {
      if (!trash && (e.ctrlKey || e.metaKey || e.shiftKey)) { chonThe(id, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey }); return; }
      setXem(id); setSelection((s) => ({ ...s, anchor: id }));
      if (!rong && e.detail < 2) setHop({ k: 'hinh', id });
    },
    tick: (id, shift) => chonThe(id, { ctrl: !shift, shift }),
    mo: (id) => setHop({ k: 'hinh', id }),
    keo: (m, e) => { const nhom = picked.has(m.id) && picked.size > 1 ? [...picked] : [m.id]; startDrag(e, nhom.length > 1 ? `${nhom.length} hình` : m.title, (k) => toc.by.has(k), (k) => { void chuyen(nhom, k); }); },
    xong: dichXong,
  };

  const truoc = un || trash ? null : mucKe(toc, at, -1), ke = un || trash ? null : mucKe(toc, at, 1);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest?.('input:not([type="checkbox"]), textarea, select, [contenteditable="true"], [role="dialog"], .ch-dd, .vh-phu, pre') || document.querySelector('[aria-modal="true"], .vh-phu')) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, o = t.closest?.('button, a, summary') && !t.closest('.kh2-card');
      const run = k === '/' ? () => { tim.current?.focus(); tim.current?.select(); }
        : k === '[' && truoc ? () => diMuc(truoc) : k === ']' && ke ? () => diMuc(ke)
        : k === 'PageDown' && cur < pages - 1 ? () => setPage(cur + 1) : k === 'PageUp' && cur > 0 ? () => setPage(cur - 1)
        : k === 'Escape' && picked.size ? () => setSelection(NO_SELECTION)
        : !hien ? null
        : k === 'ArrowRight' ? () => toiHinh(vt + 1, true) : k === 'ArrowLeft' ? () => toiHinh(vt - 1, true)
        : k === 'ArrowDown' ? () => { const n = soCot(); if (vt + n < ids.length) toiHinh(vt + n, true); } : k === 'ArrowUp' ? () => { const n = soCot(); if (vt >= n) toiHinh(vt - n, true); }
        : (k === 'Enter' && !o) || k === 'e' ? () => setHop({ k: 'hinh', id: hien.id })
        : k === ' ' && !o && !trash ? () => chonThe(hien.id, { ctrl: true, shift: false })
        : null;
      if (run) { e.preventDefault(); run(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  // ---- các mảnh giao diện ----
  const nLoc = Object.values(loc).filter(Boolean).length, daLoc = nLoc > 0 || !!q, nChuaXep = toc.chuaXep.reduce((s, x) => s + x.n, 0);
  const cha = duong(at?.cha ?? null), hits = useMemo(() => timMuc(toc, q).slice(0, 4), [toc, q]);
  const buocMuc = (m: Muc | null, next: boolean) => { const what = next ? 'Mục kế' : 'Mục trước', mui = <span className={next ? undefined : 'lf'} aria-hidden="true"><IcChev size={14} /></span>; return <button type="button" disabled={!m} onClick={() => diMuc(m)} title={m ? `${what}: ${m.name} (phím ${next ? ']' : '['})` : undefined} aria-label={m ? `${what}: ${m.name}` : what}>{!next && mui}{m && <span className="kh2-ke">{m.no || m.name}</span>}{next && mui}</button>; };
  const cot = st?.co && <KhoCot toc={toc} at={un ? null : at} tong={st.hinh} onMuc={diMuc} loc={loc} onLoc={setLoc}
    chuaXep={{ n: nChuaXep, on: un, onPick: () => { setUn(!un); setNode(null); setTrash(false); setXem(null); } }}
    ngan={docked ? undefined : { onClose: dongNgan, chan: <button type="button" className="ch-btn pri" onClick={dongNgan}>Xem {nf.format(res.tong)} hình</button> }} />;
  const tieuDe = trash ? { no: '', ten: 'Thùng rác' } : un ? { no: '', ten: 'Chưa phân loại' } : at ? { no: at.no, ten: at.ten } : { no: '', ten: 'Hình TikZ' };
  const tongMuc = trash ? st?.thung_rac ?? 0 : un ? nChuaXep : at?.dem ?? st?.hinh ?? 0;
  const pState = ids.length > 0 && ids.every((x) => picked.has(x)) ? 'all' : picked.size ? 'some' : '';

  return (
    <>
      <div ref={box} className={`ch kh2${w < 900 ? ' is-nar' : ''}`}>
        <header className={`ch-head${picked.size ? ' has-sel' : ''}`}>
          <div className="ch-ti">
            <div><h1 title={at?.name}>{tieuDe.no && <span>{tieuDe.no}. </span>}{tieuDe.ten}</h1></div>
            <p role="status">
              {!desktop || !st?.co ? null : <>
                {!un && at && (trash || cha.length > 0) && <span className="wh">{(trash ? duong(at) : cha).map((m) => m.no || m.name).join(', ')}</span>}
                <span>{daLoc || (trash && at) ? <><b>{nf.format(res.tong)}</b> trong {nf.format(tongMuc)} hình</> : `${nf.format(tongMuc)} hình${at || un || trash ? '' : ' trong kho'}`}</span>
                {daLoc && <button type="button" className="ch-lk" onClick={boLoc}>Bỏ lọc</button>}
              </>}
            </p>
          </div>
          {picked.size > 0 ? (
            <div className="ch-sel" role="region" aria-label="Thao tác với các hình đã chọn">
              <b>{picked.size} hình đã chọn</b>
              <Drop label="Chuyển tới mục" className="ch-btn" align="right" value="" rows={toc.ds.map((m) => ({ id: m.id, label: tenDu(m), count: m.dem }))} onPick={(to) => void chuyen([...picked], to)}>Chuyển tới mục<Down /></Drop>
              <button type="button" className="ch-btn dan" onClick={() => void xoa([...picked], true)}><IcTrash size={15} />Vào thùng rác</button>
              <button type="button" className="ch-btn" onClick={() => setSelection(NO_SELECTION)} title="Phím Esc">Bỏ chọn</button>
            </div>
          ) : <>
            {(truoc || ke) && <span className="ch-pn" role="group" aria-label="Sang mục trước, mục kế">{buocMuc(truoc, false)}{buocMuc(ke, true)}</span>}
            {desktop && (trash || !!st?.thung_rac) && <button type="button" className="ch-btn" aria-pressed={trash} onClick={() => { setTrash(!trash); setUn(false); setXem(null); }}>{trash ? 'Về kho hình' : <><IcTrash size={15} />Thùng rác <em>{nf.format(st!.thung_rac)}</em></>}</button>}
            {desktop && st?.co && <>
              <Menu label={<>Sửa mục<Down /></>} title="Thêm, đổi tên, xoá mục">
                <Item onClick={() => setHop({ k: 'them' })}>{at && !un ? `Thêm mục trong ${at.no || at.name}…` : 'Thêm mục ngoài cùng…'}</Item>
                <Item disabled={!at || un} onClick={() => setHop({ k: 'ten' })}>Đổi tên mục đang xem…</Item>
                <hr />
                <Item danger disabled={!at || un} title="Chỉ xoá được mục trống" onClick={() => void xoaMuc(at!)}>Xoá mục đang xem…</Item>
              </Menu>
              <Menu label={<>Công cụ<Down /></>}>
                <Item onClick={() => setHop({ k: 've' })} title="Hình phẳng, không gian, đồ thị, bảng biến thiên, biểu đồ">Vẽ hình mới…</Item>
                <hr />
                <Item onClick={() => setHop({ k: 'quet' })} title="Dịch thử mọi hình chưa dịch, ghi Dịch được hoặc Dịch lỗi">Dịch thử cả kho…</Item>
                <Item onClick={() => setHop({ k: 'giong' })} title="Các hình chỉ khác số liệu, khoảng trắng, chú thích">Tìm hình giống nhau…</Item>
              </Menu>
            </>}
            <button type="button" className="ch-btn pri" disabled={!desktop || !st?.co || !toc.ds.length} onClick={() => setHop({ k: 'hinh', id: null })} title="Đang xem mục nào thì hình mới vào mục đó"><IcPlus />Thêm hình</button>
          </>}
        </header>

        {!desktop && <p className="ch-warn" role="status"><b>Chỉ có trên app Windows.</b> Kho hình lưu tệp riêng trên máy và dịch hình bằng TeX Live nên không dùng được ở bản xem thử trên trình duyệt.</p>}
        {err && <p className="ch-warn" role="alert"><b>Chưa đọc được kho hình.</b> {err} <button type="button" className="ch-lk" onClick={() => { setErr(null); reloadMeta(); load(); }}>Thử lại</button></p>}
        {desktop && !st && !err && <div className="ch-panes" aria-busy="true"><div className="ch-pane ch-toc" /><div className="ch-pane ch-list"><div className="kh2-pane"><Cho /></div></div></div>}
        {desktop && st && !st.co && (
          <div className="kh2-first">
            <div className="ch-empty" role="status"><h2>Kho hình chưa có hình nào</h2><p>Nạp kho hình MathHub (tệp .db) một lần là có đủ để tìm và dùng. Tệp gốc chỉ được đọc, không bị sửa.</p></div>
            <KhoHinhPanel onDone={() => changed()} />
          </div>
        )}

        {desktop && st?.co && (
          <div className={`ch-panes${rong && hien ? ' has-det' : ''}`}>
            {docked && cot}
            {drawer && !docked && <><div className="ch-scrim" onClick={dongNgan} />{cot}</>}
            <section className="ch-pane ch-list" aria-label="Danh sách hình">
              <div className="ch-l1">
                <button ref={nutCot} type="button" className="ch-btn ic" aria-expanded={docked || drawer} onClick={() => (slim ? setDrawer(true) : setCtxHidden(!an))} title={slim ? 'Mở cột chọn mục và lọc hình' : `${an ? 'Hiện' : 'Ẩn'} cột chọn mục (Ctrl B)`} aria-label={docked ? 'Ẩn cột chọn mục' : 'Chọn mục'}><IcColumn size={17} />{!docked && <><span>Chọn mục</span>{nLoc > 0 && <i>{nLoc}</i>}</>}</button>
                <label className="ch-find">
                  <IcSearch size={16} /><span className="sr-only">Tìm hình hoặc mục</span>
                  <input ref={tim} type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Tìm hình, không cần gõ dấu" title="Tìm theo tên, chủ đề, chương (phím /)" onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); toiHinh(vt, true); } }} />
                </label>
              </div>
              {res.muc.length > 0 && !trash && (
                <div className="ch-qt">
                  <label className="ch-cb" title="Chọn hoặc bỏ chọn các hình ở trang này"><input type="checkbox" checked={pState === 'all'} ref={(el) => { if (el) el.indeterminate = pState === 'some'; }} onChange={() => setSelection(pState === 'all' ? NO_SELECTION : selectAll(ids))} />Chọn trang</label>
                  {q && at && <><span className="ch-sp" /><button type="button" className="ch-lk" onClick={() => diMuc(null)}>Tìm trong cả kho</button></>}
                </div>
              )}
              {hits.length > 0 && !trash && <div className="ch-hits"><h2>Mục khớp “{q.trim()}”</h2>{hits.map((m) => <button key={m.id} type="button" className="ch-pr" onClick={() => { setText(''); setQ(''); diMuc(m); }} title={tenDu(m)}>{m.no && <b>{m.no}</b>}<span>{m.ten}{m.cha && <small>{duong(m.cha).map((x) => x.no || x.name).join(', ')}</small>}</span><em>{nf.format(m.dem)}</em></button>)}</div>}
              <div className={`kh2-pane${loading ? ' cho' : ''}`} ref={pane} aria-busy={loading}>
                {loading && !res.muc.length && <Cho />}
                {!loading && !res.tong && (
                  <div className="ch-empty" role="status">
                    <h2>{daLoc ? 'Không có hình nào khớp' : trash ? 'Thùng rác trống' : 'Mục này chưa có hình nào'}</h2>
                    <div>
                      {daLoc && <button type="button" className="ch-btn" onClick={boLoc}>Bỏ lọc</button>}
                      {(at || un) && <button type="button" className="ch-btn" onClick={() => diMuc(null)}>{q ? 'Tìm trong cả kho' : 'Xem cả kho'}</button>}
                    </div>
                  </div>
                )}
                {res.muc.length > 0 && <div className="kh2-grid" role="group" aria-label="Các hình">{res.muc.map((m) => <The key={m.id} m={m} h={full.get(m.id)} xem={rong && m === hien} dung={m === hien} chon={!trash && picked.has(m.id)} rac={trash} act={act} />)}</div>}
              </div>
              {res.muc.length > 0 && (
                <div className="ch-lf">
                  <span>{nf.format(cur * PER_PAGE + 1)}–{nf.format(cur * PER_PAGE + res.muc.length)} trong {nf.format(res.tong)}</span>
                  <span className="ch-sp" />
                  {pages > 1 && <>
                    <button type="button" className="ch-ib lf" disabled={cur === 0} onClick={() => setPage(cur - 1)} title="Trang trước (PageUp)" aria-label="Trang trước"><IcChev size={14} /></button>
                    <label className="ch-pj"><input key={cur} type="number" min={1} max={pages} defaultValue={cur + 1} aria-label={`Trang, từ 1 tới ${pages}`} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                      onBlur={(e) => { const n = Math.round(Number(e.target.value)); if (n >= 1 && n <= pages && n !== cur + 1) setPage(n - 1); else e.target.value = String(cur + 1); }} />/ {nf.format(pages)}</label>
                    <button type="button" className="ch-ib" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)} title="Trang sau (PageDown)" aria-label="Trang sau"><IcChev size={14} /></button>
                  </>}
                </div>
              )}
            </section>
            {rong && hien && <KhoChiTiet m={hien} h={full.get(hien.id)} muc={toc.by.get(hien.node_id) ?? null} stt={cur * PER_PAGE + vt + 1} tong={res.tong} dau={cur === 0 && vt === 0} cuoi={cur >= pages - 1 && vt >= ids.length - 1}
              onStep={buoc} onMuc={diMuc} onSua={() => setHop({ k: 'hinh', id: hien.id })} onVe={() => setHop({ k: 'hinh', id: hien.id, ve: true })} onXoa={(di) => void xoa([hien.id], di)} onResult={dichXong} toast={toast} />}
          </div>
        )}
      </div>

      {hop?.k === 'hinh' && <DlgHost><HinhDialog id={hop.id} veNgay={hop.ve} toc={toc} defaultNode={at?.id ?? null} onClose={() => setHop(null)} onChanged={() => changed(hop.id ? [hop.id] : [])} /></DlgHost>}
      {hop?.k === 'them' && <DlgHost><NutDialog mode="them" name="" onClose={() => setHop(null)} onSave={async (name) => { await khoNutThem(at?.id ?? toc.rootId, name); setHop(null); reloadMeta(); toast('Đã thêm mục.'); }} /></DlgHost>}
      {hop?.k === 'ten' && at && <DlgHost><NutDialog mode="ten" name={at.name} onClose={() => setHop(null)} onSave={async (name) => { await khoNutDoiTen(at.id, name); setHop(null); changed(); toast('Đã đổi tên mục.'); }} /></DlgHost>}
      {hop?.k === 'quet' && <DlgHost><KhoQuetNen onClose={() => setHop(null)} onChanged={() => changed()} /></DlgHost>}
      {hop?.k === 'giong' && <DlgHost><KhoHinhGiong onClose={() => setHop(null)} onChanged={() => changed()} /></DlgHost>}
      {hop?.k === 've' && <VeHinhChen nut="Lưu vào Kho" onThoi={() => setHop(null)} onXong={(code) => setHop({ k: 'luu', code })} />}
      {hop?.k === 'luu' && <DlgHost><KhoSaveDialog latex={hop.code} stem="" name="" onClose={() => setHop(null)} onDone={(m) => { setHop(null); toast(m); changed(); }} /></DlgHost>}
    </>
  );
}
