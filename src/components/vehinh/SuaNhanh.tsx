// Ô sửa nhanh ngay trên hình (bấm đúp hoặc F2): tên điểm, nhãn đoạn và góc, chữ, công thức đồ thị.
import { useRef } from 'react';
import { KNAME } from '../../lib/vehinh/forms';
import type { Obj } from '../../lib/vehinh/scene';
import { OChu } from './Nhap';

const O: Record<string, [string, string]> = { pt: ['n', 'Tên điểm'], seg: ['lb', 'Nhãn'], goc: ['lb', 'Nhãn góc'], dodai: ['lb', 'Nhãn'], chu: ['t', 'Nội dung chữ'], mp: ['n', 'Tên mặt phẳng'], ham: ['f', 'y ='] };
export const suaDuoc = (o: Obj | undefined): boolean => !!o && o.k in O;

export function SuaNhanh({ o, at, onXong }: { o: Obj; at: [number, number]; /** null = thôi */ onXong(k: string | null, v: string): void }) {
  const [k, n] = O[o.k], v = useRef(String(o.v[k] ?? '')), xong = useRef(false), ra = (luu: boolean) => { if (xong.current) return; xong.current = true; onXong(luu ? k : null, v.current); };
  return <form className="vh-noi vh-nhanh" style={{ left: at[0], top: at[1] }} aria-label={`Sửa ${KNAME[o.k]?.toLowerCase() ?? ''}`} onSubmit={(e) => { e.preventDefault(); ra(true); }}
    onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); ra(false); } }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) ra(true); }} onFocus={(e) => { if (e.target instanceof HTMLInputElement && !e.currentTarget.contains(e.relatedTarget)) e.target.select(); }}>
    <span>{n}</span><OChu v={v.current} label={n} auto plain={o.k === 'pt' || o.k === 'mp'} ham={o.k === 'ham'} on={(x) => { v.current = x; }} /></form>;
}
