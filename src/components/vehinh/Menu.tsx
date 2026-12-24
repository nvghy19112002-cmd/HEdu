// Menu nổi của màn Vẽ hình: chuột phải trên giấy, nút Tệp, nút Xuất. Dùng chung kiểu .more-menu của app.
import { useLayoutEffect, useRef, useState } from 'react';

/** một dòng menu; null = vạch ngăn; `dau` = mục bật tắt */
export type Muc = { n: string; k?: string; on(): void; tat?: boolean; dau?: boolean; nguy?: boolean } | null;
/** chỗ mở menu, theo toạ độ cửa sổ; `phai` = canh mép phải vào x; `tren` = mép trên của nút, để lật lên khi thiếu chỗ */
export interface ChoMenu { x: number; y: number; phai?: boolean; tren?: number }
export const choNut = (e: { currentTarget: HTMLElement }, phai = false): ChoMenu => { const r = e.currentTarget.getBoundingClientRect(); return { x: phai ? r.right : r.left, y: r.bottom + 4, tren: r.top - 4, phai }; };

export function Menu({ at, items, label, onClose }: { at: ChoMenu; items: readonly Muc[]; label: string; onClose(): void }) {
  const ref = useRef<HTMLDivElement>(null), dong = useRef(onClose), [p, setP] = useState<React.CSSProperties>({ visibility: 'hidden', left: 0, top: 0 }); dong.current = onClose;
  const nut = () => [...ref.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
  useLayoutEffect(() => {
    const el = ref.current!, w = el.offsetWidth, h = el.offsetHeight, z = el.getBoundingClientRect().width / w || 1, W = window.innerWidth / z, H = window.innerHeight / z, y = at.y / z;
    setP({ left: Math.max(6, Math.min(W - w - 6, at.x / z - (at.phai ? w : 0))), top: y + h <= H - 6 ? y : Math.max(6, at.tren !== undefined ? at.tren / z - h : H - h - 6) });
  }, [at]);
  useLayoutEffect(() => { if (p.visibility !== 'hidden') nut()[0]?.focus({ preventScroll: true }); }, [p]);
  useLayoutEffect(() => {
    const cu = document.activeElement as HTMLElement | null, ngoai = (e: Event) => { if (!ref.current?.contains(e.target as Node)) dong.current(); }, thoi = () => dong.current();
    document.addEventListener('pointerdown', ngoai, true); document.addEventListener('wheel', ngoai, true); window.addEventListener('blur', thoi); window.addEventListener('resize', thoi);
    return () => { document.removeEventListener('pointerdown', ngoai, true); document.removeEventListener('wheel', ngoai, true); window.removeEventListener('blur', thoi); window.removeEventListener('resize', thoi); if (ref.current?.contains(document.activeElement)) cu?.focus({ preventScroll: true }); };
  }, []);
  const phim = (e: React.KeyboardEvent) => {
    e.stopPropagation(); const l = nut(), i = l.indexOf(document.activeElement as HTMLButtonElement), den = ({ ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: l.length - 1 } as Record<string, number>)[e.key];
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); onClose(); } else if (den !== undefined) { e.preventDefault(); l[(den + l.length) % l.length]?.focus(); }
  };
  return <div ref={ref} className="more-menu vh-menu" role="menu" aria-label={label} style={p} onKeyDown={phim} onContextMenu={(e) => e.preventDefault()}>
    {items.map((m, i) => (m ? <button key={i} type="button" role={m.dau === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={m.dau} tabIndex={-1} disabled={m.tat} className={m.nguy ? 'danger' : undefined} onPointerEnter={(e) => e.currentTarget.focus({ preventScroll: true })} onClick={() => { onClose(); m.on(); }}>{m.dau !== undefined && <i aria-hidden="true">{m.dau ? '✓' : ''}</i>}<span>{m.n}</span>{m.k && <kbd>{m.k}</kbd>}</button> : <hr key={i} />))}
  </div>;
}
