// Bốn hàng lọc ở cột chọn mục: Duyệt, Hình vẽ, Nhãn, Xác minh dạng. Mức độ và loại câu là các ô bấm ngay phía trên.
import { FIGURE_LABEL, type FigureFilter } from '../lib/figure';
import type { BankFilters, Facets } from '../lib/bankfilter';
import { REVIEW_LABEL, type ReviewFilter } from '../lib/types';
import { Down, Drop, type DropRow } from './BankDrop';

const FIG_HINT = 'Tính hình ở đề, phương án và phần đuôi. Hình chỉ nằm trong lời giải không tính. “Chưa xác định”: có lệnh lạ, chưa biết có phải hình không.';

/** Lọc theo trạng thái xác minh Dạng (áp sau bộ lọc chính). */
export type IdFilter = 'all' | 'chua' | 'may' | 'gv' | 'xem-lai' | 'chua-phan-loai';
const ID_LABEL: Record<Exclude<IdFilter, 'all'>, string> = { chua: 'Chưa xác minh', may: 'Máy phân loại', gv: 'Giáo viên xác minh', 'xem-lai': 'Cần xem lại', 'chua-phan-loai': 'Chưa có ID' };

export function BankMoreFilters({ f, facets, onF, idF, onIdF }: { f: BankFilters; facets: Facets; onF(next: BankFilters): void; idF: IdFilter; onIdF(v: IdFilter): void }) {
  const row = (label: string, value: string, text: string, rows: DropRow[], onPick: (id: string) => void, all?: number, title?: string) => (
    <Drop label={label} className={`ch-fd${value === 'all' ? '' : ' on'}`} fit title={title} value={value} rows={[{ id: 'all', label: 'Tất cả', count: all }, ...rows]} onPick={onPick}>
      <span>{label}</span><b>{text}</b><Down />
    </Drop>
  );
  const { figure: fg, review: rv } = facets;
  const tags: DropRow[] = [...facets.tag].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'vi')).map(([t, n]) => ({ id: `#${t}`, label: t, count: n }));
  if (f.tag && !facets.tag.has(f.tag)) tags.unshift({ id: `#${f.tag}`, label: f.tag, count: 0 });
  return (
    <div className="ch-grp">
      {row('Duyệt', f.review, f.review === 'all' ? 'Tất cả' : REVIEW_LABEL[f.review], (['unreviewed', 'needs_fix', 'approved'] as const).map((r) => ({ id: r, label: REVIEW_LABEL[r], count: rv[r] })), (id) => onF({ ...f, review: id as ReviewFilter }), rv.unreviewed + rv.needs_fix + rv.approved)}
      {row('Hình vẽ', f.figure, f.figure === 'all' ? 'Tất cả' : FIGURE_LABEL[f.figure], (['yes', 'no', 'unknown'] as const).filter((k) => k !== 'unknown' || fg.unknown > 0 || f.figure === k).map((k) => ({ id: k, label: FIGURE_LABEL[k], count: fg[k] })), (id) => onF({ ...f, figure: id as FigureFilter }), fg.yes + fg.no + fg.unknown, FIG_HINT)}
      {row('Nhãn', f.tag ? `#${f.tag}` : 'all', f.tag ?? 'Tất cả', tags, (id) => onF({ ...f, tag: id === 'all' ? null : id.slice(1) }), facets.tagAll, 'Nhãn gắn khi nhập (Nguồn, Lô, Thư mục) hoặc do bạn tự đặt')}
      {row('Xác minh dạng', idF, idF === 'all' ? 'Tất cả' : ID_LABEL[idF], (Object.keys(ID_LABEL) as Exclude<IdFilter, 'all'>[]).map((k) => ({ id: k, label: ID_LABEL[k] })), (id) => onIdF(id as IdFilter), undefined, 'Dạng của câu do máy xếp hay giáo viên đã xác minh')}
    </div>
  );
}
