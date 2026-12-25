// Cột bên trái của màn Hình TikZ, cùng kiểu với màn Câu hỏi: chọn Lớp, Chương, Bài bằng nút đổ xuống, hình chưa xếp bài, lọc, rồi các mục
// ngay dưới mục đang xem (bấm để sang, hoặc thả hình vào để chuyển mục). Cửa sổ hẹp thì chính cột này trượt ra từ mép trái.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { duong, tenDu, type KhoToc, type Muc } from '../lib/khocay';
import { KHO_LOAI, loaiText } from '../lib/khohinh';
import { cssZoom, Down, Drop, DropPanel, nf } from './BankDrop';
import { IcAskMark, IcX } from './Icons';

/** nhãn ngắn cho nút lọc và thẻ hình; hộp sửa vẫn dùng tên đầy đủ */
export const LOAI_NGAN: Record<string, string> = { ...KHO_LOAI, '3d': 'Không gian', 'tkz-euclide': 'Hình học', bbt: 'Bảng biến thiên' };
export const STATUS_TEXT: Record<string, string> = { chua: 'Chưa dịch', ok: 'Dịch được', loi: 'Dịch lỗi' };
const LOAI_XEP = ['do-thi', 'tkz-euclide', '3d', 'bbt', 'khac'], LOP = ['10', '11', '12'];

export interface KhoLoc { kind: string | null; lop: string | null; status: string | null }
export const KHONG_LOC: KhoLoc = { kind: null, lop: null, status: null };

const hinh = (n: number) => <>{nf.format(n)}<span className="sr-only"> hình</span></>;

function ChonMuc({ toc, at, tong, chuaXep, onPick }: { toc: KhoToc; at: Muc | null; tong: number; /** đang xem Chưa xếp vào bài */ chuaXep: boolean; onPick(m: Muc | null): void }) {
  const box = useRef<HTMLDivElement>(null), timer = useRef<number | undefined>(undefined);
  const [open, setOpen] = useState<number | null>(null), [ngo, setNgo] = useState<Muc | null>(null);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const path = duong(at), kids = (i: number) => (i ? path[i - 1]?.con ?? [] : toc.goc), ten = (i: number) => (toc.cap[i] ?? 'Mục').toLowerCase();
  const btn = (i: number) => box.current?.querySelector<HTMLElement>(`[data-dd="${i}"]`);
  const close = (back: boolean) => { window.clearTimeout(timer.current); const i = open; setOpen(null); if (back && i != null) btn(i)?.focus({ preventScroll: true }); };
  const show = (i: number) => { setNgo(path[i] ?? kids(i)[0] ?? null); setOpen(i); };
  /** chọn bằng phím thì đứng ở nút của mục vừa chọn, bấm ↓ là chọn tiếp cấp dưới */
  const pick = (m: Muc | null, mouse: boolean) => { close(false); onPick(m); if (!mouse) requestAnimationFrame(() => btn(m?.cap ?? 0)?.focus({ preventScroll: true })); };

  const row = (m: Muc, sub: boolean) => {
    const on = path.includes(m);
    return (
      <div key={m.id} role="option" tabIndex={-1} aria-selected={on} title={m.name} className={`ch-op${on ? ' on' : ''}${m.dem ? '' : ' zero'}${!sub && ngo === m ? ' is-peek' : ''}`} onClick={(e) => pick(m, e.detail > 0)}
        onFocus={sub ? undefined : () => setNgo(m)} onPointerEnter={sub ? undefined : () => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setNgo(m), 110); }} onPointerLeave={() => window.clearTimeout(timer.current)}>
        <span className="nm">{m.no && <b>{m.no}. </b>}{m.ten}</span><span className="ct">{hinh(m.dem)}</span>
      </div>
    );
  };
  const panel = (i: number) => {
    const anchor = btn(i), up = i ? path[i - 1] : null;
    if (!anchor) return null;
    const rows = kids(i), room = (window.innerWidth - anchor.getBoundingClientRect().left) / cssZoom() - 10, two = rows.some((m) => m.con.length) && room >= 720, w1 = Math.min(400, room), on = !chuaXep && !path[i];
    return (
      <DropPanel anchor={anchor} width={two ? w1 + 320 : w1} atLeast={two ? Math.max(...rows.map((m) => m.con.length)) * 34 + 46 : 0} onClose={close}>
        <div className="ch-c1" style={two ? { flex: `0 0 ${w1}px` } : undefined}>
          <div className="ch-ddh"><b>{toc.cap[i]}</b><span className="ct">Hình</span></div>
          <div className="ch-ddb" role="listbox" aria-label={`Chọn ${ten(i)}`}>
            <div role="option" tabIndex={-1} aria-selected={on} className={`ch-op${on ? ' on' : ''}`} onClick={(e) => pick(up, e.detail > 0)}><span className="nm">{up ? `Tất cả ${ten(i)} trong ${up.no || up.name}` : 'Cả kho'}</span><span className="ct">{hinh(up ? up.dem : tong)}</span></div>
            {rows.map((m) => row(m, false))}
          </div>
        </div>
        {two && <div className="ch-c2">{ngo && <>
          <div className="ch-ddh"><b title={ngo.name}>{toc.cap[i + 1] ?? 'Mục'} trong {ngo.no || ngo.name}</b><span className="ct">Hình</span></div>
          <div className="ch-ddb" role="listbox" aria-label={`Mục trong ${ngo.name}`}>{ngo.con.map((m) => row(m, true))}{!ngo.con.length && <p className="ch-none">Không có mục con.</p>}</div>
        </>}</div>}
      </DropPanel>
    );
  };
  return (
    <div ref={box} className="ch-grp" role="group" aria-label="Chọn mục">
      {toc.cap.map((cap, i) => {
        const m = path[i], n = kids(i).length, off = i > 0 && !n;
        return (
          <button key={i} type="button" data-dd={i} data-node={m?.id} disabled={off} className={`ch-lv${m ? ' has' : ''}${m && m === at ? ' cur' : ''}`} title={m?.name} aria-haspopup="listbox" aria-expanded={open === i} onClick={() => (open === i ? close(false) : show(i))}
            onKeyDown={(e) => { if (open == null && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); e.stopPropagation(); show(i); } }}>
            <span className="v"><span className="sr-only">{cap}: </span>{m ? <>{m.no && <b>{m.no}. </b>}{m.ten}</> : off ? cap : i ? `Tất cả ${n} ${ten(i)}` : 'Cả kho'}</span>
            {m && <em>{hinh(m.dem)}</em>}<Down />
          </button>
        );
      })}
      {open != null && panel(open)}
    </div>
  );
}

export interface KhoCotProps {
  toc: KhoToc;
  at: Muc | null;
  tong: number;
  onMuc(m: Muc | null): void;
  chuaXep: { n: number; on: boolean; onPick(): void };
  loc: KhoLoc;
  onLoc(l: KhoLoc): void;
  /** ngăn trượt ở cửa sổ hẹp; chan = nút cuối ngăn */
  ngan?: { onClose(): void; chan: ReactNode };
}

export function KhoCot({ toc, at, tong, onMuc, chuaXep, loc, onLoc, ngan }: KhoCotProps) {
  const nLoc = Object.values(loc).filter(Boolean).length;
  // mục đang xem còn mục con thì liệt kê mục con; đang ở mục cuối thì liệt kê các mục cạnh nó
  const cha = at && !at.con.length ? at.cha : at, duoi = cha ? cha.con : toc.goc, ten = toc.cap[duoi[0]?.cap ?? 0] ?? 'Mục';
  const oLoc = (label: string, value: string | null, chon: Record<string, string>, tatCa: string, dat: (v: string | null) => void) => (
    <Drop label={label} name={`${label}: ${value ? chon[value] : tatCa}`} fit className={`ch-fd${value ? ' on' : ''}`} value={value ?? ''} rows={[{ id: '', label: tatCa }, ...Object.entries(chon).map(([id, l]) => ({ id, label: l }))]} onPick={(v) => dat(v || null)}><span>{label}</span><b>{value ? chon[value] : tatCa}</b><Down /></Drop>
  );
  return (
    <aside className={`ch-pane ch-toc${ngan ? ' is-drawer' : ''}`} aria-label="Chọn mục và lọc hình">
      <div className="ch-cs">
        {ngan && <div className="ch-dr"><h2>Chọn mục</h2><button type="button" className="ch-ib" onClick={ngan.onClose} title="Đóng (Esc)" aria-label="Đóng"><IcX /></button></div>}
        <ChonMuc toc={toc} at={at} tong={tong} chuaXep={chuaXep.on} onPick={onMuc} />
        <button type="button" className={`ch-nob${chuaXep.on ? ' on' : ''}${chuaXep.n ? '' : ' zero'}`} aria-current={chuaXep.on || undefined} disabled={!chuaXep.n && !chuaXep.on} onClick={chuaXep.onPick} title="Hình đang nằm thẳng ở một mục lớn, chưa vào mục con nào"><IcAskMark /><span>Chưa phân loại</span><b>{nf.format(chuaXep.n)}</b></button>
        <div className="ch-fh"><h2>Lọc hình</h2>{nLoc > 0 && <button type="button" className="ch-lk" onClick={() => onLoc(KHONG_LOC)}>Xoá bộ lọc</button>}</div>
        <div className="kh2-loai" role="group" aria-label="Loại hình">{LOAI_XEP.map((k) => <button key={k} type="button" title={loaiText(k)} aria-pressed={loc.kind === k} onClick={() => onLoc({ ...loc, kind: loc.kind === k ? null : k })}>{LOAI_NGAN[k]}</button>)}</div>
        <div className="ch-grp">
          {oLoc('Lớp ghi trên hình', loc.lop, Object.fromEntries(LOP.map((l) => [l, `Lớp ${l}`])), 'Mọi lớp', (lop) => onLoc({ ...loc, lop }))}
          {oLoc('Trạng thái dịch', loc.status, STATUS_TEXT, 'Tất cả', (status) => onLoc({ ...loc, status }))}
        </div>
        {duoi.length > 0 && <div className="ch-pins"><h2>{ten}{cha ? ` trong ${cha.no || cha.name}` : ''}</h2>{duoi.map((m) => (
          <button key={m.id} type="button" data-node={m.id} className={`ch-pr${m === at ? ' on' : ''}`} aria-current={m === at || undefined} onClick={() => onMuc(m)} title={tenDu(m)}>{m.no && <b>{m.no}</b>}<span>{m.ten}</span><em>{hinh(m.dem)}</em></button>
        ))}</div>}
      </div>
      {ngan && <div className="ch-drf">{ngan.chan}</div>}
    </aside>
  );
}
