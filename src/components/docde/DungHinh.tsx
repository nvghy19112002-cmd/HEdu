// Đọc đề, bước 5 Dựng hình: mỗi hình một thẻ, ảnh gốc cạnh bản dựng biên dịch thật; hình lệch và lỗi nằm trước.
import { useEffect, useRef, useState } from 'react';
import { VeHinhChen } from '../../screens/VeHinh';
import { AI_MODELS } from '../../lib/ai/prefs';
import { dungAnhCat, suaHinh } from '../../lib/docde/chay';
import { cacMoc, nhanCau, tenAnh, type Muc } from '../../lib/docde/ghep';
import { deCuaCau, laHinh, soDe, tenDe, type Hinh, type Khung, type Project, type TtHinh } from '../../lib/docde/project';
import { LatexEditor } from '../LatexEditor';
import { TikzFigure } from '../TikzFigure';

const NHAN: Record<TtHinh, string> = { cho: 'Chưa dựng', loi: 'Lỗi biên dịch', lech: 'Lệch', giong: 'Giống ảnh gốc', duyet: 'Đã đúng', anh: 'Dùng ảnh cắt' };
const TRUOC: TtHinh[] = ['loi', 'lech', 'cho', 'anh', 'giong', 'duyet'];
type Loc = 'all' | 'lech' | 'loi' | 'xong';
const hop = (t: TtHinh, l: Loc) => l === 'all' || (l === 'xong' ? t === 'giong' || t === 'duyet' || t === 'anh' : t === l);

/** Phần trang nằm trong khung, phóng vừa ô (không cần cắt ảnh thật). */
function AnhCat({ url, k }: { url?: string; k: Khung }) {
  const [tl, setTl] = useState(0.707);
  const [y0, x0, y1, x1] = k.box, w = x1 - x0, h = y1 - y0;
  if (!url) return <div className="dd-ph">Đang tải ảnh…</div>;
  return <div className="dd-cat" style={{ aspectRatio: String((w * tl) / h), width: `min(100%, ${(230 * w * tl) / h}px)` }}><img src={url} alt={`Hình ${k.so ?? ''} trên đề`} onLoad={(e) => setTl(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)} style={{ width: `${100000 / w}%`, left: `${(-x0 * 100) / w}%`, top: `${(-y0 * 100) / h}%` }} /></div>;
}

export function DungHinh({ p, urls, busy, canRun, toi, model, onModel, onRun, onNext, toast }: { p: Project; urls: Record<number, string>; busy: boolean; canRun: boolean; toi: Muc | null; model: string; onModel(m: string): void; onRun(ids: string[]): void; onNext(): void; toast(s: string): void }) {
  const [loc, setLoc] = useState<Loc>('all');
  const [mo, setMo] = useState(''), [nhap, setNhap] = useState(''), [ve, setVe] = useState<Khung | null>(null);
  const luoi = useRef<HTMLDivElement>(null);
  const ds = p.boCuc.khung.filter(laHinh).map((k) => ({ k, h: p.hinh.find((x) => x.id === k.id) ?? ({ id: k.id, tikz: '', trangThai: 'cho', ghiChu: '' } as Hinh) }));
  const dem = (l: Loc) => ds.filter((x) => hop(x.h.trangThai, l)).length;
  const cho = ds.filter((x) => x.h.trangThai === 'cho').map((x) => x.k.id), lech = ds.filter((x) => x.h.trangThai === 'lech' || x.h.trangThai === 'loi').map((x) => x.k.id);
  useEffect(() => { if (toi?.khung) { setLoc('all'); luoi.current?.querySelector(`[data-hinh="${toi.khung}"]`)?.scrollIntoView({ block: 'center' }); } }, [toi]);
  const mau = (id: string) => { const cu = p.hinh.find((h) => h.id === id)?.tikz ?? ''; setNhap(cu); setMo(mo === id ? '' : id); };

  return (
    <section className="dd-body" aria-label="Dựng hình">
      <div className="ocr-bar">
        {([['all', 'Tất cả', ''], ['lech', 'Lệch so với gốc', 'y'], ['loi', 'Lỗi biên dịch', 'r'], ['xong', 'Đã xong', '']] as [Loc, string, string][]).map(([l, t, c]) => <button type="button" key={l} className={`chip ${c}`} aria-pressed={loc === l} onClick={() => setLoc(l)}>{t} <b>{dem(l)}</b></button>)}
        <span className="sp" />
        <label className="dd-mod">Model <select value={model} onChange={(e) => onModel(e.target.value)}>{[...new Set([model, ...AI_MODELS.map((m) => m.id)])].map((id) => <option key={id} value={id}>{AI_MODELS.find((m) => m.id === id)?.label ?? id}</option>)}</select></label>
        {cho.length > 0 && <button type="button" className="btn btn-sm" disabled={busy || !canRun} onClick={() => onRun(cho)}>Dựng {cho.length} hình</button>}
        {lech.length > 0 && <button type="button" className="btn btn-sm" disabled={busy || !canRun} onClick={() => onRun(lech)}>Vẽ lại {lech.length} hình lệch, lỗi</button>}
        <button type="button" className="btn btn-sm btn-accent" disabled={busy} onClick={onNext}>Sang Soát</button>
      </div>
      {!ds.length && <p className="ocr-empty">Đề này không có khung hình hay bảng biến thiên nào. Đi tiếp sang Soát.</p>}
      <div className="dd-hinh" ref={luoi}>
        {ds.filter((x) => hop(x.h.trangThai, loc)).sort((a, b) => TRUOC.indexOf(a.h.trangThai) - TRUOC.indexOf(b.h.trangThai) || (a.k.so ?? 0) - (b.k.so ?? 0)).map(({ k, h }) => {
          const c = p.chep.cau.find((x) => cacMoc(x.tex).includes(k.so ?? 0)), xau = h.trangThai === 'lech' || h.trangThai === 'loi', t = h.trangThai;
          return (
            <article key={k.id} data-hinh={k.id} className={`dd-the t-${t}${toi?.khung === k.id ? ' on' : ''}`}>
              <header><b>Hình {k.so ?? '?'}</b><span>{c ? `${soDe(p) > 1 ? `${tenDe(p, deCuaCau(p, c))}, ` : ''}${nhanCau(c)}` : 'chưa thuộc câu nào'}{k.loai === 'bbt' ? ', bảng biến thiên' : ''}</span><em>{NHAN[t]}</em></header>
              <div className="dd-hai-anh">
                <div><small>Ảnh gốc</small><AnhCat url={urls[k.page]} k={k} /></div>
                <div><small>Bản dựng</small><div className="dd-dung">{t === 'anh' ? <span className="muted">Đang dùng ảnh gốc</span> : h.tikz ? <TikzFigure key={h.tikz} code={h.tikz} label={`Bản dựng hình ${k.so ?? ''}`} /> : <span className="muted">Chưa có</span>}</div></div>
              </div>
              {h.ghiChu && <p>{h.ghiChu}</p>}
              {mo === k.id && <div className="dd-ma"><LatexEditor value={nhap} onChange={setNhap} label={`Mã TikZ hình ${k.so ?? ''}`} />
                <button type="button" className="btn btn-sm btn-accent" disabled={!/\\begin\{tikzpicture\}[\s\S]*\\end\{tikzpicture\}/.test(nhap)} onClick={() => { suaHinh(k.id, { tikz: nhap.trim(), trangThai: 'lech', ghiChu: 'Mã vừa sửa tay. Xem lại bản dựng rồi bấm Vẫn đúng.' }); setMo(''); }}>Lưu mã, dựng lại</button></div>}
              <footer>
                <button type="button" className={`btn btn-sm${xau || t === 'cho' ? ' btn-accent' : ''}`} disabled={busy || !canRun} onClick={() => onRun([k.id])}>{t === 'cho' ? 'Dựng hình' : 'Vẽ lại'}</button>
                {h.tikz && t !== 'duyet' && t !== 'anh' && t !== 'loi' && <button type="button" className={`btn btn-sm${t === 'giong' ? ' btn-accent' : ''}`} onClick={() => suaHinh(k.id, { trangThai: 'duyet', ghiChu: '' })}>{t === 'giong' ? 'Đã đúng' : 'Vẫn đúng'}</button>}
                <button type="button" className="btn btn-sm" aria-expanded={mo === k.id} onClick={() => mau(k.id)}>Mã TikZ</button>
                <button type="button" className="btn btn-sm" onClick={() => setVe(k)}>Tự vẽ</button>
                {t !== 'anh' ? <button type="button" className="btn btn-sm" disabled={!k.so} title="Đưa ảnh cắt từ đề vào câu và nhắc vẽ lại sau" onClick={() => void dungAnhCat(p, k, tenAnh(p, k)).catch((e) => toast(e instanceof Error ? e.message : String(e)))}>Dùng ảnh cắt</button>
                  : h.tikz && <button type="button" className="btn btn-sm" onClick={() => suaHinh(k.id, { trangThai: 'lech', ghiChu: 'Quay lại bản TikZ, xem lại rồi bấm Vẫn đúng.' })}>Dùng lại TikZ</button>}
              </footer>
            </article>);
        })}
      </div>
      {ve && <VeHinhChen ma={p.hinh.find((h) => h.id === ve.id)?.tikz || undefined} nut="Đưa vào đề" onThoi={() => setVe(null)} onXong={(tikz) => { suaHinh(ve.id, { tikz, trangThai: 'duyet', ghiChu: '' }); setVe(null); }} />}
    </section>
  );
}
