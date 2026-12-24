// Đọc đề, bước 2 Bố cục: khung AI khoanh trên từng trang; kéo cạnh, góc hoặc dùng bàn phím để chỉnh.
import { useEffect, useRef, useState } from 'react';
import { uid } from '../../lib/docde/chay';
import type { Muc } from '../../lib/docde/ghep';
import { sua } from '../../lib/docde/kho';
import { danhSoHinh, demTheoPhan, gop, keoKhung, nhomTrang, nudge, soDe, tach, tenDe, type Box, type Khung, type Loai, type Phan, type Project, type Trang } from '../../lib/docde/project';

const LOAI_TEN: Record<Loai, string> = { cau: 'Câu', hinh: 'Hình', bbt: 'Bảng biến thiên', dapan: 'Bảng đáp án' };
const CANH = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const o = (b: Box) => ({ top: `${b[0] / 10}%`, left: `${b[1] / 10}%`, height: `${(b[2] - b[0]) / 10}%`, width: `${(b[3] - b[1]) / 10}%` });
const dtich = (b: Box) => (b[2] - b[0]) * (b[3] - b[1]);
const datKhung = (f: (ks: Khung[]) => Khung[]) => sua((q) => ({ ...q, boCuc: { chot: false, khung: f(q.boCuc.khung) } }));

export function BoCuc({ p, urls, busy, canRun, toi, onRun, onNext }: { p: Project; urls: Record<number, string>; busy: boolean; canRun: boolean; toi: Muc | null; onRun(only?: number): void; onNext(): void }) {
  const [sel, setSel] = useState<string[]>([]);
  const [loaiMoi, setLoaiMoi] = useState<Loai>('cau');
  const [ve, setVe] = useState<{ page: number; box: Box; y: number; x: number } | null>(null);
  const [keo, setKeo] = useState<{ id: string; canh: string; y: number; x: number; goc: Box; box: Box } | null>(null);
  const luoi = useRef<HTMLDivElement>(null), lui = useRef<Khung[][]>([]);
  const ks = p.boCuc.khung, k1 = ks.find((k) => k.id === sel[sel.length - 1]);
  /** mọi thay đổi khung đi qua đây để Ctrl+Z lấy lại được */
  const doi = (f: (ks: Khung[]) => Khung[]) => { lui.current = [...lui.current.slice(-49), ks]; datKhung(f); };
  const setK = (id: string, f: (k: Khung) => Khung) => doi((l) => l.map((k) => (k.id === id ? f(k) : k)));
  const xoa = () => { doi((l) => l.filter((k) => !sel.includes(k.id))); setSel([]); };
  const setTrang = (n: number, t: Partial<Trang>) => sua((q) => ({ ...q, pages: q.pages.map((x) => (x.n === n ? { ...x, ...t } : x)) }));
  const nh = nhomTrang(p.pages), nhieu = soDe(p) > 1;

  useEffect(() => { if (toi?.page) luoi.current?.querySelector(`[data-trang="${toi.page}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, [toi]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input,select,textarea,[role="alertdialog"]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { const t = lui.current.pop(); if (t) { e.preventDefault(); datKhung(() => t); } return; }
      if (e.ctrlKey || e.metaKey || !sel.length) return;
      const b = e.altKey ? 2 : 10;
      const d = ({ ArrowLeft: [-b, 0], ArrowRight: [b, 0], ArrowUp: [0, -b], ArrowDown: [0, b] } as Record<string, [number, number]>)[e.key];
      if (d) { e.preventDefault(); doi((l) => l.map((k) => (sel.includes(k.id) ? { ...k, box: nudge(k.box, d[0], d[1], e.shiftKey) } : k))); }
      else if (e.key === 'Delete') xoa();
      else if (e.key.toLowerCase() === 'g') { const g = gop(ks.filter((k) => sel.includes(k.id))); if (g) { doi((l) => [...l.filter((k) => !sel.includes(k.id)), g]); setSel([g.id]); } }
      else if (e.key.toLowerCase() === 't' && k1) { const [a, c] = tach(k1, uid()); doi((l) => [...l.filter((k) => k.id !== k1.id), { ...a }, { ...c, so: undefined }]); setSel([c.id]); }
      else if (e.key === 'Escape') setSel([]);
    };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  });

  const diem = (e: React.PointerEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); return [((e.clientY - r.top) / r.height) * 1000, ((e.clientX - r.left) / r.width) * 1000].map((v) => Math.max(0, Math.min(1000, Math.round(v)))); };
  const xuong = (e: React.PointerEvent<HTMLDivElement>, page: number) => {
    if (e.button !== 0) return;
    const [y, x] = diem(e), t = e.target as HTMLElement, id = t.closest<HTMLElement>('[data-khung]')?.dataset.khung;
    if (id) {
      if (e.shiftKey) { setSel((s) => (s.includes(id) ? s.filter((v) => v !== id) : [...s, id])); return; }
      setSel([id]);
      const k = ks.find((v) => v.id === id)!;
      setKeo({ id, canh: t.dataset.canh ?? 'm', y, x, goc: k.box, box: k.box });
    } else { setSel([]); setVe({ page, box: [y, x, y, x], y, x }); }
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const di = (e: React.PointerEvent<HTMLDivElement>) => {
    const [y, x] = diem(e);
    if (ve) setVe({ ...ve, box: [Math.min(ve.y, y), Math.min(ve.x, x), Math.max(ve.y, y), Math.max(ve.x, x)] });
    if (keo) setKeo({ ...keo, box: keoKhung(keo.goc, keo.canh, y - keo.y, x - keo.x) });
  };
  const tha = () => {
    if (ve && ve.box[2] - ve.box[0] > 15 && ve.box[3] - ve.box[1] > 15) {
      const k: Khung = { id: uid(), page: ve.page, loai: loaiMoi, phan: '', cau: '', box: ve.box };
      const truoc = ks.filter((v) => v.loai === 'cau' && (v.page < k.page || (v.page === k.page && v.box[0] <= k.box[0]))).sort((a, b) => b.page - a.page || b.box[0] - a.box[0])[0];
      if (truoc) { k.phan = truoc.phan; if (k.loai !== 'cau') k.cau = truoc.cau; } // phần của câu ngay phía trên; hình thì thuộc luôn câu đó
      doi((l) => [...l, k]); setSel([k.id]);
    }
    if (keo && String(keo.box) !== String(keo.goc)) setK(keo.id, (k) => ({ ...k, box: keo.box }));
    setVe(null); setKeo(null);
  };
  const daKhoanh = p.pages.some((x) => x.trangThai === 'xong');

  return (
    <>
      <section className="dd-body" aria-label="Bố cục trang">
        <div className="ocr-bar">
          {(Object.keys(LOAI_TEN) as Loai[]).map((l) => <button type="button" key={l} className={`chip dd-c-${l}`} aria-pressed={loaiMoi === l} title={`Kéo trên trang để thêm khung ${LOAI_TEN[l].toLowerCase()}`} onClick={() => setLoaiMoi(l)}>{LOAI_TEN[l]} <b>{ks.filter((k) => k.loai === l).length}</b></button>)}
          <span className="sp" />
          <button type="button" className="btn btn-sm" disabled={busy || !canRun} onClick={() => onRun()}>{daKhoanh ? 'Khoanh lại tất cả' : `Khoanh ${p.pages.length} trang`}</button>
          <button type="button" className="btn btn-sm btn-accent" disabled={busy || !ks.some((k) => k.loai === 'cau')} onClick={() => { sua((q) => ({ ...q, boCuc: { chot: true, khung: danhSoHinh(q.boCuc.khung) } })); onNext(); }}>Chốt bố cục, sang Chép chữ</button>
        </div>
        <div className="dd-pages" ref={luoi}>
          {p.pages.map((pg, i) => (
            <figure key={pg.n} data-trang={pg.n} className={`dd-pg k-${pg.kieu}`}>
              <figcaption><b>Trang {pg.n}</b> <small title={pg.file}>{pg.file}{pg.file.toLowerCase().endsWith('.pdf') ? `, tr. ${pg.no}` : ''}</small>
                {pg.trangThai === 'loi' && <span className="err">Lỗi</span>}
                <select value={pg.kieu} aria-label={`Loại trang ${pg.n}`} onChange={(e) => setTrang(pg.n, { kieu: e.target.value as Trang['kieu'] })}>
                  <option value="de">Có câu hỏi</option><option value="dapan">Bảng đáp án</option><option value="loigiai">Lời giải (bỏ qua)</option><option value="bo">Bìa, quảng cáo (bỏ qua)</option>
                </select>
                <button type="button" className="btn btn-sm" disabled={busy || !canRun} onClick={() => onRun(pg.n)} aria-label={`Khoanh lại trang ${pg.n}`} title="Khoanh lại riêng trang này">↻</button>
              </figcaption>
              {i > 0 && <label className="dd-moi"><input type="checkbox" checked={!!pg.moi || (nhieu && nh.get(pg.n) !== nh.get(p.pages[i - 1].n))} disabled={!pg.moi && nhieu && nh.get(pg.n) !== nh.get(p.pages[i - 1].n)} onChange={(e) => setTrang(pg.n, { moi: e.target.checked || undefined })} />Đề khác bắt đầu từ trang này{nhieu && nh.get(pg.n) !== nh.get(p.pages[i - 1].n) ? `: ${tenDe(p, nh.get(pg.n)!)}` : ''}</label>}
              <div className="dd-pgb" onPointerDown={(e) => xuong(e, pg.n)} onPointerMove={ve || keo ? di : undefined} onPointerUp={tha} onPointerCancel={() => { setVe(null); setKeo(null); }}>
                {urls[pg.n] ? <img src={urls[pg.n]} alt={`Trang ${pg.n}`} draggable={false} /> : <div className="dd-ph">Đang tải ảnh…</div>}
                {ks.filter((k) => k.page === pg.n).sort((a, b) => dtich(b.box) - dtich(a.box)).map((k) => { const chon = sel.includes(k.id); return (
                  <button type="button" key={k.id} data-khung={k.id} className={`bx ${k.loai}${chon ? ' sel' : ''}`} style={o(keo?.id === k.id ? keo.box : k.box)}
                    aria-label={`${LOAI_TEN[k.loai]} ${k.phan} ${k.cau}`} aria-pressed={chon} onClick={(e) => { if (!e.detail) setSel([k.id]); }}>
                    <span>{LOAI_TEN[k.loai]}{k.so ? ` ${k.so}` : ''}{k.loai === 'dapan' ? '' : ` ${k.phan}${k.phan && k.cau ? '.' : ''}${k.cau || '?'}`}{k.vatTrang ? ', còn tiếp' : ''}</span>
                    {chon && sel.length === 1 && CANH.map((c) => <i key={c} data-canh={c} className={`cn c-${c}`} />)}
                  </button>); })}
                {ve?.page === pg.n && <i className={`bx draft ${loaiMoi}`} style={o(ve.box)} />}
              </div>
            </figure>
          ))}
        </div>
      </section>
      <aside className="dd-side" aria-label="Đếm câu và khung đang chọn">
        {Array.from({ length: soDe(p) }, (_, g) => { const dem = demTheoPhan(ks.filter((k) => nh.get(k.page) === g)); return (
          <div key={g} className="dd-dem"><h5>{nhieu ? tenDe(p, g) : 'Số câu theo phần'}</h5>
            {dem.length ? dem.map((d) => <div key={d.phan || '-'} className={`dd-count${d.thieu.length ? ' warn' : ''}`}><span>{d.phan ? `Phần ${d.phan}` : 'Không chia phần'}</span><b>{d.so} câu</b>{d.thieu.length > 0 && <small>Thiếu câu {d.thieu.join(', ')}. Có thể khung bên cạnh đã trùm lên.</small>}</div>) : <p className="muted">Chưa có khung câu nào.</p>}
          </div>); })}
        <h5>Khung đang chọn{sel.length > 1 ? ` (${sel.length})` : ''}</h5>
        {k1 ? (
          <div className="dd-prop">
            <label>Loại<select value={k1.loai} onChange={(e) => setK(k1.id, (k) => ({ ...k, loai: e.target.value as Loai }))}>{(Object.keys(LOAI_TEN) as Loai[]).map((l) => <option key={l} value={l}>{LOAI_TEN[l]}</option>)}</select></label>
            {k1.loai !== 'dapan' && <div className="two2"><label>Phần<select value={k1.phan} onChange={(e) => setK(k1.id, (k) => ({ ...k, phan: e.target.value as Phan }))}>{['', 'I', 'II', 'III', 'IV'].map((x) => <option key={x} value={x}>{x || 'Không'}</option>)}</select></label>
              <label>Câu số<input value={k1.cau} inputMode="numeric" onChange={(e) => setK(k1.id, (k) => ({ ...k, cau: e.target.value.replace(/\D/g, '').slice(0, 3) }))} /></label></div>}
            {k1.loai === 'cau' && <label className="dd-ck"><input type="checkbox" checked={!!k1.vatTrang} onChange={(e) => setK(k1.id, (k) => ({ ...k, vatTrang: e.target.checked || undefined }))} />Câu còn tiếp ở trang sau</label>}
            <button type="button" className="btn btn-sm" onClick={xoa}>Xoá khung</button>
          </div>
        ) : <p className="muted">Bấm một khung trên trang để sửa.</p>}
        <h5>Cách chỉnh</h5>
        <p className="muted">Kéo chỗ trống để thêm khung theo loại đang chọn. Kéo cạnh hoặc góc để đổi cỡ, kéo giữa khung để dời. Shift và bấm để chọn nhiều khung.</p>
        <p className="muted">Mũi tên dời khung, Shift và mũi tên đổi cỡ, giữ Alt để đi từng chút. G gộp, T tách, Delete xoá, Ctrl+Z lấy lại.</p>
      </aside>
    </>
  );
}
