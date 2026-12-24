// Thẻ Đối tượng: mọi thứ đang có trên hình, để chọn thứ nhỏ hoặc bị che, ẩn và hiện lại.
import { titleOf } from '../../lib/vehinh/forms';
import type { Fig, Obj } from '../../lib/vehinh/scene';
import { cssMau } from './Nhap';

export const Mat = ({ dong }: { dong?: boolean }) => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.500-6.500 10-6.500S22 12 22 12s-3.500 6.500-10 6.500S2 12 2 12z" /><circle cx="12" cy="12" r="2.800" />{dong && <path d="M4 20L20 4" />}</svg>;
const phu = (o: Obj): string => { const t = o.k === 'ham' ? `y = ${o.v.f}` : o.k === 'chu' ? String(o.v.t ?? '') : o.k === 'mp' ? '' : String(o.v.lb ?? ''); return t.replace(/\$/g, '').slice(0, 40); };

export function DanhSach({ fig, sel, onSel, onAn, onMenu, onSua }: { fig: Fig; sel: readonly string[]; onSel(ids: string[]): void; onAn(ids: string[], giau: boolean): void; onMenu(e: React.MouseEvent, id: string): void; onSua(id: string): void }) {
  const diem = fig.objs.filter((o) => o.k === 'pt' && (o.v.ch !== 0 || o.v.te !== 0)), hinh = fig.objs.filter((o) => o.k !== 'pt').reverse(), giau = fig.objs.filter((o) => o.v.giau).map((o) => o.id);
  const bam = (id: string) => ({ 'aria-pressed': sel.includes(id), onClick: (e: React.MouseEvent) => onSel(e.ctrlKey || e.shiftKey || e.metaKey ? (sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]) : [id]), onDoubleClick: () => onSua(id), onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); onMenu(e, id); } });
  if (!diem.length && !hinh.length) return <p className="vh-ghi vh-ds-trong">Chưa có gì trên hình. Vẽ xong, mọi nét và điểm hiện ở đây.</p>;
  return <div className="vh-ds">
    {giau.length > 0 && <p className="vh-ghi">Đang ẩn {giau.length} đối tượng, không có trong mã. <button type="button" className="linkbtn" onClick={() => onAn(giau, false)}>Hiện lại tất cả</button></p>}
    {diem.length > 0 && <><h3>Điểm</h3><span className="vh-ds-diem">{diem.map((o) => <button key={o.id} type="button" className={`vh-chip${o.v.giau ? ' an' : ''}`} title={o.v.giau ? 'Đang ẩn' : undefined} {...bam(o.id)}>{String(o.v.n)}</button>)}</span></>}
    {hinh.length > 0 && <><h3>Hình <small>trên xuống dưới</small></h3><ul>{hinh.map((o) => <li key={o.id} className={o.v.giau ? 'an' : undefined}><button type="button" className="ten" {...bam(o.id)}><i style={{ background: cssMau(o.st.f ?? o.st.c) }} /><b>{titleOf(fig, o)}</b><small>{phu(o)}</small></button><button type="button" className="mat" title={o.v.giau ? 'Hiện lại' : 'Ẩn'} aria-label={`${o.v.giau ? 'Hiện lại' : 'Ẩn'} ${titleOf(fig, o)}`} onClick={() => onAn([o.id], !o.v.giau)}><Mat dong={!!o.v.giau} /></button></li>)}</ul></>}
  </div>;
}
