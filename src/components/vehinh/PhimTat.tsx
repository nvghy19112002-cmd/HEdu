// Hộp Phím tắt: tìm, xem và đổi phím của từng công cụ.
import { useEffect, useState } from 'react';
import { TOOLS } from '../../lib/vehinh/tools';
import { IcX } from '../Icons';
import { bare } from './Nhap';

export type Phim = Record<string, string>;
export const PHIM0: Phim = { chon: 'V', but: 'B', tay: 'E', doan: 'S', dagiac: 'D', duongcao: 'H' };
const KEY = 'hedu.vehinh.phim', LENH: [string, string][] = [['chon', 'Chọn'], ['but', 'Bút vẽ tay'], ['tay', 'Tẩy']];
export const docPhim = (): Phim => { try { const x = JSON.parse(localStorage.getItem(KEY) ?? '') as unknown; return x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x as object).filter((e): e is [string, string] => typeof e[1] === 'string')) : PHIM0; } catch { return PHIM0; } };
export const luuPhim = (p: Phim) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* chỉ mất tuỳ chọn phím */ } };
const CO_DINH: [string, string][] = [['Ctrl Z', 'Hoàn tác'], ['Ctrl Y', 'Làm lại'], ['Ctrl S', 'Lưu tệp hình'], ['Ctrl C, X, V', 'Chép, cắt, dán (chép ra ngoài thành mã TikZ; dán được cả mã TikZ)'], ['Ctrl D', 'Nhân đôi'], ['Ctrl A', 'Chọn tất cả'], ['Delete', 'Xoá hình đang chọn'], ['F2 hoặc bấm đúp', 'Sửa nhanh tên, nhãn, công thức'], [']  và  [', 'Đưa lên trên cùng, xuống dưới cùng'], ['Bấm phải', 'Menu lệnh của hình dưới con trỏ'], ['/', 'Tìm công cụ'], ['0', 'Vừa khung'], ['Enter', 'Kết thúc dãy điểm (đa giác, gấp khúc)'], ['Esc', 'Bỏ bước đang dựng, về Chọn'], ['Mũi tên', 'Dời hình đang chọn 0,1 cm (kèm Shift: 1 cm)'], ['Shift + bấm', 'Chọn thêm hình'], ['Shift khi đang dựng', 'Khoá hướng theo bội 15 độ (trang phẳng)'], ['Shift + kéo', 'Quét chọn nhiều hình; trong không gian: kéo điểm theo chiều cao'], ['Phím cách + kéo', 'Dời tờ giấy'], ['Lăn chuột', 'Phóng to, thu nhỏ']];

export function PhimTat({ phim, on, onClose }: { phim: Phim; on(p: Phim): void; onClose(): void }) {
  const [q, setQ] = useState(''), [cho, setCho] = useState<string | null>(null), rows: [string, string, string][] = [...LENH.map(([a, b]) => [a, b, 'Chung'] as [string, string, string]), ...TOOLS.map((t) => [t.id, t.n, t.g] as [string, string, string])], hien = rows.filter((r) => bare(`${r[1]} ${r[2]} ${phim[r[0]] ?? ''}`).includes(bare(q.trim())));
  useEffect(() => { const k = (e: KeyboardEvent) => { if (cho) { e.preventDefault(); e.stopPropagation(); if (e.key === 'Escape') { setCho(null); return; } if (e.key === 'Backspace' || e.key === 'Delete') { const n = { ...phim }; delete n[cho]; on(n); setCho(null); return; } const c = e.key.toUpperCase(); if (!/^[A-Z0-9]$/.test(c) || e.ctrlKey || e.altKey || e.metaKey) return; const n = Object.fromEntries(Object.entries(phim).filter(([, x]) => x !== c)); n[cho] = c; on(n); setCho(null); } else if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }; window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true); }, [cho, phim, on, onClose]);
  return <><div className="cfm-scrim" onClick={onClose} /><div className="cfm vh-hop-phim" role="dialog" aria-modal="true" aria-label="Phím tắt"><header><h3>Phím tắt</h3><button type="button" aria-label="Đóng" onClick={onClose}><IcX /></button></header>
    <input className="xl-in" type="search" autoFocus placeholder="Tìm công cụ" aria-label="Tìm công cụ" value={q} onChange={(e) => setQ(e.target.value)} />
    <p className="vh-ghi">Bấm vào ô phím rồi gõ một chữ cái hoặc chữ số để đổi. Gõ Backspace để bỏ phím.</p>
    <div className="vh-phim-ds">{hien.map(([id, n, g]) => <div key={id}><span>{n}<small>{g}</small></span><button type="button" className={cho === id ? 'cho' : undefined} aria-label={`Phím của ${n}`} onClick={() => setCho(id)}>{cho === id ? 'Gõ phím…' : phim[id] ?? '–'}</button></div>)}{!q && CO_DINH.map(([k, n]) => <div key={k}><span>{n}</span><kbd>{k}</kbd></div>)}{!hien.length && <p className="vh-ghi">Không có công cụ nào khớp.</p>}</div>
    <div className="cfm-acts"><button type="button" className="btn btn-outline" onClick={() => on(PHIM0)}>Về mặc định</button><button type="button" className="btn btn-accent" onClick={onClose}>Xong</button></div></div></>;
}
