// Khung chi tiết của hình đang chọn ở màn Hình TikZ: hình lớn, tên, vị trí, mã TikZ; chân khung là các thao tác với hình này.
import { useEffect, useMemo, useRef, useState } from 'react';
import { texTokens } from '../lib/banktriage';
import { duong, type Muc } from '../lib/khocay';
import { loaiText, type KhoHinh, type KhoMuc } from '../lib/khohinh';
import { nf } from './BankDrop';
import { IcChev, IcCompass, IcCopy, IcTrash } from './Icons';
import { STATUS_TEXT } from './KhoCot';
import { KhoThumb, type ThumbResult } from './KhoThumb';

interface Props {
  /** thông tin nhẹ trong danh sách (có ngay) và bản đầy đủ (đọc sau) */
  m: KhoMuc;
  h: KhoHinh | undefined;
  muc: Muc | null;
  stt: number;
  tong: number;
  onStep(d: 1 | -1): void;
  dau: boolean;
  cuoi: boolean;
  onMuc(m: Muc): void;
  onSua(): void;
  onVe(): void;
  /** true = vào thùng rác, false = khôi phục */
  onXoa(di: boolean): void;
  onResult(r: ThumbResult): void;
  toast(s: string): void;
}

export function KhoChiTiet({ m, h, muc, stt, tong, onStep, dau, cuoi, onMuc, onSua, onVe, onXoa, onResult, toast }: Props) {
  const [kq, setKq] = useState<ThumbResult | null>(null), body = useRef<HTMLDivElement>(null);
  useEffect(() => { if (body.current) body.current.scrollTop = 0; }, [m.id]);
  const toks = useMemo(() => texTokens(h?.code ?? ''), [h?.code]);
  const copy = async () => { try { await navigator.clipboard.writeText(h!.code); toast('Đã sao chép mã hình.'); } catch { toast('Không sao chép được. Hãy bôi đen mã rồi bấm Ctrl C.'); } };
  const moi = kq?.id === m.id ? kq : null, tt = moi ? (moi.ok ? 'ok' : 'loi') : m.status, loi = tt === 'loi' ? moi?.err ?? h?.err : '', rac = !!h?.da_xoa;
  return (
    <section className="ch-pane ch-det" aria-label={`Chi tiết hình ${m.title}`}>
      <div className="ch-dh">
        <span className="ch-tg">{loaiText(m.kind)}</span>
        <span className={`ch-st kh2-st${tt === 'ok' ? ' ok' : tt === 'loi' ? ' bad' : ''}`}>{STATUS_TEXT[tt] ?? tt}</span>
        <span className="ch-sp" />
        <span className="ch-pg">
          <button type="button" className="ch-ib lf" disabled={dau} onClick={() => onStep(-1)} title="Hình trước (←)" aria-label="Hình trước"><IcChev size={14} /></button>
          {nf.format(stt)} / {nf.format(tong)}
          <button type="button" className="ch-ib" disabled={cuoi} onClick={() => onStep(1)} title="Hình sau (→)" aria-label="Hình sau"><IcChev size={14} /></button>
        </span>
      </div>
      <div className="ch-db" ref={body}>
        <div className="kh2-to">{h ? <KhoThumb key={m.id} id={m.id} code={h.code} defs={h.extra_preamble} big onResult={(r) => { setKq(r); if (!rac) onResult(r); }} /> : <div className="kh-thumb big"><span className="kh-thumb-wait">Đang đọc…</span></div>}</div>
        <h2 className="kh2-ten">{m.title}</h2>
        <p className="ch-wh">{muc ? duong(muc).map((x, i) => <span key={x.id}>{i > 0 && '› '}<button type="button" onClick={() => onMuc(x)} title={`Mở mục ${x.name}`}>{x === muc ? x.name : x.no || x.name}</button></span>) : 'Chưa phân loại'}</p>
        <p className="ch-gx kh2-the">
          {m.grades.split(',').map((x) => x.trim()).filter(Boolean).map((x) => <span key={x} className="ch-tg">Lớp {x}</span>)}
          {h?.topics.split(',').map((x) => x.trim()).filter(Boolean).map((x, i) => <span key={i} className="ch-tg">{x}</span>)}
          {h && <span className="ch-tg">{h.nguon === 'nguoi-dung' ? 'Hình bạn thêm' : 'Từ kho MathHub'}{h.edited ? ', đã sửa' : ''}</span>}
        </p>
        {loi && <p className="ch-todo">Lần dịch gần nhất báo: {loi}</p>}
        {h && <div className="ch-code"><pre tabIndex={0} aria-label="Mã TikZ">{toks.map((t, i) => (t.t === 'txt' ? t.s : <span key={i} className={`tk-${t.t}`}>{t.s}</span>))}</pre>
          <button type="button" className="ch-btn" onClick={() => void copy()}><IcCopy size={14} />Sao chép</button></div>}
        {h?.extra_preamble.trim() && <details className="kh2-them"><summary>Khai báo bổ sung</summary><div className="ch-code"><pre>{h.extra_preamble}</pre></div></details>}
      </div>
      <div className="ch-df">
        {rac ? <button type="button" className="ch-btn" onClick={() => onXoa(false)}>Khôi phục từ thùng rác</button>
          : <button type="button" className="ch-btn ic dan" disabled={!h} onClick={() => onXoa(true)} title="Chuyển vào thùng rác" aria-label="Chuyển vào thùng rác"><IcTrash size={17} /></button>}
        <span className="ch-sp" />
        {!rac && <button type="button" className="ch-btn" disabled={!h} onClick={onVe} title="Mở hình này trong công cụ Vẽ hình để kéo điểm, thêm nét, đổi chữ"><IcCompass size={16} />Mở trong Vẽ hình</button>}
        <button type="button" className="ch-btn" onClick={onSua} title={rac ? 'Xem mọi thông tin của hình' : 'Sửa tên, mục, loại, mã (Enter)'}>{rac ? 'Xem' : <>Sửa <kbd>E</kbd></>}</button>
      </div>
    </section>
  );
}
