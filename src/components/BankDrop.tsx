// Bảng đổ xuống dùng chung của màn Câu hỏi: một cách mở, một cách đi bằng phím cho mọi nút (chọn mục, lọc, sắp xếp, menu).
// Vẽ qua portal, position:fixed, nên không bị cột đang cuộn cắt mất; tự lật lên trên khi dưới nút không đủ chỗ.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { fold } from '../lib/banksearch';
import { IcCheck, IcChev } from './Icons';

export const nf = new Intl.NumberFormat('vi-VN');
/** Bản xem trên trình duyệt phóng to bằng CSS zoom: toạ độ đo được phải chia lại. App Windows luôn là 1. */
export const cssZoom = (): number => Number(document.documentElement.style.getPropertyValue('--hedu-cssz')) || 1;
export const Down = () => <span className="ch-dn" aria-hidden="true"><IcChev size={13} /></span>;

const ITEM = '[role="option"]:not([aria-disabled="true"]), [role^="menuitem"]:not(:disabled)';

interface PanelProps {
  anchor: HTMLElement;
  className?: string;
  /** bề rộng cố định (px); bỏ trống = vừa nội dung */
  width?: number;
  /** cao tối thiểu nên có (bảng hai cột: cột phải đổi theo mục đang trỏ, khung phải đứng yên) */
  atLeast?: number;
  align?: 'left' | 'right';
  /** back = trả con trỏ bàn phím về nút đã mở bảng */
  onClose(back: boolean): void;
  children: ReactNode;
}

export function DropPanel({ anchor, className = '', width, atLeast = 0, align = 'left', onClose, children }: PanelProps) {
  const el = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<CSSProperties>({ width });
  const close = useRef(onClose);
  close.current = onClose;
  useLayoutEffect(() => {
    const z = cssZoom(), r = anchor.getBoundingClientRect(), box = el.current!;
    const vw = window.innerWidth / z, vh = window.innerHeight / z, top = r.top / z, bottom = r.bottom / z, w = box.offsetWidth;
    const want = Math.min(Math.max(box.offsetHeight, atLeast), 480), room = vh - bottom - 14;
    const down = room >= Math.min(want, 250) || room >= top - 14;
    const height = Math.min(want, down ? room : top - 14);
    setPos({ width: w, height, left: Math.max(8, Math.min(align === 'right' ? r.right / z - w : r.left / z, vw - w - 8)), top: down ? bottom + 5 : top - 5 - height, transformOrigin: down ? 'top' : 'bottom' });
  }, [anchor, align, atLeast]);
  useEffect(() => {
    const box = el.current!;
    const first = box.querySelector<HTMLElement>('input[type="search"]') ?? box.querySelector<HTMLElement>('[aria-selected="true"], [aria-checked="true"]') ?? box.querySelector<HTMLElement>(ITEM);
    first?.scrollIntoView({ block: 'nearest' });
    first?.focus({ preventScroll: true });
    const size = `${window.innerWidth}x${window.innerHeight}`;
    const down = (e: MouseEvent) => { const t = e.target as Node; if (!box.contains(t) && !anchor.contains(t)) close.current(false); };
    const moved = (e: Event) => { if ((e.target as Node).contains(anchor)) close.current(false); };
    const resized = () => { if (size !== `${window.innerWidth}x${window.innerHeight}`) close.current(false); };
    document.addEventListener('mousedown', down);
    document.addEventListener('scroll', moved, true);
    window.addEventListener('resize', resized);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('scroll', moved, true); window.removeEventListener('resize', resized); };
  }, [anchor]);
  const onKey = (e: KeyboardEvent) => {
    const box = el.current!, t = e.target as HTMLElement, search = t instanceof HTMLInputElement && t.type === 'search';
    const go = (x?: HTMLElement | null) => { e.preventDefault(); x?.focus(); };
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(true); return; }
    if (e.key === 'Tab') { const foot = box.querySelector<HTMLElement>('.ch-ddf input'); e.preventDefault(); if (foot && t !== foot && !e.shiftKey) foot.focus(); else onClose(true); return; }
    if (search) { if (e.key === 'ArrowDown') go(box.querySelector<HTMLElement>(ITEM)); else if (e.key === 'Enter') { e.preventDefault(); box.querySelector<HTMLElement>('[role="option"]')?.click(); } return; }
    if (!t.matches(ITEM)) return;
    e.stopPropagation(); // phím của bảng không chạy tiếp vào phím tắt của màn
    const col = t.closest<HTMLElement>('.ch-c2'), rows = [...(t.closest('.ch-ddb') ?? box).querySelectorAll<HTMLElement>(ITEM)], i = rows.indexOf(t);
    if (e.key === 'ArrowDown') go(rows[i + 1]);
    else if (e.key === 'ArrowUp') go(rows[i - 1] ?? box.querySelector<HTMLElement>('input[type="search"]'));
    else if (e.key === 'Home') go(rows[0]);
    else if (e.key === 'End') go(rows[rows.length - 1]);
    else if (e.key === 'ArrowRight' && !col) go(box.querySelector<HTMLElement>('.ch-c2 [aria-selected="true"]') ?? box.querySelector<HTMLElement>('.ch-c2 [role="option"]'));
    else if (e.key === 'ArrowLeft' && col) go(box.querySelector<HTMLElement>('.ch-c1 .is-peek'));
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); t.click(); }
  };
  return createPortal(<div ref={el} className={`ch-dd ${className}`} style={pos} onKeyDown={onKey}>{children}</div>, document.body);
}

export interface DropRow { id: string; label: string; count?: number; hint?: string }

/** Nút mở danh sách chọn MỘT giá trị. Danh sách dài thì có ô tìm. */
export function Drop({ label, rows, value, onPick, className, title, align, fit, name, children }: {
  label: string; rows: readonly DropRow[]; value: string; onPick(id: string): void; className: string; title?: string; align?: 'left' | 'right';
  /** bảng rộng bằng nút */
  fit?: boolean; name?: string; children: ReactNode;
}) {
  const btn = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState('');
  const close = (back: boolean) => { setOpen(false); setFind(''); if (back) btn.current?.focus({ preventScroll: true }); };
  const shown = find.trim() ? rows.filter((r) => fold(r.label).includes(fold(find.trim()))) : rows;
  return (
    <>
      <button ref={btn} type="button" className={className} title={title} aria-label={name} aria-haspopup="listbox" aria-expanded={open} onClick={() => (open ? close(false) : setOpen(true))}
        onKeyDown={(e) => { if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); setOpen(true); } }}>{children}</button>
      {open && btn.current && (
        <DropPanel anchor={btn.current} align={align} width={Math.max(210, fit ? btn.current.offsetWidth : 0)} onClose={close}>
          <div className="ch-c1">
            <div className="ch-ddh"><b>{label}</b></div>
            {rows.length > 12 && <input type="search" className="ch-ddq" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Tìm trong danh sách" aria-label={`Tìm trong ${label}`} />}
            <div className="ch-ddb" role="listbox" aria-label={label}>
              {shown.map((r) => (
                <div key={r.id} role="option" tabIndex={-1} aria-selected={r.id === value} title={r.hint} className={`ch-op${r.id === value ? ' on' : ''}${r.count === 0 ? ' zero' : ''}`} onClick={(e) => { close(e.detail === 0); if (r.id !== value) onPick(r.id); }}>
                  <span className="nm">{r.label}</span>
                  {r.count != null && <span className="ct">{nf.format(r.count)}<span className="sr-only"> câu</span></span>}
                  <span className="tk">{r.id === value && <IcCheck size={15} />}</span>
                </div>
              ))}
              {!shown.length && <p className="ch-none">Không có mục nào khớp.</p>}
            </div>
          </div>
        </DropPanel>
      )}
    </>
  );
}

/** Nút mở menu lệnh. Mục con là <button role="menuitem">; bấm xong menu tự đóng.
 *  Đóng ở onClick, KHÔNG ở onClickCapture: với cú bấm chuột thật, React vẽ lại ngay sau pha capture nên mục bị gỡ trước khi lệnh của nó kịp chạy
 *  (element.click() trong kịch bản thử thì không lộ lỗi này). */
export function Menu({ label, className = 'ch-btn', title, name, align = 'right', children }: { label: ReactNode; className?: string; title?: string; name?: string; align?: 'left' | 'right'; children: ReactNode }) {
  const btn = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const close = (back: boolean) => { setOpen(false); if (back) btn.current?.focus({ preventScroll: true }); };
  return (
    <>
      <button ref={btn} type="button" className={className} title={title} aria-label={name} aria-haspopup="menu" aria-expanded={open} onClick={() => (open ? close(false) : setOpen(true))}
        onKeyDown={(e) => { if (!open && e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); } }}>{label}</button>
      {open && btn.current && (
        <DropPanel anchor={btn.current} align={align} className="is-menu" onClose={close}>
          <div className="ch-menu" role="menu" aria-label={name} onClick={(e) => { if ((e.target as HTMLElement).closest('[role^="menuitem"]:not(:disabled)')) close(true); }}>{children}</div>
        </DropPanel>
      )}
    </>
  );
}
