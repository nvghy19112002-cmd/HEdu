// Đọc đề, bước 4 Gắn khoá: bảng đáp án in | từng câu và đáp án của nó. Không có khoá in thì để trống, không giải.
import { useEffect, useRef, useState } from 'react';
import { nguonKhoa, uid } from '../../lib/docde/chay';
import { nhanCau, type Muc } from '../../lib/docde/ghep';
import { chuanDapAn, dapAnTrongMa, ganKhoa, ghepKhoa, maDeCua } from '../../lib/docde/khoa';
import { sua } from '../../lib/docde/kho';
import { deCuaCau, nhomTrang, soDe, tenDe, type Cau, type KhoaMuc, type Project } from '../../lib/docde/project';

const DANG: Record<Cau['dang'], string> = { tn: 'Trắc nghiệm', ds: 'Đúng/sai', tln: 'Trả lời ngắn', tl: 'Tự luận' };
const GOI: Record<Cau['dang'], string> = { tn: 'A', ds: 'Đ S S Đ', tln: '-1,5', tl: '' };

function O({ v, ph, label, onLuu }: { v: string; ph: string; label: string; onLuu(s: string): void }) {
  const [t, setT] = useState(v);
  useEffect(() => setT(v), [v]);
  const luu = () => { if (t.trim() !== v) onLuu(t.trim()); };
  return <input value={t} placeholder={ph} aria-label={label} aria-invalid={!!t.trim() && !chuanDapAn(t)} onChange={(e) => setT(e.target.value)} onBlur={luu} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); luu(); } if (e.key === 'Escape') setT(v); }} />;
}

export function Khoa({ p, urls, busy, canRun, toi, onRun, onNext }: { p: Project; urls: Record<number, string>; busy: boolean; canRun: boolean; toi: Muc | null; onRun(): void; onNext(): void }) {
  const nguon = nguonKhoa(p), { kq, thua } = ghepKhoa(p), nh = nhomTrang(p.pages), bang = useRef<HTMLDivElement>(null);
  const trang = [...new Set([...nguon.map((x) => x.page), ...p.khoa.muc.map((m) => m.page)])];
  const doiMuc = (f: (m: KhoaMuc[]) => KhoaMuc[]) => sua((q) => ganKhoa({ ...q, khoa: { ...q.khoa, muc: f(q.khoa.muc) } }));
  const dat = (c: Cau, g: number, v: string) => {
    const cu = kq.get(c.id)?.muc;
    if (!v) doiMuc((l) => l.filter((m) => m.id !== cu?.id));
    else if (cu) doiMuc((l) => l.map((m) => (m.id === cu.id ? { ...m, dapAn: v } : m)));
    else doiMuc((l) => [...l, { id: uid(), page: p.khoa.muc.find((m) => nh.get(m.page) === g)?.page ?? p.pages.find((x) => nh.get(x.n) === g)!.n, maDe: p.khoa.maDe[g] ?? '', phan: c.phan, cau: c.soNguon, dapAn: v }]);
  };
  useEffect(() => { if (toi?.cau) bang.current?.querySelector(`[data-cau="${toi.cau}"]`)?.scrollIntoView({ block: 'center' }); }, [toi]);
  const co = p.chep.cau.filter((c) => c.dang !== 'tl'), khop = co.filter((c) => kq.get(c.id)?.tt === 'khop').length;

  return (
    <section className="dd-body" aria-label="Gắn khoá">
      <div className="ocr-bar">
        <span className="chip-t">Có đáp án in <b>{khop}/{co.length}</b> câu</span>
        <span className="sp" />
        <button type="button" className="btn btn-sm" disabled={busy || !canRun || !nguon.length} onClick={onRun}>{p.khoa.muc.length ? 'Đọc lại bảng đáp án' : 'Đọc bảng đáp án'}{nguon.length ? ` (${nguon.length})` : ''}</button>
        <button type="button" className="btn btn-sm btn-accent" disabled={busy || !p.chep.cau.length} onClick={() => { sua(ganKhoa); onNext(); }}>Sang Dựng hình</button>
      </div>
      <div className="dd-khoa">
        <div className="ocr-page">{trang.length ? trang.map((n) => urls[n] && <div key={n} className="dd-lopg"><img src={urls[n]} alt={`Trang ${n}`} />{nguon.filter((x) => x.page === n && x.khung).map((x) => <i key={x.id} className="dd-ok" style={{ top: `${x.khung!.box[0] / 10}%`, left: `${x.khung!.box[1] / 10}%`, height: `${(x.khung!.box[2] - x.khung!.box[0]) / 10}%`, width: `${(x.khung!.box[3] - x.khung!.box[1]) / 10}%` }} />)}</div>)
          : <p className="ocr-empty">Không thấy bảng đáp án. Nếu đề có, quay lại Bố cục, chọn loại trang "Bảng đáp án" hoặc kéo khung "Bảng đáp án". Nếu đề không in đáp án thì đi tiếp, HEdu để trống chứ không tự giải.</p>}</div>
        <div className="dd-bang" ref={bang}>
          {Array.from({ length: soDe(p) }, (_, g) => { const ma = maDeCua(p, g), cs = co.filter((c) => deCuaCau(p, c) === g); if (!cs.length) return null; return (
            <section key={g}>
              {(soDe(p) > 1 || ma.length > 1) && <h5>{soDe(p) > 1 && tenDe(p, g)}{ma.length > 1 && <label>Mã đề của đề này<select value={p.khoa.maDe[g] ?? ''} onChange={(e) => sua((q) => ganKhoa({ ...q, khoa: { ...q.khoa, maDe: { ...q.khoa.maDe, [g]: e.target.value } } }))}><option value="">Chọn mã…</option>{ma.map((m) => <option key={m}>{m}</option>)}</select></label>}</h5>}
              <table className="dd-table"><thead><tr><th>Câu</th><th>Dạng</th><th>Đáp án in</th><th>Trong câu</th></tr></thead><tbody>
                {cs.map((c) => { const k = kq.get(c.id), v = dapAnTrongMa(c.tex, c.dang); return (
                  <tr key={c.id} data-cau={c.id} className={toi?.cau === c.id ? 'on' : undefined}>
                    <td><b>{nhanCau(c)}</b></td><td>{DANG[c.dang]}</td>
                    <td><O v={k?.muc?.dapAn ?? ''} ph={GOI[c.dang]} label={`Đáp án in của ${nhanCau(c)}`} onLuu={(s) => dat(c, g, s)} /></td>
                    <td className={`kq-${k?.tt ?? 'thieu'}`}>{k?.tt === 'khop' ? (p.khoa.gan ? `${[...v].join(c.dang === 'ds' ? ' ' : '')} (đã gắn)` : 'Khớp, chưa gắn') : k?.tt === 'trung' ? 'Trùng số câu, chưa gắn' : k?.tt === 'sai' ? 'Không hợp dạng câu' : v ? `${v} (dấu trên đề)` : ma.length > 1 && !p.khoa.maDe[g] ? 'Chọn mã đề trước' : 'Không có đáp án in'}</td>
                  </tr>); })}
              </tbody></table>
            </section>); })}
          {thua.length > 0 && <p className="dd-thua"><b>Bảng đáp án còn dòng chưa ghép:</b> {thua.map((m) => `${nhanCau({ phan: m.phan, soNguon: m.cau })}: ${m.dapAn}`).join('; ')}</p>}
        </div>
      </div>
    </section>
  );
}
