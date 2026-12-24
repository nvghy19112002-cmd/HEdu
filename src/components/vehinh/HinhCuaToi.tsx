// Bảng "Hình của tôi": các hình HEdu tự giữ trên máy, mở lại, nhân bản, xoá.
import { useEffect, useMemo, useRef, useState } from 'react';
import { isFig, pageCode, TRANG, type Doc } from '../../lib/vehinh/doc';
import { dsHinh } from '../../lib/vehinh/kho';
import { readTikz } from '../../lib/vehinh/read';
import { thumb } from '../../lib/vehinh/svg';
import { IcCopy, IcPlus, IcTrash } from '../Icons';

/** trang có hình để làm ảnh nhỏ: trang đang mở nếu có nét, không thì trang đầu tiên có nét */
const trangAnh = (d: Doc) => { const co = (t: Doc['trang']) => (isFig(t) ? d.t[t].objs.length > 0 : d.trang === t); return co(d.trang) ? d.trang : TRANG.find(([t]) => co(t))?.[0] ?? d.trang; };
const ngay = (t: number) => { const d = new Date(t), h = new Date(); return d.toDateString() === h.toDateString() ? `Hôm nay ${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}` : d.toLocaleDateString('vi-VN'); };

export function HinhCuaToi({ id, onMo, onMoi, onChep, onXoa, onClose }: { id: string; onMo(id: string, d: Doc): void; onMoi(): void; onChep(d: Doc): void; onXoa(id: string, ten: string): Promise<boolean>; onClose(): void }) {
  const [n, setN] = useState(0), ref = useRef<HTMLDivElement>(null), dong = useRef(onClose); dong.current = onClose;
  const l = useMemo(() => dsHinh(localStorage).map((h) => { const t = trangAnh(h.doc); let anh = ''; try { anh = thumb(readTikz(pageCode(h.doc.t, t).text).prims, 104, 74, `ht${h.id}`, true); } catch { /* trang lỗi: để ô trắng */ } return { ...h, anh, trang: TRANG.find(([x]) => x === t)![1] }; }), // eslint-disable-next-line react-hooks/exhaustive-deps
    [n]);
  useEffect(() => { ref.current?.querySelector<HTMLElement>('button')?.focus(); const f = (e: Event) => { const el = e.target as HTMLElement; if (!ref.current?.contains(el) && !el.closest?.('.cfm, .cfm-scrim, .vh-nut-hinh')) dong.current(); }; document.addEventListener('pointerdown', f, true); return () => document.removeEventListener('pointerdown', f, true); }, []);
  return <div ref={ref} className="vh-hinhs" role="dialog" aria-label="Hình của tôi">
    <button type="button" className="btn btn-accent btn-sm" onClick={onMoi}><IcPlus size={15} />Hình mới</button>
    {l.length ? <ul>{l.map((h) => <li key={h.id} className={h.id === id ? 'on' : undefined}><button type="button" className="mo" aria-current={h.id === id || undefined} onClick={() => onMo(h.id, h.doc)}><i dangerouslySetInnerHTML={{ __html: h.anh }} /><span><b>{h.doc.ten}</b><small>{h.trang} · {ngay(h.t)}{h.id === id && ' · đang mở'}</small></span></button>
      <button type="button" title="Nhân bản" aria-label={`Nhân bản ${h.doc.ten}`} onClick={() => onChep(h.doc)}><IcCopy size={16} /></button><button type="button" title="Xoá" aria-label={`Xoá ${h.doc.ten}`} onClick={() => { void onXoa(h.id, h.doc.ten).then((x) => { if (x) setN((k) => k + 1); }); }}><IcTrash size={16} /></button></li>)}</ul> : <p className="vh-ghi">Chưa có hình nào. Vẽ một hình, HEdu tự giữ lại ở đây.</p>}
    <p className="vh-ghi">Giữ trên máy này. Muốn đem sang máy khác thì lưu ra tệp hoặc lưu vào Kho hình.</p></div>;
}
