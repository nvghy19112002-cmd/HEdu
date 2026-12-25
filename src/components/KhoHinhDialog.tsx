// Hộp thoại của màn Hình TikZ: xem và sửa một hình (hoặc thêm hình mới), thêm hay đổi tên một mục.
import { useEffect, useId, useRef, useState } from 'react';
import { useApp } from '../app-context';
import type { KhoToc } from '../lib/khocay';
import { KHO_LOAI, khoLay, khoSua, khoThem, khoXoa, type KhoHinh } from '../lib/khohinh';
import { VeHinhChen } from '../screens/VeHinh';
import { ConfirmDialog } from './ConfirmDialog';
import { KhoThumb, type ThumbResult } from './KhoThumb';

const msg = (e: unknown) => (e instanceof Error ? e.message : typeof e === 'string' ? e : JSON.stringify(e));

function Modal({ title, onClose, wide, children, foot }: { title: React.ReactNode; onClose(): void; wide?: boolean; children: React.ReactNode; foot?: React.ReactNode }) {
  const ten = useId();
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.cfm')) { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <>
      <div className="qm-scrim" onClick={onClose} />
      <div className={`qm xm${wide ? '' : ' xm-sm'}`} role="dialog" aria-modal="true" aria-labelledby={ten}>
        <div className="qm-head"><div className="xm-title" id={ten}>{title}</div><button type="button" className="btn btn-sm qm-x" aria-label="Đóng (Esc)" onClick={onClose}>✕</button></div>
        <div className="qm-body">{children}</div>
        {foot && <div className="qm-foot">{foot}</div>}
      </div>
    </>
  );
}

/** Bọc các hộp thoại của màn: đưa tiêu điểm vào hộp, giữ phím Tab trong hộp trên cùng, đóng xong trả tiêu điểm về chỗ cũ. */
export function DlgHost({ children }: { children: React.ReactNode }) {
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

/** Xem / sửa một hình, hoặc thêm hình mới (id = null). */
export function HinhDialog({ id, toc, defaultNode, veNgay, onClose, onChanged }: { id: string | null; toc: KhoToc; defaultNode: string | null; /** mở thẳng công cụ vẽ với mã của hình */ veNgay?: boolean; onClose(): void; onChanged(): void }) {
  const { toast } = useApp();
  const moi = id === null;
  const [h, setH] = useState<KhoHinh | null>(null);
  const [f, setF] = useState({ title: '', code: '', extra: '', grades: '', topics: '', kind: '', node: defaultNode ?? toc.ds[0]?.id ?? '' });
  const [shown, setShown] = useState({ code: '', extra: '' });
  const [again, setAgain] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<ThumbResult | null>(null);
  const [askBo, setAskBo] = useState(false), [ve, setVe] = useState<'' | 'mo' | 'xong'>(veNgay ? 'mo' : '');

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
  if (ve === 'mo' && !moi && !h && !err) return null; // chờ đọc mã rồi mới vào công cụ vẽ
  if (ve === 'mo' && (moi || h)) return <VeHinhChen ma={f.code} nut="Lấy mã này" onThoi={() => (veNgay && !dirty ? onClose() : setVe('xong'))} onXong={(code) => { setVe('xong'); setF({ ...f, code }); setShown({ code, extra: f.extra }); setAgain((n) => n + 1); }} />;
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
                {toc.ds.map((n) => <option key={n.id} value={n.id}>{'\u00a0\u00a0\u00a0'.repeat(n.cap)}{n.name}</option>)}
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
export function NutDialog({ mode, name, onClose, onSave }: { mode: 'them' | 'ten'; name: string; onClose(): void; onSave(name: string): Promise<void> }) {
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
