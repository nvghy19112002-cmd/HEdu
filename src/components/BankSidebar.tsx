// Cột bên trái của màn Câu hỏi: chọn mục, câu chưa phân loại, mục đã ghim, lọc câu.
// Cửa sổ hẹp thì cũng chính cột này trượt ra từ mép trái (is-drawer).
import type { BankFilters, Facets } from '../lib/bankfilter';
import { statN, tocTitle, type TocNode } from '../lib/banktree';
import { LEVELS, LEVEL_LABEL, TYPES, TYPE_LABEL, type QType } from '../lib/types';
import { nf } from './BankDrop';
import { BankMoreFilters, type IdFilter } from './BankMoreFilters';
import { TocPicker, type TocPickerProps } from './CurriculumTree';
import { IcAskMark, IcX } from './Icons';

const TYPE_SHORT: Record<QType, string> = { tn: 'TN', ds: 'Đ/S', tln: 'TLN', tl: 'TL' };

export interface BankSidebarProps {
  picker: TocPickerProps;
  f: BankFilters;
  facets: Facets;
  onF(next: BankFilters): void;
  idF: IdFilter;
  onIdF(v: IdFilter): void;
  /** câu chưa phân loại của lớp đang xem (hoặc cả kho) */
  noId: { n: number; on: boolean; onPick(): void };
  pins: TocNode[];
  /** đang xem một mục, cả kho hoặc kết quả tìm: mới có gì để lọc */
  canFilter: boolean;
  nFilter: number;
  onClear(): void;
  /** ngăn trượt ở cửa sổ hẹp */
  drawer?: { n: number; onClose(): void };
}

export function BankSidebar({ picker, f, facets, onF, idF, onIdF, noId, pins, canFilter, nFilter, onClear, drawer }: BankSidebarProps) {
  const flip = <T,>(set: ReadonlySet<T>, v: T): Set<T> => { const n = new Set(set); if (!n.delete(v)) n.add(v); return n; };
  const chip = (key: string, on: boolean, short: string, name: string, n: number, onClick: () => void, cls?: string) => (
    <button key={key} type="button" className={cls} aria-pressed={on} title={`${name}: ${nf.format(n)} câu`} aria-label={`${name}: ${nf.format(n)} câu`} onClick={onClick}><span>{short}</span><b>{nf.format(n)}</b></button>
  );
  return (
    <aside className={`ch-pane ch-toc${drawer ? ' is-drawer' : ''}`} aria-label="Chọn mục và lọc câu">
      <div className="ch-cs">
        {drawer && <div className="ch-dr"><h2>Chọn mục</h2><button type="button" className="ch-ib" onClick={drawer.onClose} title="Đóng (Esc)" aria-label="Đóng"><IcX /></button></div>}
        <TocPicker {...picker} />
        <button type="button" className={`ch-nob${noId.on ? ' on' : ''}${noId.n ? '' : ' zero'}`} aria-current={noId.on || undefined} onClick={noId.onPick} title="Câu chưa có ID nên chưa nằm trong bài nào"><IcAskMark /><span>Chưa phân loại</span><b>{nf.format(noId.n)}</b></button>
        {pins.length > 0 && <div className="ch-pins"><h2>Đã ghim</h2>{pins.map((n) => (
          <button key={n.key} type="button" className={`ch-pr${n === picker.at ? ' on' : ''}`} aria-current={n === picker.at || undefined} onClick={() => picker.onPick(n)} title={`${n.grade === n ? '' : `${n.grade.name}, `}${tocTitle(n)}`}><b>{n.no || '•'}</b><span>{n.name}</span><em>{nf.format(statN(picker.stats.get(n.key)))}</em></button>
        ))}</div>}
        {(canFilter || nFilter > 0) && <>
          <div className="ch-fh"><h2>Lọc câu</h2>{nFilter > 0 && <button type="button" className="ch-lk" onClick={onClear}>Xoá bộ lọc</button>}</div>
          <div className="ch-chips is-lv" role="group" aria-label="Lọc theo mức độ, chọn được nhiều">{LEVELS.map((l) => chip(l, f.levels.has(l), l, LEVEL_LABEL[l], facets.level.get(l) ?? 0, () => onF({ ...f, levels: flip(f.levels, l) }), `lvm-${l}`))}</div>
          <div className="ch-chips" role="group" aria-label="Lọc theo loại câu, chọn được nhiều">{TYPES.map((t) => chip(t, f.types.has(t), TYPE_SHORT[t], TYPE_LABEL[t], facets.type.get(t) ?? 0, () => onF({ ...f, types: flip(f.types, t) })))}</div>
          <BankMoreFilters f={f} facets={facets} onF={onF} idF={idF} onIdF={onIdF} />
        </>}
      </div>
      {drawer && drawer.n > 0 && <div className="ch-drf"><button type="button" className="ch-btn pri" onClick={drawer.onClose}>Xem {nf.format(drawer.n)} câu</button></div>}
    </aside>
  );
}
