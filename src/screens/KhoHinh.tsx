// Màn Kho hình TikZ (bước 2): cây Lớp › Chương › Bài, ô tìm không dấu, lọc loại/lớp/trạng thái dịch, lưới ảnh thu nhỏ vẽ khi cuộn tới,
// cửa sổ xem hình (mã, sao chép, sửa, xoá vào thùng rác/khôi phục), thêm hình mới, quản lý mục cây.
// Dữ liệu ở tệp riêng kho-hinh.db (Rust khohinh.rs), tách khỏi ngân hàng câu hỏi. Nguồn MathHub chỉ nằm trên máy.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../app-context';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ExamTree } from '../components/ExamTree';
import { KhoHinhPanel } from '../components/KhoHinhPanel';
import { KhoThumb, type ThumbResult } from '../components/KhoThumb';
import { KhoHinhGiong, KhoQuetNen } from '../components/KhoCongCu';
import { KhoSaveDialog } from '../components/KhoDialogs';
import { VeHinhChen } from './VeHinh';
import { startDrag } from '../lib/examdrag';
import { NO_SELECTION, clickSelect, pruneSelection, runBatch, selectAll, type Selection } from '../lib/examselect';
import { IcPlus, IcSearch, IcTree } from '../components/Icons';
import {
  KHO_LOAI, khoCay, khoDatTrangThai, khoLay, khoNutDoiTen, khoNutThem, khoNutXoa, khoSua, khoThem, khoTim, khoTrangThai, khoXoa, loaiText,
  type KhoHinh, type KhoKetQua, type KhoMuc, type KhoNut, type KhoTrangThai,
} from '../lib/khohinh';
import { isDesktop } from '../lib/platform';
import type { ExamNode } from '../lib/examtree';

const nf = new Intl.NumberFormat('vi-VN');
const msg = (e: unknown) => (e instanceof Error ? e.message : typeof e === 'string' ? e : JSON.stringify(e));
const PER_PAGE = 48;
const LOP = ['10', '11', '12'];
/** nhãn ngắn cho dãy lọc và thẻ hình; hộp sửa vẫn dùng tên đầy đủ */
const LOAI_NGAN: Record<string, string> = { ...KHO_LOAI, '3d': 'Không gian', 'tkz-euclide': 'Hình học' };
const STATUS_TEXT: Record<string, string> = { chua: 'Chưa dịch', ok: 'Dịch được', loi: 'Dịch lỗi' };

/** Cây phẳng từ Rust → cây hiển thị. Gốc duy nhất (tên thư viện) được bỏ qua; mục sâu từ cấp 3 coi như "bài". */
function buildTree(ns: readonly KhoNut[]): { tree: ExamNode[]; rootId: string | null } {
  const kids = new Map<string | null, KhoNut[]>();
  for (const n of ns) { const k = n.parent_id ?? null; const a = kids.get(k); if (a) a.push(n); else kids.set(k, [n]); }
  const build = (n: KhoNut, depth: number): ExamNode => ({
    key: n.id, label: n.name, kind: depth === 0 ? 'grade' : depth === 1 ? 'chapter' : 'lesson', count: n.dem,
    children: (kids.get(n.id) ?? []).map((c) => build(c, depth + 1)),
  });
  const roots = kids.get(null) ?? [];
  if (roots.length === 1) return { tree: (kids.get(roots[0].id) ?? []).map((c) => build(c, 0)), rootId: roots[0].id };
  return { tree: roots.map((r) => build(r, 0)), rootId: null };
}

const chua = (n: ExamNode, key: string): boolean => n.key === key || n.children.some((c) => chua(c, key));

/** Danh sách mục dạng phẳng có thụt đầu dòng (cho ô chọn mục). */
function flat(tree: readonly ExamNode[], depth = 0): { id: string; label: string }[] {
  return tree.flatMap((n) => [{ id: n.key, label: `${' '.repeat(depth)}${n.label}` }, ...flat(n.children, depth + 1)]);
}

function Modal({ title, onClose, wide, children, foot }: { title: React.ReactNode; onClose(): void; wide?: boolean; children: React.ReactNode; foot?: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.cfm')) { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <>
      <div className="qm-scrim" onClick={onClose} />
      <div className={`qm xm${wide ? '' : ' xm-sm'}`} role="dialog" aria-modal="true">
        <div className="qm-head"><div className="xm-title">{title}</div><button type="button" className="btn btn-sm qm-x" aria-label="Đóng (Esc)" onClick={onClose}>✕</button></div>
        <div className="qm-body">{children}</div>
        {foot && <div className="qm-foot">{foot}</div>}
      </div>
    </>
  );
}

/** Bọc các hộp thoại của màn: đưa tiêu điểm vào hộp, giữ phím Tab trong hộp trên cùng, đóng xong trả tiêu điểm về chỗ cũ. */
function DlgHost({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = ref.current, old = document.activeElement as HTMLElement | null;
    const top = () => [...(host?.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]') ?? [])].pop();
    const stops = (d: HTMLElement) => [...d.querySelectorAll<HTMLElement>('button, input, select, textarea, summary, [tabindex="0"]')].filter((e) => !e.matches(':disabled') && e.getClientRects().length > 0);
    const d0 = top();
    if (d0 && !d0.contains(document.activeElement)) { const l = stops(d0); (l.find((e) => e.matches('input, textarea')) ?? l[0])?.focus(); }
    const k = (e: KeyboardEvent) => {
      const d = e.key === 'Tab' ? top() : undefined;
      if (!d) return;
      const l = stops(d), i = l.indexOf(document.activeElement as HTMLElement);
      if (!l.length) { e.preventDefault(); return; }
      if (i < 0 || (e.shiftKey ? i === 0 : i === l.length - 1)) { e.preventDefault(); l[e.shiftKey ? l.length - 1 : 0].focus(); }
    };
    document.addEventListener('keydown', k);
    return () => { document.removeEventListener('keydown', k); if (old?.isConnected) old.focus(); };
  }, []);
  return <div className="kh2-dlg" ref={ref}>{children}</div>;
}

/** Nút mở bảng nhỏ (menu Công cụ, ô Lọc): bấm ra ngoài hoặc Esc thì đóng, mũi tên lên/xuống đi qua các dòng menu. */
function Pop({ label, on, disabled, menu, title, children }: { label: string; on?: boolean; disabled?: boolean; menu?: boolean; title?: string; children(close: () => void): React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    ref.current?.querySelector<HTMLElement>('.kh2-pop button, .kh2-pop select')?.focus();
    const m = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); return; }
      if (!menu || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
      e.preventDefault();
      const l = [...(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
      l[(l.indexOf(document.activeElement as HTMLElement) + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length]?.focus();
    };
    document.addEventListener('mousedown', m); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', m); document.removeEventListener('keydown', k); };
  }, [open, menu]);
  return (
    <span className="xl-menu" ref={ref}>
      <button ref={btn} type="button" className={`btn${menu ? ' kh2-quiet' : ''}${on ? ' on' : ''}`} disabled={disabled} title={title} aria-haspopup={menu ? 'menu' : 'dialog'} aria-expanded={open} onClick={() => setOpen(!open)}>{label} ▾</button>
      {open && <span className={`more-menu kh2-pop${menu ? ' xl-pop' : ''}`} role={menu ? 'menu' : 'dialog'} aria-label={label}>{children(() => { setOpen(false); btn.current?.focus(); })}</span>}
    </span>
  );
}

/** Xem / sửa một hình, hoặc thêm hình mới (id = null). */
function HinhDialog({ id, nodes, defaultNode, onClose, onChanged }: { id: string | null; nodes: { id: string; label: string }[]; defaultNode: string | null; onClose(): void; onChanged(): void }) {
  const { toast } = useApp();
  const moi = id === null;
  const [h, setH] = useState<KhoHinh | null>(null);
  const [f, setF] = useState({ title: '', code: '', extra: '', grades: '', topics: '', kind: '', node: defaultNode ?? nodes[0]?.id ?? '' });
  const [shown, setShown] = useState({ code: '', extra: '' });
  const [again, setAgain] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<ThumbResult | null>(null);
  const [askBo, setAskBo] = useState(false), [ve, setVe] = useState<'' | 'mo' | 'xong'>('');

  useEffect(() => {
    if (id === null) return;
    khoLay(id).then((x) => {
      if (!x) { setErr('Hình này không còn trong kho.'); return; }
      setH(x);
      setF({ title: x.title, code: x.code, extra: x.extra_preamble, grades: x.grades, topics: x.topics, kind: x.kind, node: x.node_id });
      setShown({ code: x.code, extra: x.extra_preamble });
    }).catch((e) => setErr(msg(e)));
  }, [id]);

  const dirty = moi ? !!f.code.trim() : !!h && (f.title !== h.title || f.code !== h.code || f.extra !== h.extra_preamble || f.grades !== h.grades || f.topics !== h.topics || f.kind !== h.kind || f.node !== h.node_id);
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setErr(null);
    try { await fn(); } catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  };
  const save = () => run(async () => {
    if (moi) {
      await khoThem({ node_id: f.node, title: f.title, code: f.code, extra_preamble: f.extra, grades: f.grades, topics: f.topics, kind: f.kind || null });
      toast('Đã thêm hình vào kho.');
    } else if (id) {
      await khoSua(id, { title: f.title, code: f.code, extra_preamble: f.extra, grades: f.grades, topics: f.topics, kind: f.kind, node_id: f.node });
      toast('Đã lưu hình.');
    }
    onChanged(); onClose();
  });
  const del = (xoa: boolean) => run(async () => {
    if (!id) return;
    await khoXoa([id], xoa);
    toast(xoa ? 'Đã chuyển hình vào thùng rác của kho. Khôi phục được ở nút “Thùng rác”.' : 'Đã khôi phục hình.');
    onChanged(); onClose();
  });
  const copy = async () => {
    try { await navigator.clipboard.writeText(f.code); toast('Đã sao chép mã hình.'); } catch { toast('Không sao chép được tự động. Bôi đen mã rồi Ctrl+C.'); }
  };
  const thoat = () => { if (busy) return; if (dirty && !h?.da_xoa) setAskBo(true); else onClose(); };
  const draw = () => { setShown({ code: f.code, extra: f.extra }); setAgain((n) => n + 1); };

  // cất hộp thoại đi khi đang vẽ: lớp của nó cao hơn màn vẽ và nó cũng nghe phím Esc
  if (ve === 'mo') return <VeHinhChen ma={f.code} nut="Lấy mã này" onThoi={() => setVe('xong')} onXong={(code) => { setVe('xong'); setF({ ...f, code }); setShown({ code, extra: f.extra }); setAgain((n) => n + 1); }} />;
  return (<>
    <Modal wide onClose={thoat} title={<b className="kh2-dlg-t">{moi ? 'Thêm hình vào kho' : h ? h.title : 'Đang đọc…'}</b>}
      foot={<>
        {!moi && h && (h.da_xoa
          ? <button type="button" className="btn btn-sm" disabled={busy} onClick={() => del(false)}>Khôi phục từ thùng rác</button>
          : <button type="button" className="btn btn-sm btn-danger-soft" disabled={busy} onClick={() => del(true)}>Chuyển vào thùng rác</button>)}
        <span className="qm-nav">
          <button type="button" className="btn btn-sm" onClick={() => void copy()}>Sao chép mã</button>
          <button type="button" className="btn btn-sm btn-accent" disabled={busy || !dirty || (!moi && !!h?.da_xoa)} onClick={() => void save()}>{moi ? 'Thêm vào kho' : 'Lưu thay đổi'}</button>
        </span>
      </>}>
      {err && <div className="note bad" role="alert"><div className="note-body">{err}</div></div>}
      {(moi || h) && (
        <div className="kh-dlg">
          <div className="kh-dlg-view">
            {shown.code.trim()
              ? <KhoThumb key={`${id ?? 'moi'}`} id={id ?? 'moi'} code={shown.code} defs={shown.extra} big again={again} onResult={setRes} />
              : <div className="kh-thumb big"><span className="kh-thumb-wait">Dán mã TikZ rồi bấm “Vẽ thử”</span></div>}
            <div className="head-actions">
              <button type="button" className="btn btn-sm" disabled={!f.code.trim()} onClick={draw}>Vẽ thử</button>
              {!h?.da_xoa && <button type="button" className="btn btn-sm" title="Mở hình này trong màn Vẽ hình để kéo điểm, thêm nét, đổi chữ" autoFocus={ve === 'xong'} onClick={() => setVe('mo')}>{f.code.trim() ? 'Sửa bằng công cụ vẽ' : 'Vẽ bằng công cụ'}</button>}
              {res && <span className={`kh-chip ${res.ok ? 'ok' : 'bad'}`}>{res.ok ? 'Dịch được' : 'Dịch lỗi'}</span>}
              {!moi && h && <span className="xl-meta">{h.nguon === 'nguoi-dung' ? 'Hình bạn thêm' : 'Từ kho MathHub'}{h.edited ? ' · đã sửa' : ''}{h.da_xoa ? ' · đang ở thùng rác' : ''}</span>}
            </div>
          </div>
          <div className="kh-dlg-form">
            <label className="xm-field">Tên hình <input className="xl-in" value={f.title} maxLength={200} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
            <label className="xm-field">Mục
              <select className="xl-in" value={f.node} onChange={(e) => setF({ ...f, node: e.target.value })}>
                {nodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
              </select>
            </label>
            <div className="kh-row2">
              <label className="xm-field">Loại
                <select className="xl-in" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
                  {moi && <option value="">Tự nhận theo mã</option>}
                  {Object.entries(KHO_LOAI).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </label>
              <label className="xm-field">Lớp <input className="xl-in" value={f.grades} placeholder="10, 11, 12" maxLength={40} onChange={(e) => setF({ ...f, grades: e.target.value })} /></label>
            </div>
            <label className="xm-field">Chủ đề (cách nhau bằng dấu phẩy) <input className="xl-in" value={f.topics} onChange={(e) => setF({ ...f, topics: e.target.value })} /></label>
            <label className="xm-field">Mã TikZ
              <textarea className="xl-in kh-code" value={f.code} spellCheck={false} rows={11} onChange={(e) => setF({ ...f, code: e.target.value })} />
            </label>
            <details>
              <summary>Khai báo bổ sung (gói, thư viện TikZ riêng của hình){f.extra.trim() ? ' · có' : ''}</summary>
              <textarea className="xl-in kh-code" value={f.extra} spellCheck={false} rows={4} onChange={(e) => setF({ ...f, extra: e.target.value })} />
            </details>
            {!moi && h && h.err && <p className="xl-meta">Lần dịch trước báo: {h.err}</p>}
          </div>
        </div>
      )}
    </Modal>
    {askBo && (
      <ConfirmDialog title="Bỏ các thay đổi chưa lưu?" confirmLabel="Bỏ thay đổi" cancelLabel="Sửa tiếp" danger onCancel={() => setAskBo(false)} onConfirm={onClose}>
        <p>{moi ? 'Hình này chưa được thêm vào kho.' : 'Những gì vừa sửa ở hình này chưa được lưu.'}</p>
      </ConfirmDialog>
    )}
  </>);
}

/** Thêm mục con hoặc đổi tên một mục. */
function NutDialog({ mode, name, onClose, onSave }: { mode: 'them' | 'ten'; name: string; onClose(): void; onSave(name: string): Promise<void> }) {
  const [v, setV] = useState(name);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const go = async () => { if (busy) return; setBusy(true); setErr(null); try { await onSave(v); } catch (e) { setErr(msg(e)); } finally { setBusy(false); } };
  return (
    <Modal onClose={onClose} title={<b>{mode === 'them' ? 'Thêm mục' : 'Đổi tên mục'}</b>} foot={<span className="qm-nav">
      <button type="button" className="btn btn-outline" onClick={onClose}>Huỷ</button>
      <button type="button" className="btn btn-accent" disabled={busy || !v.trim()} onClick={() => void go()}>{mode === 'them' ? 'Thêm mục' : 'Lưu tên'}</button>
    </span>}>
      <label className="xm-field">Tên mục <input className="xl-in" autoFocus value={v} maxLength={120} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void go(); }} /></label>
      {err && <p className="xl-meta" role="alert" style={{ color: 'var(--danger)' }}>{err}</p>}
    </Modal>
  );
}

/** khung chờ lúc đang đọc kho */
const Cho = () => <div className="kh2-grid kh2-cho" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} />)}</div>;

export function KhoHinhScreen() {
  const { toast } = useApp();
  const desktop = isDesktop();
  const [st, setSt] = useState<KhoTrangThai | null>(null);
  const [cay, setCay] = useState<KhoNut[]>([]);
  const [node, setNode] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<string | null>(null);
  const [lop, setLop] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [trash, setTrash] = useState(false);
  const [page, setPage] = useState(0);
  const [res, setRes] = useState<KhoKetQua>({ tong: 0, muc: [] });
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState<{ id: string | null } | null>(null);
  const [nutDlg, setNutDlg] = useState<null | 'them' | 'ten'>(null);
  const [askNut, setAskNut] = useState(false);
  /** lớp đang mở ở mục lục; ngăn mục lục khi cửa sổ hẹp; đang gõ ô tìm mục thì hiện cây đủ mọi lớp */
  const [tab, setTab] = useState<string | null>(null);
  const [treeOpen, setTreeOpen] = useState(false);
  const [treeQ, setTreeQ] = useState('');
  const sideRef = useRef<HTMLElement>(null);
  const treeBtn = useRef<HTMLButtonElement>(null);
  const paneRef = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<null | 'quet' | 'giong' | 've'>(null), [veXong, setVeXong] = useState<string | null>(null);
  /** hình đang chọn (Ctrl/Shift+bấm), để chuyển mục / bỏ vào thùng rác hàng loạt hoặc kéo cả nhóm vào mục ở cây */
  const [selection, setSelection] = useState<Selection>(NO_SELECTION);
  const [moveTo, setMoveTo] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [codes, setCodes] = useState<ReadonlyMap<string, { code: string; defs: string }>>(new Map());

  const { tree, rootId } = useMemo(() => buildTree(cay), [cay]);
  const nodes = useMemo(() => flat(tree), [tree]);
  const nodeName = useMemo(() => cay.find((n) => n.id === node)?.name ?? null, [cay, node]);

  // Vài mục ngoài cùng (Lớp 10/11/12) thì thành nút chuyển; một mục hay quá nhiều mục thì giữ cây đầy đủ.
  const root = tree.length >= 2 && tree.length <= 5
    ? (node && tree.find((r) => chua(r, node))) || tree.find((r) => r.key === tab) || tree.find((r) => /12/.test(r.label)) || tree[0]
    : null;
  const shownTree = useMemo<ExamNode[]>(() => (!root || treeQ.trim() ? tree : [{ ...root, label: `Toàn bộ ${root.label}`, kind: 'group', children: [] }, ...root.children]), [root, tree, treeQ]);
  const pickNode = (k: string | null) => { if (root) setTab(root.key); setNode(k); setTreeOpen(false); };

  useEffect(() => {
    if (!treeOpen) return;
    sideRef.current?.querySelector<HTMLElement>('button, input')?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.qm, .cfm')) { setTreeOpen(false); treeBtn.current?.focus(); } };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [treeOpen]);

  const reloadMeta = useCallback(() => {
    khoTrangThai().then(setSt).catch((e) => setErr(msg(e)));
    khoCay().then(setCay).catch((e) => setErr(msg(e)));
  }, []);
  useEffect(() => { if (desktop) reloadMeta(); }, [desktop, reloadMeta]);
  // ô tìm: chờ ngừng gõ 250 ms
  useEffect(() => { const t = window.setTimeout(() => setQ(text), 250); return () => window.clearTimeout(t); }, [text]);
  useEffect(() => { setPage(0); }, [q, node, kind, lop, status, trash]);
  useEffect(() => { if (paneRef.current) paneRef.current.scrollTop = 0; }, [page, q, node, kind, lop, status, trash]);

  const seq = useRef(0);
  const load = useCallback(() => {
    if (!desktop) return;
    const my = ++seq.current;
    setLoading(true);
    khoTim({ q, node, kind, lop, status, thungRac: trash, offset: page * PER_PAGE, limit: PER_PAGE })
      .then((r) => { if (my === seq.current) { setRes(r); setErr(null); } })
      .catch((e) => { if (my === seq.current) setErr(msg(e)); })
      .finally(() => { if (my === seq.current) setLoading(false); });
  }, [desktop, q, node, kind, lop, status, trash, page]);
  useEffect(() => { load(); }, [load]);

  // mã của các hình đang hiện (ảnh thu nhỏ cần mã đầy đủ; danh sách tìm chỉ trả thông tin nhẹ)
  useEffect(() => {
    let dead = false;
    const need = res.muc.filter((m) => !codes.has(m.id));
    if (!need.length) return;
    Promise.all(need.map((m) => khoLay(m.id))).then((hs) => {
      if (dead) return;
      setCodes((old) => { const n = new Map(old); for (const h of hs) if (h) n.set(h.id, { code: h.code, defs: h.extra_preamble }); return n; });
    }).catch(() => undefined);
    return () => { dead = true; };
  }, [res, codes]);

  // kết quả dịch thử ghi về kho theo lô (mỗi 1,5 giây)
  const pend = useRef(new Map<string, { status: 'ok' | 'loi'; err: string }>());
  const timer = useRef<number | null>(null);
  const flush = useCallback(() => {
    timer.current = null;
    const items = [...pend.current].map(([id, v]) => ({ id, status: v.status, err: v.err }));
    pend.current.clear();
    if (items.length) void khoDatTrangThai(items).catch(() => undefined);
  }, []);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); flush(); }, [flush]);
  const onThumb = useCallback((r: ThumbResult) => {
    pend.current.set(r.id, { status: r.ok ? 'ok' : 'loi', err: r.err });
    setRes((o) => ({ ...o, muc: o.muc.map((m) => (m.id === r.id ? { ...m, status: r.ok ? 'ok' : 'loi' } : m)) }));
    if (!timer.current) timer.current = window.setTimeout(flush, 1500);
  }, [flush]);

  const changed = () => {
    const id = open?.id; // hình vừa sửa: bỏ mã đã nhớ để ảnh thu nhỏ vẽ lại theo mã mới
    if (id) setCodes((old) => { const n = new Map(old); n.delete(id); return n; });
    reloadMeta(); load();
  };
  const resIds = useMemo(() => res.muc.map((m) => m.id), [res]);
  useEffect(() => { setSelection((s) => pruneSelection(s, new Set(resIds))); }, [resIds]);
  const nodeIds = useMemo(() => new Set(cay.map((n) => n.id)), [cay]);
  /** chuyển nhóm hình sang một mục (kéo-thả hoặc chọn ở ô "Chuyển tới") */
  const moveHinh = async (ids: string[], to: string) => {
    const mine = res.muc.filter((m) => ids.includes(m.id) && m.node_id !== to).map((m) => m.id);
    if (!mine.length) { toast('Các hình đã nằm ở mục này.'); return; }
    const r = await runBatch(mine, (id) => khoSua(id, { node_id: to }));
    setSelection(NO_SELECTION); setMoveTo('');
    changed();
    toast(r.failed.length ? `Chuyển được ${r.done.length}/${mine.length} hình (${r.failed[0].error}).` : `Đã chuyển ${r.done.length} hình tới “${cay.find((n) => n.id === to)?.name ?? to}”.`);
  };
  const trashPicked = async () => {
    const ids = [...selection.picked];
    if (!ids.length) return;
    try { await khoXoa(ids, true); setSelection(NO_SELECTION); changed(); toast(`Đã chuyển ${ids.length} hình vào thùng rác của kho (khôi phục được).`); } catch (e) { toast(msg(e)); }
  };
  const pages = Math.max(1, Math.ceil(res.tong / PER_PAGE));
  const cur = Math.min(page, pages - 1);
  // vừa chuyển/xoá hết hình của trang cuối thì lùi về trang còn hình
  useEffect(() => { if (!loading && page > pages - 1) setPage(pages - 1); }, [loading, page, pages]);
  const narrowed = !!(node || kind || q || lop || status);
  const sub = !st ? '' : trash ? `Thùng rác · ${nf.format(res.tong)} hình`
    : narrowed ? `${nodeName ? `${nodeName} · ` : ''}${nf.format(res.tong)} trong ${nf.format(st.hinh)} hình` : `${nf.format(st.hinh)} hình`;
  const nFilters = (kind ? 1 : 0) + (lop ? 1 : 0) + (status ? 1 : 0);
  const clearAll = () => { setText(''); setKind(null); setLop(null); setStatus(null); setNode(null); };
  const empty = st && !st.co;

  const addNode = async (name: string) => { await khoNutThem(node ?? rootId, name); setNutDlg(null); reloadMeta(); toast('Đã thêm mục.'); };
  const renameNode = async (name: string) => { if (!node) return; await khoNutDoiTen(node, name); setNutDlg(null); reloadMeta(); load(); toast('Đã đổi tên mục.'); };
  const delNode = async () => {
    setAskNut(false);
    if (!node) return;
    try { await khoNutXoa(node); setNode(null); reloadMeta(); toast('Đã xoá mục.'); } catch (e) { toast(msg(e)); }
  };

  return (
    <>
      <div className="kh2">
        <header className="page-head kh2-head">
          <h1>Hình TikZ</h1>
          <span className="kh2-sub" role="status" title={sub}>{desktop && st?.co ? sub : ''}</span>
          {desktop && st?.co && <button type="button" ref={treeBtn} className="btn kh2-tree-b" aria-expanded={treeOpen} onClick={() => setTreeOpen(!treeOpen)}><IcTree size={16} /> Mục lục</button>}
          <button type="button" className="btn kh2-quiet" aria-pressed={trash} disabled={!desktop || !st || (st.thung_rac === 0 && !trash)} onClick={() => setTrash(!trash)}>
            {trash ? '← Về kho hình' : `Thùng rác${st && st.thung_rac ? ` (${nf.format(st.thung_rac)})` : ''}`}
          </button>
          <Pop menu label="Công cụ" disabled={!desktop || !st?.co}>{(close) => <>
            <button type="button" role="menuitem" onClick={() => { close(); setTool('ve'); }}><b>Vẽ hình mới…</b><small>Hình phẳng, không gian, đồ thị, bảng biến thiên, biểu đồ</small></button>
            <button type="button" role="menuitem" onClick={() => { close(); setTool('quet'); }}><b>Quét nền: dịch thử cả kho</b><small>Ghi Dịch được / Dịch lỗi cho mọi hình chưa dịch</small></button>
            <button type="button" role="menuitem" onClick={() => { close(); setTool('giong'); }}><b>Tìm hình giống nhau</b><small>Chỉ khác số liệu, khoảng trắng, chú thích</small></button>
          </>}</Pop>
          <button type="button" className="btn btn-accent" disabled={!desktop || !st?.co || nodes.length === 0} onClick={() => setOpen({ id: null })}><IcPlus size={16} /> Thêm hình</button>
        </header>

        {!desktop && <div className="note warn xl-note" role="status"><div className="note-body"><b>Chỉ có trên app Windows</b><span>Kho hình lưu tệp riêng trên máy và dịch hình bằng TeX Live nên không dùng được ở bản xem thử trên trình duyệt.</span></div></div>}
        {err && <div className="note bad xl-note" role="alert"><div className="note-body"><b>Chưa đọc được kho hình</b><span>{err}</span></div><button type="button" className="btn btn-sm" onClick={() => { setErr(null); reloadMeta(); load(); }}>Thử lại</button></div>}
        {desktop && !st && !err && <div className="kh2-body" aria-busy="true"><div className="kh2-box kh2-side" /><div className="kh2-box kh2-main"><Cho /></div></div>}

        {desktop && empty && (
          <div className="kh2-first">
            <div className="empty" role="status"><b>Kho hình chưa có hình nào.</b><span>Nạp kho hình MathHub (tệp .db) một lần là có đủ để tìm và dùng. Tệp gốc chỉ được đọc, không bị sửa.</span></div>
            <KhoHinhPanel onDone={changed} />
          </div>
        )}

        {desktop && st?.co && (
          <div className="kh2-body">
            {treeOpen && <div className="kh2-scrim" onClick={() => setTreeOpen(false)} />}
            <aside ref={sideRef} className={`kh2-box kh2-side${treeOpen ? ' open' : ''}`} aria-label="Mục lục kho hình">
              {root && (
                <div className="seg kh2-tabs" role="group" aria-label="Lớp">
                  {tree.map((r) => <button key={r.key} type="button" data-node={r.key} title={r.label} aria-pressed={r.key === root.key} onClick={() => { setTab(r.key); setNode(r.key); }}>{r.label}</button>)}
                </div>
              )}
              <div className="kh2-tree">
                <ExamTree tree={shownTree} total={st.hinh} sel={node} showEmpty onShowEmpty={() => undefined} onPick={pickNode} onQuery={setTreeQ} allLabel="Tất cả hình" emptySwitch={false} treeLabel="Cây kho hình" />
              </div>
              <div className="kh2-acts" role="group" aria-label="Sửa mục lục">
                <button type="button" title={nodeName ? `Thêm mục con trong “${nodeName}”` : 'Thêm mục ở cấp ngoài cùng'} onClick={() => setNutDlg('them')}>+ Thêm mục</button>
                <button type="button" disabled={!node} title="Đổi tên mục đang chọn" onClick={() => setNutDlg('ten')}>Đổi tên</button>
                <button type="button" disabled={!node} title="Xoá mục đang chọn (chỉ xoá được mục trống)" onClick={() => setAskNut(true)}>Xoá</button>
              </div>
            </aside>

            <section className="kh2-box kh2-main" aria-label="Danh sách hình">
              <div className="kh2-bar">
                <label className="kh2-find">
                  <IcSearch size={16} />
                  <span className="sr-only">Tìm hình</span>
                  <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Tìm theo tên, không cần gõ dấu" title="Tìm theo tên, chủ đề, chương" />
                </label>
                <div className="seg kh2-kinds" role="group" aria-label="Loại hình">
                  <button type="button" aria-pressed={kind === null} onClick={() => setKind(null)}>Tất cả</button>
                  {['do-thi', 'tkz-euclide', '3d', 'bbt', 'khac'].map((k) => <button key={k} type="button" title={loaiText(k)} aria-pressed={kind === k} onClick={() => setKind(kind === k ? null : k)}>{LOAI_NGAN[k]}</button>)}
                </div>
                <Pop label={lop || status ? `Lọc (${(lop ? 1 : 0) + (status ? 1 : 0)})` : 'Lọc'} on={!!(lop || status)} title="Lọc theo lớp ghi trên hình, trạng thái dịch">{(close) => <>
                  <label>Lớp ghi trên hình
                    <select className="xl-in" value={lop ?? ''} onChange={(e) => setLop(e.target.value || null)}>
                      <option value="">Mọi lớp</option>{LOP.map((l) => <option key={l} value={l}>Lớp {l}</option>)}
                    </select>
                  </label>
                  <label>Trạng thái dịch
                    <select className="xl-in" value={status ?? ''} onChange={(e) => setStatus(e.target.value || null)}>
                      <option value="">Mọi trạng thái</option>{Object.entries(STATUS_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </label>
                  <button type="button" disabled={!nFilters && !text && !node} onClick={() => { clearAll(); close(); }}>Xoá mọi bộ lọc</button>
                </>}</Pop>
              </div>
              <div className={`kh2-pane${loading ? ' cho' : ''}`} ref={paneRef} aria-busy={loading}>
                {loading && res.muc.length === 0 && <Cho />}
                {!loading && res.tong === 0 && (
                  <div className="empty" role="status">
                    <b>{trash && !narrowed ? 'Thùng rác trống.' : nFilters || q || node ? 'Không có hình nào khớp.' : 'Chưa có hình nào.'}</b>
                    {(nFilters > 0 || !!q || !!node) && <button type="button" className="btn btn-sm" onClick={clearAll}>Xoá bộ lọc</button>}
                  </div>
                )}
                {res.muc.length > 0 && (
                  <div className="kh2-grid">
                    {res.muc.map((m: KhoMuc) => {
                      const c = codes.get(m.id);
                      return (
                        <div key={m.id} className={`kh2-cell${!trash && selection.picked.has(m.id) ? ' chon' : ''}`}>
                        {!trash && <input type="checkbox" aria-label={`Chọn hình ${m.title}`} checked={selection.picked.has(m.id)} onChange={() => undefined} onClick={(ev) => setSelection((s) => clickSelect(s, m.id, resIds, { ctrl: !ev.shiftKey, shift: ev.shiftKey }))} />}
                        <button type="button" className="kh2-card" title={`${m.title} · Ctrl+bấm: chọn nhiều · kéo vào mục ở cây để chuyển`}
                          onClick={(ev) => { if (!trash && (ev.ctrlKey || ev.metaKey || ev.shiftKey)) { setSelection((s) => clickSelect(s, m.id, resIds, { ctrl: ev.ctrlKey || ev.metaKey, shift: ev.shiftKey })); return; } setSelection(NO_SELECTION); setOpen({ id: m.id }); }}
                          onPointerDown={(ev) => {
                            if (!desktop || trash || ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
                            const group = selection.picked.has(m.id) && selection.picked.size > 1 ? [...selection.picked] : [m.id];
                            startDrag(ev.nativeEvent, group.length > 1 ? `${group.length} hình` : m.title, (k) => nodeIds.has(k), (k) => { void moveHinh(group, k); });
                          }}>
                          {c ? <KhoThumb id={m.id} code={c.code} defs={c.defs} onResult={trash ? undefined : onThumb} /> : <div className="kh-thumb"><span className="kh-thumb-wait" /></div>}
                          <span className="kh2-nm">
                            <b>{m.title}</b>
                            <small>{m.kind === '3d' ? loaiText(m.kind) : LOAI_NGAN[m.kind] ?? m.kind}{m.grades && ` · Lớp ${m.grades.split(',').map((x) => x.trim()).join(', ')}`}{m.status === 'loi' && <em> · Dịch lỗi</em>}</small>
                          </span>
                        </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              {!trash && selection.picked.size > 0 && (
                <div className="kh2-picked" role="toolbar" aria-label="Hình đang chọn">
                  <b>{selection.picked.size} hình đã chọn</b>
                  <select className="xl-in" value={moveTo} onChange={(e) => setMoveTo(e.target.value)} aria-label="Chuyển tới mục">
                    <option value="">Chuyển tới mục…</option>{nodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
                  </select>
                  <button type="button" className="btn btn-sm" disabled={!moveTo} onClick={() => { void moveHinh([...selection.picked], moveTo); }}>Chuyển</button>
                  <button type="button" className="btn btn-sm btn-danger-soft" onClick={() => { void trashPicked(); }}>Vào thùng rác</button>
                  <button type="button" className="btn btn-sm" onClick={() => setSelection(selectAll(resIds))}>Chọn hết trang</button>
                  <button type="button" className="btn btn-sm" onClick={() => setSelection(NO_SELECTION)}>Bỏ chọn</button>
                </div>
              )}
              {pages > 1 && (
                <nav className="pager" aria-label="Phân trang">
                  <button type="button" className="btn btn-sm" disabled={cur === 0} onClick={() => setPage(cur - 1)}>‹ Trước</button>
                  <span>Trang <b>{cur + 1}</b> / {nf.format(pages)}</span>
                  <button type="button" className="btn btn-sm" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>Sau ›</button>
                </nav>
              )}
            </section>
          </div>
        )}
      </div>

      {open && <DlgHost><HinhDialog id={open.id} nodes={nodes} defaultNode={node && nodes.some((n) => n.id === node) ? node : null} onClose={() => setOpen(null)} onChanged={changed} /></DlgHost>}
      {nutDlg === 'them' && <DlgHost><NutDialog mode="them" name="" onClose={() => setNutDlg(null)} onSave={addNode} /></DlgHost>}
      {nutDlg === 'ten' && <DlgHost><NutDialog mode="ten" name={nodeName ?? ''} onClose={() => setNutDlg(null)} onSave={renameNode} /></DlgHost>}
      {askNut && (
        <DlgHost><ConfirmDialog title="Xoá mục này?" confirmLabel="Xoá mục" cancelLabel="Giữ lại" onCancel={() => setAskNut(false)} onConfirm={() => void delNode()}>
          <p>Mục “{nodeName}” chỉ xoá được khi không còn mục con và không còn hình nào (kể cả trong thùng rác). Nếu còn, HEdu sẽ báo và không xoá gì.</p>
        </ConfirmDialog></DlgHost>
      )}
      {tool === 'quet' && <DlgHost><KhoQuetNen onClose={() => setTool(null)} onChanged={changed} /></DlgHost>}
      {tool === 've' && <VeHinhChen nut="Lưu vào Kho" onThoi={() => setTool(null)} onXong={(c) => { setTool(null); setVeXong(c); }} />}
      {veXong !== null && <DlgHost><KhoSaveDialog latex={veXong} stem="" name="" onClose={() => setVeXong(null)} onDone={(m) => { setVeXong(null); toast(m); changed(); }} /></DlgHost>}
      {tool === 'giong' && <DlgHost><KhoHinhGiong onClose={() => setTool(null)} onChanged={changed} /></DlgHost>}
    </>
  );
}
